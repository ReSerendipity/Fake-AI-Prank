'use strict';

const { io } = require('socket.io-client');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

// 冒烟测试统一使用自己拉起的临时服务 + 临时存储目录，
// 不再连接开发机上的 3000 端口，避免污染真实 data/sessions、data/operations.json。
const SMOKE_PORT = Number(process.env.SMOKE_PORT || 3998);
const SMOKE_URL = 'http://127.0.0.1:' + SMOKE_PORT;
const PASSWORD = process.env.ADMIN_PASSWORD || 'prank123';
const ROOT = path.join(__dirname, '..');
const PERSIST_PORT = 3999;
const PERSIST_URL = 'http://127.0.0.1:' + PERSIST_PORT;

function connect() {
  return io(SMOKE_URL, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  });
}

function waitEvent(socket, event, predicate, timeout) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error('等待事件超时: ' + event));
    }, timeout || 20000);

    function handler(data) {
      if (predicate && !predicate(data)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(data);
    }

    socket.on(event, handler);
  });
}

function emitAck(socket, event, payload, timeout) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('等待 ack 超时: ' + event));
    }, timeout || 5000);

    socket.emit(event, payload, (result) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}

function tid(prefix) {
  return prefix + '-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex');
}

async function testChat() {
  const socket = connect();
  await waitEvent(socket, 'connect');

  const sessionId = tid('smoke-chat');
  await emitAck(socket, 'session:join', { sessionId, mode: 'chat' });

  let reasoning = '';
  let answer = '';

  socket.on('assistant:reasoning_delta', (payload) => {
    if (payload.sessionId === sessionId) reasoning += payload.delta;
  });
  socket.on('assistant:answer_delta', (payload) => {
    if (payload.sessionId === sessionId) answer += payload.delta;
  });

  const done = waitEvent(
    socket,
    'assistant:done',
    (payload) => payload.sessionId === sessionId,
    30000
  );

  const ack = await emitAck(socket, 'user:message', { sessionId, text: '你是谁？' });
  const result = await done;

  if ('scenarioId' in result.message || 'matchScore' in result.message) {
    throw new Error('访客端泄露了 scenarioId / matchScore');
  }

  console.log('[chat] matched =', ack.matched, '| victim leaked =', false);
  console.log('[chat] reasoning =', reasoning.slice(0, 50) + '...');
  console.log('[chat] answer =', answer);

  const fallbackDone = waitEvent(
    socket,
    'assistant:done',
    (payload) => payload.sessionId === sessionId,
    30000
  );
  const fallbackAck = await emitAck(socket, 'user:message', {
    sessionId,
    text: '量子纠缠和烤面包机哪个更适合养猫？',
  });
  const fallback = await fallbackDone;

  console.log('[fallback] matched =', fallbackAck.matched);
  console.log('[fallback] answer =', fallback.message.text);

  socket.close();
  return { scenario: ack.matched, fallback: fallback.message.text };
}

async function testSemantic() {
  let health = null;
  try {
    health = await fetch(SMOKE_URL + '/health').then((res) => res.json());
  } catch (err) {
    health = null;
  }

  if (!health || !health.matcher || !health.matcher.ready) {
    console.log('[semantic] 跳过：向量模型未启用');
    return null;
  }

  const socket = connect();
  await waitEvent(socket, 'connect');

  const sessionId = tid('smoke-semantic');
  await emitAck(socket, 'session:join', { sessionId, mode: 'chat' });

  const done = waitEvent(socket, 'assistant:done', (payload) => payload.sessionId === sessionId, 30000);
  // 用「无字面锚点」的语义改写做端到端验证：
// 「外面冷吗」已作为 weather 的 trigger 加入，会走字面路径，不再适合验证语义层。
const ack = await emitAck(socket, 'user:message', { sessionId, text: '今天风大不大' });
  const result = await done;

  console.log(
    '[semantic] matched =', ack.matched,
    '| source =', ack.source,
    '| score =', ack.score,
    '| triggers =', health.matcher.triggers
  );
  console.log('[semantic] answer =', result.message.text);

  if (ack.source !== 'semantic') {
    throw new Error('预期走语义匹配，实际是: ' + ack.source);
  }
  if (ack.matched !== 'life-tq-dafeng') {
    throw new Error('语义匹配命中了错误的剧本: ' + ack.matched);
  }

  socket.close();
  return { scenario: ack.matched, score: ack.score };
}

async function testAgent() {
  const socket = connect();
  await waitEvent(socket, 'connect');

  const sessionId = tid('smoke-agent');
  await emitAck(socket, 'session:join', { sessionId, mode: 'agent' });

  let files = [];
  let toolCount = 0;

  socket.on('agent:files', (payload) => {
    if (payload.sessionId === sessionId) files = payload.files || [];
  });
  socket.on('agent:tool_done', (payload) => {
    if (payload.sessionId === sessionId) toolCount += 1;
  });

  const done = waitEvent(
    socket,
    'assistant:done',
    (payload) => payload.sessionId === sessionId,
    40000
  );

  const ack = await emitAck(socket, 'user:message', {
    sessionId,
    text: '帮我写一个待办应用',
  });
  const result = await done;

  console.log('[agent] matched =', ack.matched, '| victim leaked =', 'scenarioId' in result.message);
  console.log('[agent] tools =', toolCount, '| files =', files.map((file) => file.path).join(', '));
  console.log('[agent] answer =', result.message.text);

  socket.close();
  return { scenario: ack.matched, files: files.length };
}

async function testRestore() {
  const socket = connect();
  await waitEvent(socket, 'connect');

  const sessionId = tid('smoke-restore');
  await emitAck(socket, 'session:join', { sessionId, mode: 'chat' });

  const result = await emitAck(socket, 'session:restore', {
    sessionId,
    messages: [
      { role: 'user', text: '重启前的用户消息', createdAt: Date.now() - 2000 },
      {
        role: 'assistant',
        text: '重启前的回答',
        reasoning: '重启前的思维链',
        createdAt: Date.now() - 1000,
      },
    ],
  });

  if (!result || !result.ok || result.count !== 2) {
    throw new Error('session:restore 失败');
  }

  const statePromise = waitEvent(
    socket,
    'session:state',
    (payload) => payload.id === sessionId,
    5000
  );
  socket.emit('session:join', { sessionId, mode: 'chat' });
  const state = await statePromise;

  if (!state.messages || state.messages.length !== 2) {
    throw new Error('恢复后的消息数量不对');
  }

  console.log('[restore] messages =', state.messages.length, '| first =', state.messages[0].text);

  socket.close();
  return { restored: state.messages.length };
}

async function testHuman() {
  const admin = connect();
  const victim = connect();

  await Promise.all([waitEvent(admin, 'connect'), waitEvent(victim, 'connect')]);

  const auth = await emitAck(admin, 'admin:auth', { password: PASSWORD });
  if (!auth || !auth.ok) throw new Error('后台登录失败');

  const sessionId = tid('smoke-human');
  await emitAck(victim, 'session:join', { sessionId, mode: 'human' });

  const incoming = waitEvent(
    admin,
    'admin:incoming',
    (payload) => payload.sessionId === sessionId,
    10000
  );

  await emitAck(victim, 'user:message', { sessionId, text: '在吗？' });
  const message = await incoming;
  console.log('[human] admin received =', message.text);

  const done = waitEvent(
    victim,
    'assistant:done',
    (payload) => payload.sessionId === sessionId,
    20000
  );

  await emitAck(admin, 'admin:reply', {
    sessionId,
    text: '在的，我是 Nova。',
    reasoning: '用户打了个招呼。\n直接回应即可。',
    delayMs: 100,
  });

  const result = await done;
  console.log('[human] victim received =', result.message.text);
  console.log('[human] reasoning =', result.message.reasoning.replace(/\n/g, ' / '));

  admin.close();
  victim.close();
  return { reply: result.message.text };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitHealth(baseUrl, timeout) {
  const deadline = Date.now() + (timeout || 15000);
  let lastError = null;

  while (Date.now() < deadline) {
    try {
      const res = await fetch(baseUrl + '/health');
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) return data;
      }
    } catch (err) {
      lastError = err;
    }
    await sleep(200);
  }

  throw new Error('等待 /health 超时: ' + (lastError ? lastError.message : '无响应'));
}

async function waitPortFree(baseUrl, timeout) {
  const deadline = Date.now() + (timeout || 10000);

  while (Date.now() < deadline) {
    try {
      await fetch(baseUrl + '/health');
    } catch (err) {
      return true;
    }
    await sleep(200);
  }

  return false;
}

function spawnServer(env, port) {
  const baseEnv = Object.assign({}, process.env);
  // 子进程只认显式传入的存储目录，避免继承外层实验环境
  delete baseEnv.SESSIONS_FILE;
  delete baseEnv.SESSIONS_DIR;

  const child = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    cwd: ROOT,
    env: Object.assign(baseEnv, env || {}, { PORT: String(port) }),
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  child.logTail = '';
  const onData = (chunk) => {
    child.logTail = (child.logTail + String(chunk)).slice(-2000);
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  return child;
}

function killChild(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode) {
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    child.once('exit', finish);
    try {
      child.kill();
    } catch (err) {
      finish();
      return;
    }

    setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch (err) {
        // 进程已经退出
      }
      finish();
    }, 5000);
  });
}

async function testPersist() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-persist-'));
  const sessionsDir = path.join(dir, 'sessions');
  const sessionId = 'persist-smoke-1';
  const otherId = 'persist-smoke-2';
  const shard = path.join(sessionsDir, sessionId + '.json');
  const otherShard = path.join(sessionsDir, otherId + '.json');
  const indexPath = path.join(sessionsDir, 'index.json');
  const question = '你是谁？';
  const sockets = [];
  let child = null;

  const open = async () => {
    const socket = io(PERSIST_URL, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    await waitEvent(socket, 'connect', null, 10000);
    return socket;
  };

  try {
    // 1. 首次启动（临时 SESSIONS_DIR，不污染真实 data/sessions/）
    child = spawnServer({ SESSIONS_DIR: sessionsDir }, PERSIST_PORT);
    await waitHealth(PERSIST_URL, 20000);

    // 2. 会话 1：发消息，等完整回答
    const first = await open();
    const join = await emitAck(first, 'session:join', { sessionId, mode: 'chat' });
    if (!join || !join.ok) throw new Error('persist: session:join 失败');

    const done = waitEvent(
      first,
      'assistant:done',
      (payload) => payload.sessionId === sessionId,
      30000
    );
    await emitAck(first, 'user:message', { sessionId, text: question });
    const result = await done;
    const answer = result.message.text;
    if (!answer) throw new Error('persist: assistant 回答为空');

    // 3. 会话 2：用 session:restore 快速落一条，供“损坏互不影响”断言
    const second = await open();
    const join2 = await emitAck(second, 'session:join', { sessionId: otherId, mode: 'chat' });
    if (!join2 || !join2.ok) throw new Error('persist: 第二会话 session:join 失败');
    const otherRestored = await emitAck(second, 'session:restore', {
      sessionId: otherId,
      messages: [{ role: 'user', text: 'persist-other', createdAt: Date.now() }],
    });
    if (!otherRestored || !otherRestored.ok || otherRestored.count !== 1) {
      throw new Error('persist: 第二会话 session:restore 失败');
    }

    // 4. 断开并杀掉子进程，等端口释放（Windows 上 kill 不会走 SIGTERM，依赖 200ms 防抖落盘）
    first.close();
    second.close();
    await sleep(900);
    await killChild(child);
    child = null;
    if (!(await waitPortFree(PERSIST_URL, 10000))) {
      throw new Error('persist: 3999 端口未释放');
    }

    // 5. 断言：每会话一个分片 + index.json，且没有全量 sessions.json
    if (fs.existsSync(path.join(sessionsDir, 'sessions.json'))) {
      throw new Error('persist: 仍然生成了全量 sessions.json');
    }
    if (!fs.existsSync(shard) || !fs.existsSync(otherShard)) {
      throw new Error('persist: 缺少会话分片');
    }
    if (!fs.existsSync(indexPath)) throw new Error('persist: 缺少 index.json');

    const saved = JSON.parse(fs.readFileSync(shard, 'utf8'));
    if (!saved || saved.version !== 1 || typeof saved.savedAt !== 'number') {
      throw new Error('persist: 分片缺少 version/savedAt');
    }
    if (!saved.session || saved.session.id !== sessionId) {
      throw new Error('persist: 分片 session 结构不对');
    }
    if (!Array.isArray(saved.session.messages) || saved.session.messages.length !== 2) {
      throw new Error('persist: 分片条目缺失或消息数不对');
    }

    const savedIndex = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    const indexEntry = savedIndex.entries && savedIndex.entries[sessionId];
    if (!indexEntry || indexEntry.count !== 2) {
      throw new Error('persist: 索引条目缺失或 count 不对');
    }

    // 6. 同一 SESSIONS_DIR 重启，断言历史被恢复
    child = spawnServer({ SESSIONS_DIR: sessionsDir }, PERSIST_PORT);
    await waitHealth(PERSIST_URL, 20000);
    const third = await open();
    const restored = await emitAck(third, 'session:join', { sessionId, mode: 'chat' });
    const messages = (restored && restored.session && restored.session.messages) || [];
    if (messages.length !== 2) {
      throw new Error('persist: 重启后消息数量应为 2，实际 ' + messages.length);
    }
    if (messages[0].role !== 'user' || messages[0].text !== question) {
      throw new Error('persist: 用户消息未正确恢复');
    }
    if (messages[1].role !== 'assistant' || messages[1].text !== answer) {
      throw new Error('persist: 助手消息未正确恢复');
    }
    if (messages[1].streaming) {
      throw new Error('persist: 恢复的历史消息不应处于流式中');
    }

    console.log('[persist] restored messages =', messages.length, '| content matched =', true);

    third.close();
    await killChild(child);
    child = null;
    if (!(await waitPortFree(PERSIST_URL, 10000))) {
      throw new Error('persist: 3999 端口未释放');
    }

    // 7. 单个分片损坏：仍然能启动、留下 corrupt 备份、其他会话不受影响
    fs.writeFileSync(shard, '{not json', 'utf8');
    child = spawnServer({ SESSIONS_DIR: sessionsDir }, PERSIST_PORT);
    const health = await waitHealth(PERSIST_URL, 20000);
    if (!health || !health.ok) throw new Error('persist: 损坏分片导致服务不可用');

    const backups = fs
      .readdirSync(sessionsDir)
      .filter((name) => /^persist-smoke-1\.corrupt-.*\.json$/.test(name));
    if (backups.length === 0) throw new Error('persist: 未生成分片 corrupt 备份');

    const fourth = await open();
    const otherJoin = await emitAck(fourth, 'session:join', { sessionId: otherId, mode: 'chat' });
    const otherMessages = (otherJoin && otherJoin.session && otherJoin.session.messages) || [];
    if (otherMessages.length !== 1 || otherMessages[0].text !== 'persist-other') {
      throw new Error('persist: 损坏分片影响了其他会话');
    }

    console.log('[persist] corrupt fallback = ok | backup =', backups[0], '| other session ok');
  } catch (err) {
    if (child && child.logTail) {
      console.error('[persist] 子进程最后输出:\n' + child.logTail.trim());
    }
    throw err;
  } finally {
    // 8. 收尾：关连接、杀子进程、删临时目录
    for (const socket of sockets) {
      try {
        socket.close();
      } catch (err) {
        // 忽略
      }
    }
    await killChild(child);
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch (err) {
      console.warn('[persist] 清理临时目录失败:', err.message);
    }
  }
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-smoke-'));
  const sessionsDir = path.join(dir, 'sessions');
  const opLogFile = path.join(dir, 'operations.json');
  let child = null;
  let failed = null;

  try {
    console.log('Nova smoke test -> ' + SMOKE_URL + '（临时存储 ' + dir + '）');
    child = spawnServer(
      { SESSIONS_DIR: sessionsDir, NOVA_OPLOG_FILE: opLogFile },
      SMOKE_PORT
    );
    await waitHealth(SMOKE_URL, 30000);

    await testChat();
    await testSemantic();
    await testAgent();
    await testRestore();
    await testHuman();
    await testPersist();
  } catch (err) {
    failed = err;
  } finally {
    await killChild(child);
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch (err) {
      console.warn('[smoke] 清理临时目录失败:', err.message);
    }
  }

  if (failed) {
    if (child && child.logTail) {
      console.error('[smoke] 子进程最后输出:\n' + child.logTail.trim());
    }
    console.error('\n测试失败:', failed.message);
    process.exit(1);
  }

  console.log('\n全部通过。');
  process.exit(0);
})();
