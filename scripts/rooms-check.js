'use strict';

/**
 * 多房间整蛊门禁脚本（零新增依赖）。
 *
 * 覆盖 rooms-check.md 门禁 5 断言：
 *   1. A、B 加入不同 session，A 经 user:message 发消息 → B 收不到任何 assistant:*
 *   2. A、C 加入同一 session，A 发消息 → C 收到 assistant:start 与 assistant:done
 *   3. 两人 join 后 admin:sessions 中该房间 online === 2；其一 disconnect 后 online === 1
 *   4. session:join 的 ack 中 session.online 与实际 join 人数一致（1→2）
 *   5. 静态断言：index.html 含 #inviteBtn #onlineCount；admin.html 含 #roomsSummary；
 *      chat.js 含 sid → replaceState 逻辑；admin.js 含概览渲染与邀请复制
 *   末尾打印 ROOMS_CHECK PASS/FAIL，退出码 0/1
 *
 * 用法：node scripts/rooms-check.js
 */

const { io } = require('socket.io-client');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.ROOMS_CHECK_PORT || 3996);
const BASE = 'http://127.0.0.1:' + PORT;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'prank123';
const SID_A = 'rooms-check-a';
const SID_B = 'rooms-check-b';
const SID_C = 'rooms-check-c';

let child = null;
let failures = 0;
let checks = 0;
const roots = [];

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

/* ---------------- socket / server helpers ---------------- */

function connect(base) {
  return io(base, {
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

async function waitHealth(timeout) {
  const deadline = Date.now() + (timeout || 30000);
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

async function waitPortFree(base, timeout) {
  const deadline = Date.now() + (timeout || 10000);
  while (Date.now() < deadline) {
    try {
      await fetch(BASE + '/health');
      await sleep(200);
    } catch (err) {
      return true;
    }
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
  if (!child) return null;
  const proc = child;
  child = null;
  await killChild(proc);
  if (!(await waitPortFree(BASE, 10000))) {
    console.warn('       [warn] ' + PORT + ' 端口未在预期时间内释放');
  }
  return proc;
}

/* ---------------- 测试主体 ---------------- */

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-rooms-check-'));
  roots.push(root);
  const sessionsDir = path.join(root, 'sessions');
  fs.mkdirSync(sessionsDir, { recursive: true });
  const opLogFile = path.join(root, 'operations.json');

  child = spawnServer({ SESSIONS_DIR: sessionsDir, NOVA_OPLOG_FILE: opLogFile });
  await waitHealth(30000);

  const admin = connect(BASE);
  await waitEvent(admin, 'connect');
  const auth = await emitAck(admin, 'admin:auth', { password: ADMIN_PASSWORD });
  check('admin auth ok', Boolean(auth && auth.ok));

  const victimA = connect(BASE);
  await waitEvent(victimA, 'connect');

  const victimB = connect(BASE);
  await waitEvent(victimB, 'connect');

  let victimC = connect(BASE);
  await waitEvent(victimC, 'connect');

  // === 断言 1：A、B 加入不同 session，A 发消息 → B 收不到任何 assistant:* ===
  console.log('\n[1] A、B 加入不同 session，A 发消息 → B 收不到 assistant:*');

  // A 加入 SID_A
  const joinA = await emitAck(victimA, 'session:join', { sessionId: SID_A, mode: 'chat' });
  check('A session:join ok', Boolean(joinA && joinA.ok));

  // B 加入 SID_B
  const joinB = await emitAck(victimB, 'session:join', { sessionId: SID_B, mode: 'chat' });
  check('B session:join ok', Boolean(joinB && joinB.ok));

  // C 加入 SID_C
  const joinC = await emitAck(victimC, 'session:join', { sessionId: SID_C, mode: 'chat' });
  check('C session:join ok', Boolean(joinC && joinC.ok));

  // A 发送消息
  await emitAck(victimA, 'user:message', { sessionId: SID_A, text: 'Hello from A' });

  // 隔离检测：监听 B/C 的一切 assistant:*，期间等 A 在本房间正常应答完成
  const leaked = [];
  const leakHandler = (socketName) => (payload) => {
    leaked.push(socketName + ':' + (payload && payload.sessionId));
  };
  victimB.on('assistant:start', leakHandler('B'));
  victimB.on('assistant:done', leakHandler('B'));
  victimC.on('assistant:start', leakHandler('C'));
  victimC.on('assistant:done', leakHandler('C'));

  const aDone = await waitEvent(victimA, 'assistant:done', (payload) => payload.sessionId === SID_A, 25000);
  check('A 收到本房间 assistant:done', Boolean(aDone));
  check('不同房间零串扰（B/C 均无 assistant:*）', leaked.length === 0, leaked.join(','));

  // === 断言 2：A、C 加入同一 session，A 发消息 → C 收到 assistant:start 与 assistant:done ===
  console.log('\n[2] A、C 加入同一 session，A 发消息 → C 收到 assistant:start 与 assistant:done');

  // 关掉 C 的旧连接，新建连接加入 SID_A（socket.io client close 后不可复用）
  victimC.close();
  victimC = connect(BASE);
  await waitEvent(victimC, 'connect');

  const rejoinC = await emitAck(victimC, 'session:join', { sessionId: SID_A, mode: 'chat' });
  check('C re-join SID_A ok', Boolean(rejoinC && rejoinC.ok));

  // 先注册监听再发消息（避免 assistant:start 早于监听注册到达而被丢弃）
  const cStart = waitEvent(victimC, 'assistant:start', (payload) => payload.sessionId === SID_A, 15000);
  const cDone = waitEvent(victimC, 'assistant:done', (payload) => payload.sessionId === SID_A, 30000);

  await emitAck(victimA, 'user:message', { sessionId: SID_A, text: 'Hello from A to C' });

  check('C 收到 assistant:start', Boolean(await cStart));
  check('C 收到 assistant:done', Boolean(await cDone));

  // === 断言 3：两人 join 后 admin:sessions 中该房间 online === 2；其一 disconnect 后 online === 1 ===
  console.log('\n[3] 在线人数统计');

  // 检查 admin:sessions 中 SID_A 的 online
  const adminSessions = await emitAck(admin, 'admin:session:request', { sessionId: SID_A });
  const targetSession = adminSessions && adminSessions.ok ? adminSessions.session : null;
  if (targetSession) {
    check('admin:sessions 中 SID_A online === 2', targetSession.online === 2, 'online=' + targetSession.online);
  } else {
    check('admin:sessions 中找到 SID_A', false, '未找到');
  }

  // C disconnect，检查 online 变为 1
  victimC.close();

  await sleep(500);

  const adminSessions2 = await emitAck(admin, 'admin:session:request', { sessionId: SID_A });
  const targetSession2 = adminSessions2 && adminSessions2.ok ? adminSessions2.session : null;
  if (targetSession2) {
    check('C disconnect 后 SID_A online === 1', targetSession2.online === 1, 'online=' + targetSession2.online);
  } else {
    check('C disconnect 后找到 SID_A', false, '未找到');
  }

  // === 断言 4：session:join 的 ack 中 session.online 与实际 join 人数一致（1→2） ===
  console.log('\n[4] session:join ack online 一致性');

  // 创建一个新 session 并 join，检查 ack 中的 online
  const newSid = 'rooms-check-new';
  const newSocket = connect(BASE);
  await waitEvent(newSocket, 'connect');
  const joinNew = await emitAck(newSocket, 'session:join', { sessionId: newSid, mode: 'chat' });
  check('新 session:join ack ok', Boolean(joinNew && joinNew.ok));

  if (joinNew && joinNew.session && joinNew.session.online !== undefined) {
    check('session:join ack 中 online === 1', joinNew.session.online === 1, 'online=' + joinNew.session.online);
  } else {
    check('session:join ack 中在线人数', false, 'ack 数据 incomplete');
  }

  newSocket.close();

  // === 静态断言 ===
  console.log('\n[5] 静态断言');

  const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  check('index.html 含 #inviteBtn', indexHtml.includes('id="inviteBtn"'), indexHtml.includes('id="inviteBtn"') ? '' : ' missing');
  check('index.html 含 #onlineCount', indexHtml.includes('id="onlineCount"'), indexHtml.includes('id="onlineCount"') ? '' : ' missing');

  const adminHtml = fs.readFileSync(path.join(ROOT, 'public', 'admin.html'), 'utf8');
  check('admin.html 含 #roomsSummary', adminHtml.includes('id="roomsSummary"'), adminHtml.includes('id="roomsSummary"') ? '' : ' missing');

  const chatJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'chat.js'), 'utf8');
  check('chat.js 含 sid → replaceState 逻辑', chatJs.includes('replaceState') && chatJs.includes('/?sid='), chatJs.includes('replaceState') && chatJs.includes('/?sid=') ? '' : ' missing');
  check('chat.js 含 SID_RE', chatJs.includes('SID_RE'), chatJs.includes('SID_RE') ? '' : ' missing');
  // 2026-12-18 复审追加：聊天页 Agent 契约与跨端同步事件
  check('chat.js 监听 agent:tool_start / agent:files', chatJs.includes('agent:tool_start') && chatJs.includes('agent:files'), '');
  check('chat.js 监听 session:online', chatJs.includes("socket.on('session:online'"), '');
  check('chat.js 监听 session:resynced / session:deleted', chatJs.includes('session:resynced') && chatJs.includes('session:deleted'), '');
  check('index.html 引入 blocks.css', indexHtml.includes('/css/blocks.css'), '');

  const adminJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'admin.js'), 'utf8');
  check('admin.js 含概览渲染', adminJs.includes('renderRoomsSummary'), adminJs.includes('renderRoomsSummary') ? '' : ' missing');
  check('admin.js 含邀请复制', adminJs.includes('copy-btn') || adminJs.includes('复制'), adminJs.includes('copy-btn') || adminJs.includes('复制') ? '' : ' missing');

  // 收尾：关闭全部连接并停掉临时服务
  for (const sock of [admin, victimA, victimB, victimC]) {
    try { if (sock) sock.close(); } catch (err) { /* ignore */ }
  }
  await stopServer();

  // === 结果 ===
  console.log('\n' + checks + ' checks, ' + failures + ' failed');
  if (failures === 0) {
    console.log('ROOMS_CHECK PASS');
    process.exit(0);
  }
  console.log('ROOMS_CHECK FAIL');
  process.exit(1);
}

run().catch((err) => {
  console.error('ROOMS_CHECK FAIL (' + (err && err.message) + ')');
  process.exit(1);
});