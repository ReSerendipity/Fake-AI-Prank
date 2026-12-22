'use strict';

/**
 * 后台操作日志 + 撤销 门禁脚本（零新增依赖）。
 *
 * 覆盖（严格按 _dispatch/prompts/NOVA-P5-ops-log.md 的门禁 5）：
 *   1. auth 成功 → 日志 1 条 login；
 *   2. setMode chat→human→undo → session.mode === 'chat'，原条目 undone=true，新增一条 undo；
 *   3. settings 改 intensity→undo → settings 还原；
 *   4. inject→undo → 消息数回到 mark；
 *   5. inject→再发一条 user:message→undo 该 inject → 返回错误（被覆盖）；
 *   6. reset 条目 undoable=false 且 undo 报错；
 *   7. 重启服务 → 日志仍在（≥N 条，含 undone 状态）；
 *   8. 构造 600 条（直接调 oplog.append 循环）→ 文件内 ops ≤500 且最新一条保留。
 *
 * 自起服务（PORT/SESSIONS_DIR 临时）；末尾打印 OPLOG_CHECK PASS/FAIL。
 */

const { io } = require('socket.io-client');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.OPLOG_CHECK_PORT || 3997);
const BASE = 'http://127.0.0.1:' + PORT;
const PASSWORD = process.env.ADMIN_PASSWORD || 'prank123';
const SID = 'oplog-check-s1';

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

/* ---------------- socket / server helpers（store-check.js 同款） ---------------- */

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
  if (!child) return null;
  const proc = child;
  child = null;
  await killChild(proc);
  if (!(await waitPortFree(10000))) {
    console.warn('       [warn] ' + PORT + ' 端口未在预期时间内释放');
  }
  return proc;
}

function waitDone(socket, sessionId, timeout) {
  return waitEvent(
    socket,
    'assistant:done',
    function (payload) {
      return Boolean(payload) && payload.sessionId === sessionId;
    },
    timeout || 30000
  );
}

/* ---------------- 测试主体 ---------------- */

function findOp(ops, pred) {
  for (let i = ops.length - 1; i >= 0; i -= 1) {
    if (pred(ops[i])) return ops[i];
  }
  return null;
}

async function phaseLoginAndSetMode(admin, victim) {
  console.log('\n[1] auth 登录日志');
  const auth = await emitAck(admin, 'admin:auth', { password: PASSWORD });
  check('auth ok', Boolean(auth && auth.ok));

  const list = await emitAck(admin, 'admin:ops:list', { limit: 50 });
  check('ops list ok', Boolean(list && list.ok));
  check('auth 成功 → 日志 1 条 login', Boolean(list && list.ops && list.ops.length === 1), list && list.ops ? list.ops.length + ' 条' : '无');
  const login = list && list.ops && list.ops[0];
  check(
    'login 条目正确（session=- / detail.ok=true / undoable=false / undone=false）',
    Boolean(login) &&
      login.action === 'login' &&
      login.session === '-' &&
      login.detail &&
      login.detail.ok === true &&
      login.undoable === false &&
      login.undone === false
  );

  console.log('\n[2] setMode chat→human→undo');
  const join = await emitAck(victim, 'session:join', { sessionId: SID, mode: 'chat' });
  check('session:join ok', Boolean(join && join.ok));

  const setMode = await emitAck(admin, 'admin:setMode', { sessionId: SID, mode: 'human' });
  check('setMode human ok', Boolean(setMode && setMode.ok));
  const req = await emitAck(admin, 'admin:session:request', { sessionId: SID });
  check('切换后 mode === human', Boolean(req && req.ok && req.session && req.session.mode === 'human'));

  const list2 = await emitAck(admin, 'admin:ops:list', { limit: 50 });
  const setModeOp = findOp(list2.ops || [], function (op) {
    return op.action === 'set_mode';
  });
  check('set_mode 条目存在', Boolean(setModeOp));
  check(
    'set_mode detail {from:chat,to:human} / undoable=true',
    Boolean(setModeOp) &&
      setModeOp.detail.from === 'chat' &&
      setModeOp.detail.to === 'human' &&
      setModeOp.undoable === true
  );

  const undoAck = await emitAck(admin, 'admin:op:undo', { opId: setModeOp.id });
  check('undo set_mode ok', Boolean(undoAck && undoAck.ok));
  check('undo 返回 op', Boolean(undoAck && undoAck.op && undoAck.op.id === setModeOp.id));
  const req2 = await emitAck(admin, 'admin:session:request', { sessionId: SID });
  check('undo 后 session.mode === chat', Boolean(req2 && req2.ok && req2.session && req2.session.mode === 'chat'));

  const list3 = await emitAck(admin, 'admin:ops:list', { limit: 50 });
  const setModeOpAfter = findOp(list3.ops || [], function (op) {
    return op.action === 'set_mode';
  });
  check('原 set_mode undone=true', Boolean(setModeOpAfter) && setModeOpAfter.undone === true);
  const undoEntries = (list3.ops || []).filter(function (op) {
    return op.action === 'undo';
  });
  check('新增一条 undo 记录', undoEntries.length >= 1, 'count=' + undoEntries.length);
}

async function phaseSettingsUndo(admin) {
  console.log('\n[3] settings 改 intensity→undo → settings 还原');
  const sid = SID;
  const sreq = await emitAck(admin, 'admin:session:request', { sessionId: sid });
  check('session 请求 ok', Boolean(sreq && sreq.ok));
  const intensityBefore = sreq.session.settings.pacing.intensity;

  const setInt = await emitAck(admin, 'admin:settings', { sessionId: sid, pacing: { intensity: 0.9 } });
  check('settings ok', Boolean(setInt && setInt.ok));
  const sreq2 = await emitAck(admin, 'admin:session:request', { sessionId: sid });
  check('intensity 已改为 0.9', Math.abs((sreq2.session.settings.pacing.intensity || 0) - 0.9) < 1e-9);

  const list = await emitAck(admin, 'admin:ops:list', { limit: 50 });
  const setOp = findOp(list.ops || [], function (op) {
    return op.action === 'settings';
  });
  check('settings 条目存在', Boolean(setOp));
  check(
    'settings detail changed 含 pacing.intensity',
    Boolean(setOp) && Array.isArray(setOp.detail.changed) && setOp.detail.changed.indexOf('pacing.intensity') !== -1
  );

  const undoS = await emitAck(admin, 'admin:op:undo', { opId: setOp.id });
  check('undo settings ok', Boolean(undoS && undoS.ok));
  const sreq3 = await emitAck(admin, 'admin:session:request', { sessionId: sid });
  check('settings 还原（intensity 回到 ' + intensityBefore + '）', sreq3.session.settings.pacing.intensity === intensityBefore);
}

async function phaseInjectUndo(admin, victim) {
  console.log('\n[4] inject→undo → 消息数回到 mark');
  const sid = SID;
  const inj = await emitAck(admin, 'admin:inject', { sessionId: sid, scenarioId: 'identity' });
  check('inject ok', Boolean(inj && inj.ok));
  await waitDone(victim, sid, 30000);

  const sreq = await emitAck(admin, 'admin:session:request', { sessionId: sid });
  check('inject 后消息数 1', sreq.session.messages.length === 1, 'count=' + sreq.session.messages.length);

  const list = await emitAck(admin, 'admin:ops:list', { limit: 50 });
  const injOp = findOp(list.ops || [], function (op) {
    return op.action === 'inject';
  });
  check('inject 条目存在', Boolean(injOp));
  check(
    'inject detail（scenario=identity / len=1）',
    Boolean(injOp) && injOp.detail && injOp.detail.scenario === 'identity' && injOp.detail.len === 1
  );

  const undoI = await emitAck(admin, 'admin:op:undo', { opId: injOp.id });
  check('undo inject ok', Boolean(undoI && undoI.ok));
  const sreq2 = await emitAck(admin, 'admin:session:request', { sessionId: sid });
  check('undo 后消息数回到 mark(0)', sreq2.session.messages.length === 0, 'count=' + sreq2.session.messages.length);
}

async function phaseInjectCovered(admin, victim) {
  console.log('\n[5] inject→再发一条 user:message→undo 该 inject → 返回错误');
  const sid = SID;
  const inj = await emitAck(admin, 'admin:inject', { sessionId: sid, scenarioId: 'greeting' });
  check('inject(greeting) ok', Boolean(inj && inj.ok));
  await waitDone(victim, sid, 30000);

  await emitAck(victim, 'user:message', { sessionId: sid, text: '你好' });
  await waitDone(victim, sid, 30000);

  const sreq = await emitAck(admin, 'admin:session:request', { sessionId: sid });
  check('后续消息已追加，消息数 > mark', sreq.session.messages.length > 1, 'count=' + sreq.session.messages.length);

  const list = await emitAck(admin, 'admin:ops:list', { limit: 50 });
  const injOp = findOp(list.ops || [], function (op) {
    return op.action === 'inject' && !op.undone;
  });
  check('未撤销的 inject 条目存在', Boolean(injOp));
  const undoCovered = await emitAck(admin, 'admin:op:undo', { opId: injOp.id });
  check(
    'undo 该 inject → 错误（已被后续操作覆盖）',
    Boolean(!undoCovered.ok) && undoCovered.error === '已被后续操作覆盖，无法撤销',
    undoCovered && undoCovered.error
  );
}

async function phaseResetNotUndoable(admin) {
  console.log('\n[6] reset 条目 undoable=false 且 undo 报错');
  const sid = SID;
  const resetAck = await emitAck(admin, 'admin:reset', { sessionId: sid });
  check('reset ok', Boolean(resetAck && resetAck.ok));

  const list = await emitAck(admin, 'admin:ops:list', { limit: 50 });
  const resetOp = findOp(list.ops || [], function (op) {
    return op.action === 'reset';
  });
  check('reset 条目存在', Boolean(resetOp));
  check('reset undoable=false', Boolean(resetOp) && resetOp.undoable === false);
  const undoReset = await emitAck(admin, 'admin:op:undo', { opId: resetOp.id });
  check(
    'reset undo → 报错（该操作不可撤销）',
    Boolean(!undoReset.ok) && undoReset.error === '该操作不可撤销',
    undoReset && undoReset.error
  );
  return list.ops ? list.ops.length : 0;
}

async function phaseRestart(listCountBefore) {
  console.log('\n[7] 重启服务 → 日志仍在（≥N 条，含 undone 状态）');
  // 关连接后杀子进程
  for (const sock of [global.__oplog_admin, global.__oplog_victim]) {
    try { sock.close(); } catch (err) { /* ignore */ }
  }
  await stopServer();
  await sleep(600); // 等 200ms 防抖 flush

  child = spawnServer({ SESSIONS_DIR: global.__oplog_sessionsDir, NOVA_OPLOG_FILE: global.__oplogOpFile, ADMIN_PASSWORD: PASSWORD });
  await waitHealth(30000);

  const admin2 = connect();
  await waitEvent(admin2, 'connect');
  global.__oplog_admin = admin2;
  const auth2 = await emitAck(admin2, 'admin:auth', { password: PASSWORD });
  check('restart 后 auth ok', Boolean(auth2 && auth2.ok));

  const list = await emitAck(admin2, 'admin:ops:list', { limit: 50 });
  check('重启后 ops 列表 ok', Boolean(list && list.ok));
  const ops = list && list.ops ? list.ops : [];
  check('重启后日志仍在（≥N 条）', ops.length >= listCountBefore, 'ops=' + ops.length + ' >= ' + listCountBefore);

  const setModeOpAfter = findOp(ops, function (op) {
    return op.action === 'set_mode';
  });
  check('重启后 set_mode undone=true（已持久化）', Boolean(setModeOpAfter) && setModeOpAfter.undone === true);

  const undoAfter = ops.filter(function (op) {
    return op.action === 'undo';
  });
  check('重启后含 undo 记录', undoAfter.length >= 1, 'count=' + undoAfter.length);

  // 重启后 undo 一律不可用（快照不落盘 → '已过期'）
  const injOpStill = findOp(ops, function (op) {
    return op.action === 'inject' && !op.undone;
  });
  if (injOpStill) {
    const undoExpired = await emitAck(admin2, 'admin:op:undo', { opId: injOpStill.id });
    check(
      '重启后 undo 该未撤销 inject → 已过期',
      Boolean(!undoExpired.ok) && undoExpired.error === '已过期',
      undoExpired && undoExpired.error
    );
  } else {
    check('重启后可取到未撤销 inject 条目（用于断言已过期）', false, '未找到');
  }
}

async function phasePrune600() {
  console.log('\n[8] 构造 600 条 → 文件内 ops ≤500 且最新一条保留');
  const opLogModule = require(path.join(ROOT, 'server', 'oplog'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-oplog-prune-'));
  roots.push(dir);
  const file = path.join(dir, 'operations.json');
  opLogModule.initOpLog({ file: file });
  for (let i = 0; i < 600; i += 1) {
    opLogModule.append({ session: '-', action: 'login', detail: { n: i }, undoable: false });
  }
  const flushed = opLogModule.flushSync();
  check('flushSync ok', flushed && flushed.ok);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  check('文件结构 version=1', data.version === 1);
  check('文件内 ops ≤500', data.ops.length <= 500, 'ops=' + data.ops.length);
  check('最新一条保留（id=600）', data.ops[data.ops.length - 1].id === 600, 'last id=' + (data.ops.length ? data.ops[data.ops.length - 1].id : 'none'));
  check('丢最旧（首条 id=101）', data.ops[0].id === 101, 'first id=' + (data.ops.length ? data.ops[0].id : 'none'));
}

async function run() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-oplog-check-'));
  roots.push(root);
  const sessionsDir = path.join(root, 'sessions');
  const opLogFile = path.join(root, 'operations.json');
  global.__oplog_sessionsDir = sessionsDir;
  global.__oplogOpFile = opLogFile;

  child = spawnServer({ SESSIONS_DIR: sessionsDir, NOVA_OPLOG_FILE: opLogFile, ADMIN_PASSWORD: PASSWORD });
  await waitHealth(30000);

  const admin = connect();
  await waitEvent(admin, 'connect');
  global.__oplog_admin = admin;
  const victim = connect();
  await waitEvent(victim, 'connect');
  global.__oplog_victim = victim;

  try {
    await phaseLoginAndSetMode(admin, victim);
    await phaseSettingsUndo(admin);
    await phaseInjectUndo(admin, victim);
    await phaseInjectCovered(admin, victim);
    const countBeforeRestart = await phaseResetNotUndoable(admin);
    await phaseRestart(countBeforeRestart);
    await phasePrune600();
  } catch (err) {
    check('主流程未抛异常', false, err && err.message);
    if (child && child.logTail) {
      console.error('  子进程最后输出:\n' + child.logTail.trim());
    }
  } finally {
    for (const sock of [global.__oplog_admin, global.__oplog_victim]) {
      try { if (sock) sock.close(); } catch (err) { /* ignore */ }
    }
    await stopServer();
    for (const r of roots) {
      try { fs.rmSync(r, { recursive: true, force: true }); } catch (err) { /* ignore */ }
    }
  }

  console.log('\n' + checks + ' checks, ' + failures + ' failed');
  if (failures === 0) {
    console.log('OPLOG_CHECK PASS');
    process.exit(0);
  }
  console.log('OPLOG_CHECK FAIL');
  process.exit(1);
}

run().catch((err) => {
  console.error('OPLOG_CHECK FAIL (' + (err && err.message) + ')');
  process.exit(1);
});
