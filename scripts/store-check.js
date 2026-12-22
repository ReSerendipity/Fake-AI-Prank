'use strict';

/**
 * 持久化 v2 门禁脚本（零新增依赖）。
 *
 * 覆盖：
 *   1. 分片落地：3 个会话 → 3 个 <id>.json + index.json，且没有全量 sessions.json
 *   2. 写放大：只写被 touch 的会话分片，其他分片哈希 + mtime 不变
 *   3. 损坏隔离：单分片非法 JSON → 启动 ok + corrupt 备份 + 其他会话可恢复
 *   4. 旧数据迁移：legacy sessions.json → 分片，旧文件改名保留，内容无损
 *   5. 容量上限：520 个分片 → 启动后剩 500，最旧被淘汰
 *
 * 用法：node scripts/store-check.js
 * 退出码 0 = PASS。
 */

const { io } = require('socket.io-client');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.STORE_CHECK_PORT || 3998);
const BASE = 'http://127.0.0.1:' + PORT;

const roots = [];
let child = null;
let failures = 0;
let checks = 0;

function check(name, ok, detail) {
  checks += 1;
  if (ok) {
    console.log('  OK   ' + name + (detail ? ' | ' + detail : ''));
    return true;
  }
  failures += 1;
  console.error('  FAIL ' + name + (detail ? ' | ' + detail : ''));
  return false;
}

function note(text) {
  console.log('       ' + text);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tempRoot(tag) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-store-check-' + tag + '-'));
  roots.push(root);
  return root;
}

function connect() {
  return io(BASE, {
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
    const timer = setTimeout(() => reject(new Error('等待 ack 超时: ' + event)), timeout || 5000);
    socket.emit(event, payload, (result) => {
      clearTimeout(timer);
      resolve(result);
    });
  });
}

async function waitHealth(timeout) {
  const deadline = Date.now() + (timeout || 120000);
  let lastError = null;

  while (Date.now() < deadline) {
    try {
      const res = await fetch(BASE + '/health');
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

async function waitPortFree(timeout) {
  const deadline = Date.now() + (timeout || 10000);
  while (Date.now() < deadline) {
    try {
      await fetch(BASE + '/health');
    } catch (err) {
      return true;
    }
    await sleep(200);
  }
  return false;
}

function spawnServer(env) {
  const baseEnv = Object.assign({}, process.env);
  delete baseEnv.SESSIONS_FILE;
  delete baseEnv.SESSIONS_DIR;

  const proc = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    cwd: ROOT,
    env: Object.assign(baseEnv, env || {}, { PORT: String(PORT) }),
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  proc.logTail = '';
  const onData = (chunk) => {
    proc.logTail = (proc.logTail + String(chunk)).slice(-4000);
  };
  proc.stdout.on('data', onData);
  proc.stderr.on('data', onData);
  return proc;
}

function killChild(proc) {
  return new Promise((resolve) => {
    if (!proc || proc.exitCode !== null || proc.signalCode) {
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    proc.once('exit', finish);
    try {
      proc.kill();
    } catch (err) {
      finish();
      return;
    }

    setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch (err) {
        // 进程已经退出
      }
      finish();
    }, 5000);
  });
}

async function stopServer() {
  if (!child) return;
  const proc = child;
  child = null;
  await killChild(proc);
  if (!(await waitPortFree(10000))) {
    console.warn('       [warn] ' + PORT + ' 端口未在预期时间内释放');
  }
  return proc;
}

/**
 * 启动子进程并等 /health。端口刚释放时 Windows 偶尔会短暂 EADDRINUSE/拒连，
 * 这里重试，避免门禁脚本本身抖动。
 */
async function startServer(env) {
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    child = spawnServer(env);
    try {
      const health = await waitHealth(30000);
      return health;
    } catch (err) {
      lastError = err;
      const tail = (child && child.logTail) || '';
      await stopServer();
      if (attempt === 2 || tail.indexOf('EADDRINUSE') === -1) {
        throw new Error(err.message + (tail ? ' | 子进程输出尾部: ' + tail.trim().slice(-300) : ''));
      }
      await sleep(800);
    }
  }
  throw lastError;
}

function hashFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function mtime(file) {
  return fs.statSync(file).mtimeMs;
}

function sizeOf(file) {
  try {
    return fs.statSync(file).size;
  } catch (err) {
    return 0;
  }
}

function pad(id, index) {
  return 'cap-' + String(index).padStart(3, '0');
}

function buildSession(id, updatedAt, text, extraMessages) {
  const messages = [
    {
      id: 'm1-' + id,
      role: 'user',
      text: text || '容量测试消息',
      reasoning: '',
      toolCalls: [],
      files: [],
      streaming: false,
      createdAt: updatedAt,
    },
  ];

  for (const extra of extraMessages || []) {
    messages.push({
      id: 'm' + (messages.length + 1) + '-' + id,
      role: 'assistant',
      text: extra,
      reasoning: '',
      toolCalls: [],
      files: [],
      streaming: false,
      createdAt: updatedAt + messages.length,
    });
  }

  return {
    id,
    mode: 'chat',
    createdAt: updatedAt,
    updatedAt,
    status: 'idle',
    generation: 0,
    lastScenarioId: null,
    settings: {
      tokensPerSecond: 28,
      reasoningTokensPerSecond: 70,
      pacing: { enabled: true, intensity: 0.7 },
    },
    messages,
  };
}

function writeShard(dir, session) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, session.id + '.json'),
    JSON.stringify({ version: 1, savedAt: Date.now(), session }),
    'utf8'
  );
}

async function joinAndRead(sessionId) {
  const socket = connect();
  try {
    await waitEvent(socket, 'connect');
    const result = await emitAck(socket, 'session:join', { sessionId, mode: 'chat' });
    if (!result || !result.ok) return null;
    return result.session;
  } finally {
    socket.close();
  }
}

/** 阶段 1：3 个会话 → 分片 + 索引。返回会话目录，供阶段 2/3 复用。 */
async function phaseShards() {
  const root = tempRoot('shards');
  const dir = path.join(root, 'sessions');
  const ids = ['store-check-a', 'store-check-b', 'store-check-c'];

  await startServer({ SESSIONS_DIR: dir });

  await Promise.all(
    ids.map(async (id) => {
      const socket = connect();
      try {
        await waitEvent(socket, 'connect');
        const join = await emitAck(socket, 'session:join', { sessionId: id, mode: 'chat' });
        if (!join || !join.ok) throw new Error('session:join 失败: ' + id);
        const done = waitEvent(socket, 'assistant:done', (payload) => payload.sessionId === id, 30000);
        await emitAck(socket, 'user:message', { sessionId: id, text: '1+1' });
        const result = await done;
        if (!result || !result.message || !result.message.text) {
          throw new Error('回答为空: ' + id);
        }
      } finally {
        socket.close();
      }
    })
  );

  await sleep(900);
  await stopServer();

  const names = fs.readdirSync(dir);
  note('目录: ' + names.sort().join(', '));

  check('3 个会话分片', ids.every((id) => fs.existsSync(path.join(dir, id + '.json'))));
  check('index.json 存在', fs.existsSync(path.join(dir, 'index.json')));
  check('没有全量 sessions.json', !fs.existsSync(path.join(dir, 'sessions.json')));

  let index = null;
  try {
    index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  } catch (err) {
    index = null;
  }
  check(
    '索引 3 条且 count=2',
    Boolean(index && index.entries) &&
      Object.keys(index.entries).length === 3 &&
      ids.every((id) => index.entries[id] && index.entries[id].count === 2),
    index ? JSON.stringify(Object.keys(index.entries)) : 'index 不可读'
  );

  return dir;
}

/** 阶段 2：只写 B，A 分片哈希 + mtime 必须不变。 */
async function phaseWriteAmplification(dir) {
  const fileA = path.join(dir, 'store-check-a.json');
  const fileB = path.join(dir, 'store-check-b.json');
  const fileC = path.join(dir, 'store-check-c.json');
  const fileIndex = path.join(dir, 'index.json');

  const aHashBefore = hashFile(fileA);
  const aMtimeBefore = mtime(fileA);
  const bHashBefore = hashFile(fileB);
  const bMtimeBefore = mtime(fileB);
  const cHashBefore = hashFile(fileC);
  const oldBytes = sizeOf(fileA) + sizeOf(fileB) + sizeOf(fileC);

  await startServer({ SESSIONS_DIR: dir });

  const socket = connect();
  try {
    await waitEvent(socket, 'connect');
    const join = await emitAck(socket, 'session:join', { sessionId: 'store-check-b', mode: 'chat' });
    if (!join || !join.ok) throw new Error('B 会话 join 失败');
    const done = waitEvent(socket, 'assistant:done', (payload) => payload.sessionId === 'store-check-b', 30000);
    await emitAck(socket, 'user:message', { sessionId: 'store-check-b', text: '1+1' });
    await done;
  } finally {
    socket.close();
  }

  await sleep(900);
  await stopServer();

  const bHashAfter = hashFile(fileB);
  const aUnchanged = hashFile(fileA) === aHashBefore && mtime(fileA) === aMtimeBefore;

  check('A 分片哈希 + mtime 未变', aUnchanged);
  check('B 分片已更新', bHashAfter !== bHashBefore && mtime(fileB) > bMtimeBefore);
  check('C 分片未被动过', hashFile(fileC) === cHashBefore);

  const newBytes = sizeOf(fileB) + sizeOf(fileIndex);
  note(
    '写放大: 旧方案每次 flush ≈ ' + oldBytes + ' B（全部会话重写）' +
      ' → 本次实际 ' + newBytes + ' B（B 分片 ' + sizeOf(fileB) + ' B + 索引 ' + sizeOf(fileIndex) + ' B）' +
      '，节省 ' + (100 - Math.round((newBytes / oldBytes) * 100)) + '%'
  );

  return { oldBytes, newBytes, aUnchanged };
}

/** 阶段 3：损坏 A 分片 → 启动 ok + 备份 + B/C 仍可恢复。 */
async function phaseCorruption(dir) {
  const fileA = path.join(dir, 'store-check-a.json');
  fs.writeFileSync(fileA, '{not json', 'utf8');

  const health = await startServer({ SESSIONS_DIR: dir });
  check('/health 仍 ok', Boolean(health && health.ok));

  const backups = fs.readdirSync(dir).filter((name) => /^store-check-a\.corrupt-.*\.json$/.test(name));
  check('A 生成 corrupt 备份', backups.length > 0, backups[0] || 'none');

  const sessionB = await joinAndRead('store-check-b');
  const sessionC = await joinAndRead('store-check-c');
  check(
    'B 仍可恢复（4 条消息）',
    Boolean(sessionB && Array.isArray(sessionB.messages) && sessionB.messages.length === 4),
    sessionB ? sessionB.messages.length + ' 条' : '加载失败'
  );
  check(
    'C 仍可恢复（2 条消息）',
    Boolean(sessionC && Array.isArray(sessionC.messages) && sessionC.messages.length === 2),
    sessionC ? sessionC.messages.length + ' 条' : '加载失败'
  );

  await sleep(300);
  await stopServer();
}

/** 阶段 4：legacy 全量文件 → 分片，旧文件改名保留，内容无损。 */
async function phaseMigration() {
  const root = tempRoot('migrate');
  const dir = path.join(root, 'sessions');
  const legacyFile = path.join(root, 'sessions.json');
  const stamp = Date.now();

  const legacy = {
    version: 1,
    savedAt: stamp,
    sessions: [
      Object.assign(buildSession('migrated-one', stamp, '迁移消息一', ['迁移回答一']), {
        mode: 'chat',
        lastScenarioId: 'math-one',
      }),
      Object.assign(buildSession('migrated-two', stamp - 5000, '迁移消息二', []), {
        mode: 'agent',
      }),
    ],
  };
  fs.writeFileSync(legacyFile, JSON.stringify(legacy), 'utf8');

  await startServer({ SESSIONS_DIR: dir, SESSIONS_FILE: legacyFile });

  check('分片 migrated-one 存在', fs.existsSync(path.join(dir, 'migrated-one.json')));
  check('分片 migrated-two 存在', fs.existsSync(path.join(dir, 'migrated-two.json')));

  const migratedFiles = fs.readdirSync(root).filter((name) => /^sessions\.migrated-.*\.json$/.test(name));
  check('legacy 改名为 sessions.migrated-*', migratedFiles.length === 1, migratedFiles[0] || 'none');
  check('原 legacy sessions.json 已移走', !fs.existsSync(legacyFile));

  let archived = null;
  try {
    archived = JSON.parse(fs.readFileSync(path.join(root, migratedFiles[0]), 'utf8'));
  } catch (err) {
    archived = null;
  }
  check(
    'migrated 备份仍含 2 条会话',
    Boolean(archived && Array.isArray(archived.sessions) && archived.sessions.length === 2)
  );

  const one = await joinAndRead('migrated-one');
  const two = await joinAndRead('migrated-two');
  const textsOne = one && Array.isArray(one.messages) ? one.messages.map((m) => m.text) : [];
  const textsTwo = two && Array.isArray(two.messages) ? two.messages.map((m) => m.text) : [];

  check(
    '迁移后 migrated-one 消息数/文本一致',
    textsOne.length === 2 && textsOne[0] === '迁移消息一' && textsOne[1] === '迁移回答一',
    JSON.stringify(textsOne)
  );
  check('迁移后 migrated-two 消息数一致', textsTwo.length === 1 && textsTwo[0] === '迁移消息二');

  let index = null;
  try {
    index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  } catch (err) {
    index = null;
  }
  check('迁移后索引 2 条', Boolean(index && index.entries) && Object.keys(index.entries).length === 2);

  await sleep(300);
  await stopServer();
}

/** 阶段 5：520 个分片 → 启动后保留 500（淘汰最旧 20 个）。 */
async function phaseCapacity() {
  const root = tempRoot('capacity');
  const dir = path.join(root, 'sessions');
  fs.mkdirSync(dir, { recursive: true });

  for (let i = 0; i < 520; i += 1) {
    writeShard(dir, buildSession(pad('cap', i), 1000 + i, '容量测试消息 ' + i));
  }
  note('预置分片: ' + fs.readdirSync(dir).filter((n) => /^cap-\d{3}\.json$/.test(n)).length);

  await startServer({ SESSIONS_DIR: dir });
  await sleep(500);

  const files = fs.readdirSync(dir).filter((name) => /^cap-\d{3}\.json$/.test(name));
  check('启动后剩 500 个分片', files.length === 500, String(files.length));
  check(
    '最旧 20 个被淘汰',
    !fs.existsSync(path.join(dir, 'cap-000.json')) && !fs.existsSync(path.join(dir, 'cap-019.json'))
  );
  check('最新的 cap-519 保留', fs.existsSync(path.join(dir, 'cap-519.json')));

  let index = null;
  try {
    index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  } catch (err) {
    index = null;
  }
  check('索引同步为 500 条', Boolean(index && index.entries) && Object.keys(index.entries).length === 500);

  await stopServer();
}

async function runPhase(label, fn) {
  console.log('\n[' + label + ']');
  try {
    return await fn();
  } catch (err) {
    check(label + ' 未抛异常', false, err && err.message);
    if (child && child.logTail) {
      console.error('  子进程最后输出:\n' + child.logTail.trim());
    }
    await stopServer();
    return null;
  }
}

(async () => {
  console.log('Nova store check -> ' + BASE);
  const dir = await runPhase('分片与索引', phaseShards);
  if (dir) {
    await runPhase('写放大', () => phaseWriteAmplification(dir));
    await runPhase('损坏隔离', () => phaseCorruption(dir));
  } else {
    check('写放大', false, '阶段 1 失败，跳过');
    check('损坏隔离', false, '阶段 1 失败，跳过');
  }
  await runPhase('旧数据迁移', phaseMigration);
  await runPhase('容量上限', phaseCapacity);

  await stopServer();
  for (const root of roots) {
    try {
      fs.rmSync(root, { recursive: true, force: true });
    } catch (err) {
      console.warn('  清理临时目录失败: ' + err.message);
    }
  }

  console.log('\n' + checks + ' checks, ' + failures + ' failed');
  console.log(failures === 0 ? 'STORE_CHECK PASS' : 'STORE_CHECK FAIL (' + failures + ')');
  process.exit(failures === 0 ? 0 : 1);
})().catch((err) => {
  console.error('STORE_CHECK FAIL (' + (err && err.message) + ')');
  process.exit(1);
});
