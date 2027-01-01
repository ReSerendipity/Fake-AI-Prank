'use strict';

const http = require('http');
const os = require('os');
const path = require('path');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { Server } = require('socket.io');
const engine = require('./engine');
const pacing = require('./pacing');
const storeModule = require('./store');
const opLog = require('./oplog');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const ADMIN_PASSWORD = String(
  process.env.ADMIN_PASSWORD ||
  (engine.getConfig().admin && engine.getConfig().admin.password) ||
  'prank123'
);

// 初始化后台操作日志（默认 data/operations.json；NOVA_OPLOG_FILE 可覆盖，供测试）
opLog.initOpLog();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.get('/api/info', (req, res) => {
  const cfg = engine.getConfig();
  res.json({
    port: PORT,
    urls: lanUrls(PORT),
    brand: cfg.brand || {},
    adminPasswordRequired: true,
  });
});

app.get('/health', (req, res) => {
  res.json({ ok: true, uptime: process.uptime(), matcher: engine.getMatcherInfo() });
});

// 页面入口限流：/、/agent、/admin 都会经 res.sendFile 读盘，按来源 IP 限制请求频率
// （CodeQL js/missing-rate-limiting；/health 与 /api/info 不受影响）。
const pageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { ok: false, error: '请求过于频繁，请稍后再试' },
});

app.get('/', pageLimiter, (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.get('/agent', pageLimiter, (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'agent.html'));
});

app.get('/admin', pageLimiter, (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

app.use(express.static(PUBLIC_DIR));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true },
  maxHttpBufferSize: 2e6,
});

// 内存里只保留“热”会话（缓存），冷会话按需从分片懒加载，超出上限的 idle 会话会被卸载。
const sessions = new Map();
let messageSeq = 0;
let evictedTotal = 0;

const CACHE_MAX = (() => {
  const configured = Number(process.env.NOVA_SESSION_CACHE_MAX);
  if (Number.isFinite(configured) && configured > 0) return Math.floor(configured);
  return storeModule.DEFAULT_CACHE_MAX;
})();

// 会话内容变化：更新修改时间 + 置脏（200ms 防抖后只写该会话分片）
function touch(session) {
  if (!session) return;
  session.updatedAt = Date.now();
  storeModule.scheduleSave(session);
}

/**
 * LRU 卸载：缓存超过 CACHE_MAX 时，挑 status==='idle' && online===0 且最久未更新的会话，
 * 先同步写盘再移出内存。正在生成（status!=='idle'）或有人在线的一律不动。
 */
function maybeEvict(protectId) {
  let evicted = 0;
  while (sessions.size > CACHE_MAX) {
    let victim = null;
    for (const session of sessions.values()) {
      if (session.id === protectId) continue;
      if (session.status !== 'idle' || session.online > 0) continue;
      if (!victim || session.updatedAt < victim.updatedAt) victim = session;
    }
    if (!victim) break;
    storeModule.saveSession(victim.id, victim);
    sessions.delete(victim.id);
    evicted += 1;
  }
  evictedTotal += evicted;
  if (evicted > 0) {
    console.log('[store] evicted ' + evicted + ' idle sessions (cache max ' + CACHE_MAX + ', total ' + evictedTotal + ')');
  }
  return evicted;
}

/** 懒加载：缓存未命中时读单文件，成功则放入缓存并触发 LRU 卸载。 */
function getSession(id) {
  if (!safeSessionId(id)) return null;
  const cached = sessions.get(id);
  if (cached) return cached;

  const raw = storeModule.loadSession(id);
  if (!raw) return null;

  const session = hydrateSession(raw);
  maybeEvict(id);
  return session;
}

function lanUrls(port) {
  const urls = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      const family = net.family === 'IPv4' || net.family === 4;
      if (family && !net.internal) {
        urls.push('http://' + net.address + ':' + port);
      }
    }
  }
  return urls;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nextMessageId() {
  messageSeq += 1;
  return 'm' + messageSeq + '-' + Date.now().toString(36);
}

function safeSessionId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(id);
}

function defaultPacing(cfg) {
  const configured = (cfg && cfg.streaming && cfg.streaming.pacing) || {};
  return pacing.normalizeSettings(configured, pacing.DEFAULT_SETTINGS);
}

function createSession(id, mode) {
  const cfg = engine.getConfig();
  const safeMode = mode === 'agent' ? 'agent' : mode === 'human' ? 'human' : 'chat';
  const session = {
    id,
    mode: safeMode,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
    status: 'idle',
    generation: 0,
    lastScenarioId: null,
    settings: {
      tokensPerSecond: (cfg.streaming && cfg.streaming.tokensPerSecond) || 28,
      reasoningTokensPerSecond: (cfg.streaming && cfg.streaming.reasoningTokensPerSecond) || 70,
      pacing: defaultPacing(cfg),
    },
    online: 0,
  };
  sessions.set(id, session);
  maybeEvict(id);
  return session;
}

/**
 * 把磁盘上的分片快照还原成运行时会话（补 id / 重置 streaming 状态）。
 * 不合法字段由 store.sanitizeSession 在读取时已处理。
 */
function hydrateSession(raw) {
  const session = createSession(raw.id, raw.mode);
  session.messages = (Array.isArray(raw.messages) ? raw.messages : []).map((message) => {
    const copy = Object.assign({}, message);
    if (!copy.id) copy.id = nextMessageId();
    return copy;
  });
  session.status = 'idle';
  session.generation = 0;
  session.lastScenarioId = typeof raw.lastScenarioId === 'string' ? raw.lastScenarioId : null;

  const createdAt = Number(raw.createdAt);
  const updatedAt = Number(raw.updatedAt);
  if (Number.isFinite(createdAt) && createdAt > 0) session.createdAt = createdAt;
  if (Number.isFinite(updatedAt) && updatedAt > 0) session.updatedAt = updatedAt;

  session.settings = storeModule.sanitizeSettings(raw.settings, session.settings);
  return session;
}

/**
 * 启动流程：迁移旧全量文件 → 索引对账 → 容量淘汰 → 打一行日志。
 * 全程不把历史会话的消息载入内存（只有索引摘要）。
 */
function initPersistence() {
  const info = storeModule.initStore({
    dir: process.env.SESSIONS_DIR,
    legacyFile: process.env.SESSIONS_FILE,
  });
  const migrated = storeModule.migrateLegacy();
  const reconciled = storeModule.reconcileIndex();
  const pruned = storeModule.pruneIfNeeded();
  const total = storeModule.listSummaries().length;

  console.log(
    '[store] dir=' + info.dir +
    ' | migrated ' + (migrated.migrated || 0) +
    ' | sessions ' + total + ' (lazy)' +
    ' | index +' + reconciled.added + '/~' + reconciled.updated + '/-' + reconciled.removed +
    ' | pruned ' + pruned.pruned +
    ' | corrupt ' + storeModule.corruptCount()
  );

  return { migrated, reconciled, pruned, total };
}

function adminSession(session) {
  return {
    id: session.id,
    mode: session.mode,
    status: session.status,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    messages: session.messages.map((message) => clone(message)),
    settings: Object.assign({}, session.settings),
    online: session.online,
  };
}

function slimMessage(message) {
  return {
    id: message.id,
    role: message.role,
    text: message.text,
    reasoning: message.reasoning,
    toolCalls: clone(message.toolCalls || []),
    files: clone(message.files || []),
    streaming: Boolean(message.streaming),
    createdAt: message.createdAt,
  };
}

function victimSession(session) {
  return {
    id: session.id,
    // 对访客隐藏“真人模式”，只暴露聊天/Agent 两种外观
    mode: session.mode === 'agent' ? 'agent' : 'chat',
    status: session.status,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    messages: session.messages.map(slimMessage),
    settings: Object.assign({}, session.settings),
    online: session.online,
  };
}

function summary(session) {
  const last = session.messages[session.messages.length - 1];
  return {
    id: session.id,
    mode: session.mode,
    status: session.status,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    count: session.messages.length,
    online: session.online,
    preview: last ? String(last.text || last.reasoning || '').slice(0, 60) : '',
    lastRole: last ? last.role : null,
  };
}

function sessionList() {
  const byId = new Map();
  for (const entry of storeModule.listSummaries()) byId.set(entry.id, entry);
  // 刚建立、还没落盘（0 条消息）的会话也要出现在列表里
  for (const session of sessions.values()) {
    if (!byId.has(session.id)) byId.set(session.id, null);
  }

  const list = [];
  for (const [id, entry] of byId) {
    const live = sessions.get(id);
    if (live) {
      list.push(summary(live));
      continue;
    }
    list.push({
      id,
      mode: entry.mode,
      status: entry.status || 'idle',
      createdAt: entry.createdAt || 0,
      updatedAt: entry.updatedAt || 0,
      count: entry.count || 0,
      online: 0,
      preview: entry.preview || '',
      lastRole: entry.lastRole || null,
    });
  }

  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

function broadcastSessions() {
  io.to('admins').emit('admin:sessions', sessionList());
}

function emitSession(session, event, data) {
  const base = { sessionId: session.id };
  const full = clone(data || {});
  const slim = clone(data || {});

  if (slim.message) slim.message = slimMessage(slim.message);

  io.to('session:' + session.id).emit(event, Object.assign({}, base, slim));
  io.to('admins').emit(event, Object.assign({}, base, full));
}

// ---------------- 后台操作日志（P5） ----------------

// 内存里的撤销快照（set_mode / settings / inject / reply 用；不落盘）
const opSnapshots = new Map();

// 后台登录失败限速：同一来源连续失败达到上限后短时锁定，避免被脚本试密码。
const AUTH_MAX_FAILS = 5;
const AUTH_LOCK_MS = 30 * 1000;
const authAttempts = new Map();

/** 向 admins 广播操作日志变更；前端收到后重拉。 */
function broadcastOpsChanged() {
  io.to('admins').emit('admin:ops_changed', {});
}

/** setMode 之后的后续动作：status idle、touch、generation+1、socket:mode 广播、刷新会话列表。 */
function applyModeTail(session, mode) {
  session.status = 'idle';
  touch(session);
  session.generation += 1;
  io.to('session:' + session.id).emit('session:mode', {
    sessionId: session.id,
    mode: mode === 'agent' ? 'agent' : 'chat',
  });
  io.to('admins').emit('session:mode', { sessionId: session.id, mode });
  broadcastSessions();
}

/** 记录一条后台操作日志；undoable 时登记撤销 handler + 可选快照。 */
function recordOp(entry, opts) {
  const op = opLog.append(entry);
  if (!op) return null;
  if (opts && opts.snapshot) opSnapshots.set(op.id, opts.snapshot);
  if (opts && typeof opts.undo === 'function') opLog.registerUndo(op.id, opts.undo);
  broadcastOpsChanged();
  return op;
}

/** set_mode 撤销：mode 恢复为 detail.from，并走一遍 setMode 的后续动作。 */
function undoSetMode(op) {
  const session = getSession(op.session);
  if (!session) return { ok: false, error: '会话不存在' };
  session.mode = op.detail.from;
  applyModeTail(session, session.mode);
  return { ok: true };
}

/** settings 撤销：恢复入库快照（旧 settings 克隆）。 */
function undoSettings(op) {
  const session = getSession(op.session);
  if (!session) return { ok: false, error: '会话不存在' };
  const snapshot = opSnapshots.get(op.id);
  if (!snapshot) return { ok: false, error: '已过期' };
  session.settings = clone(snapshot);
  touch(session);
  emitSession(session, 'session:settings', { settings: clone(session.settings) });
  broadcastSessions();
  return { ok: true };
}

/** inject / reply 的撤销：截断到 messageMark，期间无其他消息追加时才可撤。 */
function undoTruncateMessages(snapshot) {
  return function undoMessages(op) {
    const session = getSession(op.session);
    if (!session) return { ok: false, error: '会话不存在' };
    if (!(session.messages.length <= snapshot.expectedMaxLen) || !(session.messages.length > snapshot.messageMark)) {
      return { ok: false, error: '已被后续操作覆盖，无法撤销' };
    }
    session.messages.length = snapshot.messageMark;
    touch(session);
    // 访客端与后台都按服务端结果整体重绘，避免后台撤销后两端消息不一致
    emitSession(session, 'session:resynced', { session: victimSession(session) });
    broadcastSessions();
    return { ok: true };
  };
}

function abortGeneration(session, message) {
  if (!message) return;
  message.streaming = false;
  message.aborted = true;
  session.status = 'idle';
  touch(session);
  emitSession(session, 'assistant:done', { message: clone(message) });
  broadcastSessions();
}

/**
 * 流式吐字：延迟由 server/pacing.js 计算（起手停顿/标点停顿/burst/卡顿），
 * 平均速度仍锁在 settings.tokensPerSecond 附近，这里不再叠加任何随机因子。
 */
async function streamText(session, message, field, text, rate, generation, event) {
  const settings = session.settings || {};
  const pacingSettings = settings.pacing || {};
  const enabled = pacingSettings.enabled !== false;
  const intensity = enabled ? pacing.normalizeIntensity(pacingSettings.intensity) : 0;

  for (const chunk of pacing.planChunks(text, { rate, intensity, rng: Math.random })) {
    if (session.generation !== generation) return false;
    // 先把这一块的停顿走完，再吐字：起手停顿/标点停顿都作用在“字出现之前”
    await sleep(chunk.delay);
    if (session.generation !== generation) return false;
    message[field] += chunk.text;
    emitSession(session, event, { messageId: message.id, delta: chunk.text });
  }

  return true;
}

/**
 * 每条剧本可以写多组「思考 + 答案」（variants），每次播放随机抽一组。
 * 变体只需要写出要变化的字段（reasoning / answer / delayMs 等），
 * 没写的字段回落到剧本顶层，旧格式（只有顶层 reasoning/answer）继续可用。
 */
function pickVariant(payload) {
  const variants = Array.isArray(payload.variants) ? payload.variants : null;
  if (!variants || variants.length === 0) return payload;
  const variant = variants[Math.floor(Math.random() * variants.length)];
  if (!variant || typeof variant !== 'object') return payload;
  return { ...payload, ...variant };
}

function normalizePath(value) {
  return String(value == null ? '' : value)
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');
}

function pathsEqual(a, b) {
  return normalizePath(a) === normalizePath(b);
}

/**
 * Rename / Move 的 arg 支持两种写法：
 *   'old.js -> new.js'（也认 → / =>）
 *   'old.js new.js'
 */
function parseRenameArg(arg) {
  const text = String(arg || '').trim();
  if (!text) return null;
  const arrows = text.split(/\s*(?:->|→|=>)\s*/).filter(Boolean);
  if (arrows.length >= 2) return [normalizePath(arrows[0]), normalizePath(arrows[arrows.length - 1])];
  const parts = text.split(/\s+/);
  if (parts.length >= 2) return [normalizePath(parts[0]), normalizePath(parts.slice(1).join(' '))];
  return null;
}

/**
 * 工具调用里的 Delete / Rename(Move) 会真实反映到最终展示的文件列表：
 * Delete 按路径删除，Rename 改路径；其余工具调用不影响文件。
 */
function applyFileOps(files, toolCalls) {
  let out = (files || []).map((file) => ({ ...file }));
  for (const call of toolCalls || []) {
    if (!call || typeof call !== 'object') continue;
    const tool = String(call.tool || '').toLowerCase();
    const arg = String(call.arg || '').trim();
    if (!arg) continue;

    if (tool === 'delete') {
      out = out.filter((file) => !pathsEqual(file.path, arg));
    } else if (tool === 'rename' || tool === 'move') {
      const pair = parseRenameArg(arg);
      if (!pair) continue;
      for (const file of out) {
        if (pathsEqual(file.path, pair[0])) file.path = pair[1];
      }
    }
  }
  return out;
}

async function runScenario(session, payload, options) {
  const opts = options || {};
  const cfg = engine.getConfig();
  const generation = (session.generation += 1);

  const picked = pickVariant(payload);
  const reasoning = Array.isArray(picked.reasoning)
    ? picked.reasoning.join('\n')
    : String(picked.reasoning || '');
  const answer = String(picked.answer || '');
  const delay = Number(
    picked.delayMs != null
      ? picked.delayMs
      : cfg.streaming && cfg.streaming.thinkingDelayMs != null
        ? cfg.streaming.thinkingDelayMs
        : 900
  );

  const message = {
    id: nextMessageId(),
    role: 'assistant',
    text: '',
    reasoning: '',
    scenarioId: payload.id || null,
    matchScore: opts.matchScore == null ? null : Number(opts.matchScore.toFixed(3)),
    matchSource: opts.matchSource || null,
    toolCalls: [],
    files: Array.isArray(payload.files) ? clone(payload.files) : [],
    streaming: true,
    createdAt: Date.now(),
  };

  session.messages.push(message);
  session.status = 'thinking';
  session.updatedAt = Date.now();

  emitSession(session, 'assistant:start', { message: clone(message) });
  emitSession(session, 'assistant:phase', { phase: 'thinking' });
  broadcastSessions();

  await sleep(Math.max(0, delay * (0.75 + Math.random() * 0.5)));
  if (session.generation !== generation) {
    abortGeneration(session, message);
    return;
  }

  if (reasoning) {
    session.status = 'reasoning';
    emitSession(session, 'assistant:phase', { phase: 'reasoning' });
    const ok = await streamText(
      session,
      message,
      'reasoning',
      reasoning,
      session.settings.reasoningTokensPerSecond,
      generation,
      'assistant:reasoning_delta'
    );
    if (!ok) {
      abortGeneration(session, message);
      return;
    }
    emitSession(session, 'assistant:reasoning_done', { messageId: message.id });
  }

  if (Array.isArray(payload.toolCalls) && payload.toolCalls.length > 0) {
    emitSession(session, 'assistant:phase', { phase: 'tools' });

    for (const call of payload.toolCalls) {
      if (session.generation !== generation) {
        abortGeneration(session, message);
        return;
      }

      const tool = {
        id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
        tool: call.tool || 'Bash',
        arg: call.arg || '',
        output: '',
        status: 'running',
      };
      message.toolCalls.push(tool);
      emitSession(session, 'agent:tool_start', {
        messageId: message.id,
        tool: clone(tool),
      });

      await sleep(350 + Math.random() * 700);
      if (session.generation !== generation) {
        abortGeneration(session, message);
        return;
      }

      tool.status = 'done';
      tool.output = call.output || 'done';
      emitSession(session, 'agent:tool_done', {
        messageId: message.id,
        tool: clone(tool),
      });
    }
  }

  const finalFiles = applyFileOps(payload.files, payload.toolCalls);
  message.files = finalFiles;
  if (finalFiles.length > 0) {
    emitSession(session, 'agent:files', {
      messageId: message.id,
      files: clone(finalFiles),
    });
    await sleep(250);
  }

  if (session.generation !== generation) {
    abortGeneration(session, message);
    return;
  }

  session.status = 'answering';
  emitSession(session, 'assistant:phase', { phase: 'answering' });

  const ok = await streamText(
    session,
    message,
    'text',
    answer,
    session.settings.tokensPerSecond,
    generation,
    'assistant:answer_delta'
  );
  if (!ok) {
    abortGeneration(session, message);
    return;
  }

  message.streaming = false;
  session.status = 'idle';
  touch(session);
  emitSession(session, 'assistant:done', { message: clone(message) });
  broadcastSessions();
}

function requireAdmin(socket) {
  return socket.data.isAdmin === true;
}

io.on('connection', (socket) => {
  socket.data.sessionIds = new Set();
  socket.data.isAdmin = false;

  socket.on('session:join', (payload, ack) => {
    const id = String((payload && payload.sessionId) || '');
    if (!safeSessionId(id)) {
      if (typeof ack === 'function') ack({ ok: false, error: 'invalid session id' });
      return;
    }

    const requestedMode =
      payload && payload.mode === 'agent'
        ? 'agent'
        : payload && payload.mode === 'human'
          ? 'human'
          : 'chat';
    let session = getSession(id);
    if (!session) session = createSession(id, requestedMode);
    maybeEvict(id);

    if (!socket.data.sessionIds.has(id)) {
      socket.data.sessionIds.add(id);
      socket.join('session:' + id);
      session.online += 1;
    }

    // 在线人数实时同步给房间内的所有围观者（含自己），不再只靠 join 时的 state
    io.to('session:' + id).emit('session:online', { sessionId: id, online: session.online });
    socket.emit('session:state', victimSession(session));
    broadcastSessions();
    if (typeof ack === 'function') ack({ ok: true, session: victimSession(session) });
  });

  // 服务端重启后会话由 store 从磁盘恢复；浏览器本地记录仍可通过本事件补回（双保险）。
  socket.on('session:restore', (payload, ack) => {
    const id = String((payload && payload.sessionId) || '');
    const session = getSession(id);

    if (!session || !socket.data.sessionIds.has(id)) {
      if (typeof ack === 'function') ack({ ok: false, error: 'session not found' });
      return;
    }

    if (session.messages.length > 0) {
      if (typeof ack === 'function') {
        ack({ ok: true, skipped: true, messages: session.messages.map(slimMessage) });
      }
      return;
    }

    const incoming = Array.isArray(payload && payload.messages)
      ? payload.messages.slice(-60)
      : [];
    const restored = [];
    let budget = 300000;

    for (const raw of incoming) {
      if (!raw || (raw.role !== 'user' && raw.role !== 'assistant')) continue;

      const text = String(raw.text || '').slice(0, 4000);
      const reasoning = String(raw.reasoning || '').slice(0, 4000);
      if (!text && !reasoning) continue;

      const toolCalls = Array.isArray(raw.toolCalls)
        ? raw.toolCalls.slice(0, 20).map((tool) => ({
            id: String(tool.id || ''),
            tool: String(tool.tool || ''),
            arg: String(tool.arg || '').slice(0, 500),
            output: String(tool.output || '').slice(0, 2000),
            status: 'done',
          }))
        : [];

      const files = Array.isArray(raw.files)
        ? raw.files.slice(0, 10).map((file) => ({
            path: String(file.path || '').slice(0, 300),
            language: String(file.language || '').slice(0, 40),
            code: String(file.code || '').slice(0, 50000),
          }))
        : [];

      const size =
        text.length +
        reasoning.length +
        JSON.stringify(toolCalls).length +
        JSON.stringify(files).length;
      if (size > budget) break;
      budget -= size;

      restored.push({
        id: nextMessageId(),
        role: raw.role,
        text,
        reasoning,
        toolCalls,
        files,
        streaming: false,
        createdAt: Number(raw.createdAt) || Date.now(),
        restored: true,
      });
    }

    session.messages = restored;
    session.status = 'idle';
    touch(session);

    emitSession(session, 'session:restored', { count: restored.length });
    broadcastSessions();

    if (typeof ack === 'function') {
      ack({ ok: true, count: restored.length, messages: restored.map(slimMessage) });
    }
  });

  socket.on('user:message', async (payload, ack) => {
    const id = String((payload && payload.sessionId) || '');
    const text = String((payload && payload.text) || '').trim().slice(0, 2000);

    if (!safeSessionId(id) || !text) {
      if (typeof ack === 'function') ack({ ok: false, error: 'invalid message' });
      return;
    }

    const session = getSession(id);
    if (!session) {
      if (typeof ack === 'function') ack({ ok: false, error: 'session not found' });
      return;
    }

    const message = {
      id: nextMessageId(),
      role: 'user',
      text,
      createdAt: Date.now(),
    };
    session.messages.push(message);
    touch(session);
    emitSession(session, 'message:new', { message: clone(message) });
    broadcastSessions();

    if (session.mode === 'human') {
      session.status = 'waiting_human';
      emitSession(session, 'assistant:phase', { phase: 'waiting_human' });
      io.to('admins').emit('admin:incoming', { sessionId: session.id, text });
      broadcastSessions();
      if (typeof ack === 'function') ack({ ok: true, mode: 'human', message: clone(message) });
      return;
    }

    let matched = null;
    try {
      matched = await engine.matchScenario(text, session.mode, {
        lastId: session.lastScenarioId,
      });
    } catch (err) {
      console.error('[match] 匹配失败，按未匹配处理: ' + err.message);
      matched = null;
    }

    if (matched) {
      session.lastScenarioId = matched.scenario.id;
      runScenario(session, matched.scenario, {
        matchScore: matched.score,
        matchSource: matched.source,
      }).catch((err) => {
        console.error('[stream] 播放剧本失败:', err);
        emitSession(session, 'assistant:error', { error: '剧本播放失败' });
      });
      if (typeof ack === 'function') {
        ack({
          ok: true,
          matched: matched.scenario.id,
          score: Number(matched.score.toFixed(3)),
          source: matched.source || 'lexical',
          message: clone(message),
        });
      }
      return;
    }

    const fallback = engine.getFallback();
    runScenario(session, fallback, { matchScore: 0, matchSource: 'fallback' }).catch((err) => {
      console.error('[stream] 播放拒绝词失败:', err);
      emitSession(session, 'assistant:error', { error: '剧本播放失败' });
    });
    if (typeof ack === 'function') {
      ack({ ok: true, matched: null, message: clone(message) });
    }
  });

  socket.on('admin:auth', (payload, ack) => {
    const key = String((socket.handshake && socket.handshake.address) || 'unknown');
    const now = Date.now();
    const previous = authAttempts.get(key);
    if (previous && previous.lockedUntil && previous.lockedUntil <= now) {
      authAttempts.delete(key);
    }
    const attempt = authAttempts.get(key) || { fails: 0, lockedUntil: 0 };

    if (attempt.lockedUntil && attempt.lockedUntil > now) {
      const waitSec = Math.max(1, Math.ceil((attempt.lockedUntil - now) / 1000));
      if (typeof ack === 'function') ack({ ok: false, error: '尝试过多，请 ' + waitSec + ' 秒后再试' });
      return;
    }

    const password = String((payload && payload.password) || '');
    if (password !== ADMIN_PASSWORD) {
      attempt.fails += 1;
      if (attempt.fails >= AUTH_MAX_FAILS) {
        attempt.fails = 0;
        attempt.lockedUntil = now + AUTH_LOCK_MS;
        authAttempts.set(key, attempt);
        if (typeof ack === 'function') ack({ ok: false, error: '尝试过多，请 30 秒后再试' });
        return;
      }
      authAttempts.set(key, attempt);
      if (typeof ack === 'function') ack({ ok: false, error: '密码错误' });
      return;
    }

    authAttempts.delete(key);
    socket.data.isAdmin = true;
    socket.join('admins');
    socket.emit('admin:auth:result', { ok: true });
    socket.emit('admin:sessions', sessionList());
    socket.emit('admin:scenarios', {
      chat: engine.listScenarios('chat'),
      agent: engine.listScenarios('agent'),
    });
    socket.emit('admin:config', {
      brand: engine.getConfig().brand,
      streaming: engine.getConfig().streaming,
      matching: engine.getConfig().matching,
    });
    recordOp({ session: '-', action: 'login', detail: { ok: true }, undoable: false });
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('admin:refresh', () => {
    if (!requireAdmin(socket)) return;
    socket.emit('admin:sessions', sessionList());
  });

  socket.on('admin:session:request', (payload, ack) => {
    if (!requireAdmin(socket)) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    const session = getSession(String((payload && payload.sessionId) || ''));
    if (!session) {
      if (typeof ack === 'function') ack({ ok: false, error: '会话不存在' });
      return;
    }
    if (typeof ack === 'function') ack({ ok: true, session: adminSession(session) });
  });

  socket.on('admin:reply', (payload, ack) => {
    if (!requireAdmin(socket)) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    const session = getSession(String((payload && payload.sessionId) || ''));
    const text = String((payload && payload.text) || '').trim().slice(0, 4000);
    if (!session || !text) {
      if (typeof ack === 'function') ack({ ok: false, error: '内容为空' });
      return;
    }
    if (session.mode !== 'human') {
      if (typeof ack === 'function') {
        ack({ ok: false, error: '当前不是真人模式，请先切换会话模式' });
      }
      return;
    }

    const reasoning = String((payload && payload.reasoning) || '').trim();
    const delayMs = Number(payload && payload.delayMs);
    const messageMark = session.messages.length;
    runScenario(session, {
      reasoning: reasoning ? reasoning.split(/\n+/) : [],
      answer: text,
      delayMs: Number.isFinite(delayMs) ? Math.max(0, Math.min(8000, delayMs)) : 700,
    }).catch((err) => {
      console.error('[admin:reply]', err);
      emitSession(session, 'assistant:error', { error: '回复失败' });
    });
    touch(session);
    const expectedMaxLen = session.messages.length;

    recordOp(
      {
        session: session.id,
        action: 'reply',
        detail: { len: expectedMaxLen - messageMark },
        undoable: true,
      },
      { undo: undoTruncateMessages({ messageMark: messageMark, expectedMaxLen: expectedMaxLen }) }
    );

    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('admin:setMode', (payload, ack) => {
    if (!requireAdmin(socket)) return;
    const session = getSession(String((payload && payload.sessionId) || ''));
    const mode = payload && payload.mode;
    if (!session || !['chat', 'agent', 'human'].includes(mode)) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    const from = session.mode;
    session.mode = mode;
    applyModeTail(session, mode);
    recordOp(
      {
        session: session.id,
        action: 'set_mode',
        detail: { from: from, to: mode },
        undoable: true,
      },
      { undo: undoSetMode }
    );
    if (typeof ack === 'function') ack({ ok: true, mode });
  });

  socket.on('admin:settings', (payload, ack) => {
    if (!requireAdmin(socket)) return;
    const session = getSession(String((payload && payload.sessionId) || ''));
    if (!session) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }

    const before = clone(session.settings);

    const tokens = Number(payload && payload.tokensPerSecond);
    const reasoningTokens = Number(payload && payload.reasoningTokensPerSecond);
    if (Number.isFinite(tokens)) {
      session.settings.tokensPerSecond = Math.max(5, Math.min(200, tokens));
    }
    if (Number.isFinite(reasoningTokens)) {
      session.settings.reasoningTokensPerSecond = Math.max(5, Math.min(300, reasoningTokens));
    }

    // 打字拟真：只认布尔 + 0~1 的强度，其它一律忽略（老客户端不传就保持原值）
    const pacingPayload = payload && payload.pacing;
    if (pacingPayload && typeof pacingPayload === 'object') {
      const current = pacing.normalizeSettings(session.settings.pacing, defaultPacing(engine.getConfig()));
      if (typeof pacingPayload.enabled === 'boolean') current.enabled = pacingPayload.enabled;
      const intensity = Number(pacingPayload.intensity);
      if (Number.isFinite(intensity)) {
        // 步长 0.1，夹到 0..1
        current.intensity = Math.max(0, Math.min(1, Math.round(intensity * 10) / 10));
      }
      session.settings.pacing = current;
    }

    const changed = [];
    if (session.settings.tokensPerSecond !== before.tokensPerSecond) changed.push('tokensPerSecond');
    if (session.settings.reasoningTokensPerSecond !== before.reasoningTokensPerSecond) changed.push('reasoningTokensPerSecond');
    if (session.settings.pacing.enabled !== before.pacing.enabled) changed.push('pacing.enabled');
    if (session.settings.pacing.intensity !== before.pacing.intensity) changed.push('pacing.intensity');

    recordOp(
      {
        session: session.id,
        action: 'settings',
        detail: { changed: changed },
        undoable: true,
      },
      { snapshot: clone(before), undo: undoSettings }
    );
    touch(session);
    emitSession(session, 'session:settings', { settings: clone(session.settings) });
    if (typeof ack === 'function') ack({ ok: true, settings: session.settings });
  });

  socket.on('admin:reset', (payload, ack) => {
    if (!requireAdmin(socket)) return;
    const session = getSession(String((payload && payload.sessionId) || ''));
    if (!session) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    const cleared = session.messages.length;
    session.generation += 1;
    session.messages = [];
    session.status = 'idle';
    session.lastScenarioId = null;
    touch(session);
    storeModule.saveSession(session.id, session);
    emitSession(session, 'session:reset', {});
    broadcastSessions();
    recordOp({ session: session.id, action: 'reset', detail: { cleared: cleared }, undoable: false });
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('admin:inject', (payload, ack) => {
    if (!requireAdmin(socket)) return;
    const session = getSession(String((payload && payload.sessionId) || ''));
    if (!session) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }

    const mode = session.mode === 'agent' ? 'agent' : 'chat';
    const id = String((payload && payload.scenarioId) || '');
    const scenario = engine.getScenario(mode, id) || engine.getScenario('chat', id);
    if (!scenario) {
      if (typeof ack === 'function') ack({ ok: false, error: '剧本不存在' });
      return;
    }

    const messageMark = session.messages.length;
    session.lastScenarioId = scenario.id;
    touch(session);
    runScenario(session, scenario, { matchScore: 1 }).catch((err) => {
      console.error('[admin:inject]', err);
    });
    const expectedMaxLen = session.messages.length;

    recordOp(
      {
        session: session.id,
        action: 'inject',
        detail: { scenario: scenario.id, len: expectedMaxLen - messageMark },
        undoable: true,
      },
      { undo: undoTruncateMessages({ messageMark: messageMark, expectedMaxLen: expectedMaxLen }) }
    );

    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('admin:reload', (payload, ack) => {
    if (!requireAdmin(socket)) return;
    const info = engine.reloadData();
    io.to('admins').emit('admin:scenarios', {
      chat: engine.listScenarios('chat'),
      agent: engine.listScenarios('agent'),
    });
    io.to('admins').emit('admin:config', {
      brand: engine.getConfig().brand,
      streaming: engine.getConfig().streaming,
      matching: engine.getConfig().matching,
    });
    io.to('admins').emit('admin:notice', {
      text: '剧本已重新加载：聊天 ' + info.chat + ' 条 / Agent ' + info.agent + ' 条',
    });
    recordOp({ session: '-', action: 'reload', detail: { chat: info.chat, agent: info.agent }, undoable: false });
    if (typeof ack === 'function') ack({ ok: true, info });
  });

  socket.on('admin:delete', (payload, ack) => {
    if (!requireAdmin(socket)) return;
    const id = String((payload && payload.sessionId) || '');
    const session = getSession(id);
    if (!session) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    session.generation += 1;
    sessions.delete(id);
    // 删除分片 + 索引项（同步），不依赖防抖
    storeModule.deleteSession(id);
    // 告知访客房间会话已删除，并让残留连接退出房间，防止后续消息串场
    io.to('session:' + id).emit('session:deleted', { sessionId: id });
    try {
      io.in('session:' + id).socketsLeave('session:' + id);
    } catch (err) {
      // 房间已不存在时忽略
    }
    io.to('admins').emit('session:deleted', { sessionId: id });
    broadcastSessions();
    recordOp({ session: id, action: 'delete', detail: { id: id }, undoable: false });
    if (typeof ack === 'function') ack({ ok: true });
  });

  socket.on('admin:ops:list', (payload, ack) => {
    if (!requireAdmin(socket)) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    const p = payload || {};
    let limit = 50;
    if (Number.isFinite(Number(p.limit))) limit = Math.max(0, Math.floor(Number(p.limit)));
    let before = null;
    if (Number.isFinite(Number(p.before))) before = Math.floor(Number(p.before));
    const ops = opLog.list({ limit: limit, before: before });
    if (typeof ack === 'function') ack({ ok: true, ops });
  });

  socket.on('admin:op:undo', (payload, ack) => {
    if (!requireAdmin(socket)) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }
    const result = opLog.undo(payload && payload.opId);
    if (!result || !result.ok) {
      if (typeof ack === 'function') ack({ ok: false, error: (result && result.error) || '撤销失败' });
      return;
    }
    broadcastOpsChanged();
    broadcastSessions();
    if (result.op) opSnapshots.delete(result.op.id);
    if (typeof ack === 'function') ack({ ok: true, op: result.op });
  });

  socket.on('disconnect', () => {
    for (const id of socket.data.sessionIds) {
      const session = sessions.get(id);
      if (!session) continue;
      session.online = Math.max(0, session.online - 1);
      io.to('session:' + id).emit('session:online', { sessionId: id, online: session.online });
    }
    broadcastSessions();
  });
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error('端口 ' + PORT + ' 已被占用。可以换一个端口启动：set PORT=3001 && npm start');
  } else {
    console.error(err);
  }
  process.exit(1);
});

// 进程退出：先同步落盘（兜底），再关连接与服务
function shutdown(signal) {
  storeModule.closeStore();
  opLog.close();
  try {
    io.close();
  } catch (err) {
    console.error('[store] 关闭连接失败: ' + (err && err.message));
  }
  server.close(() => process.exit(0));
  const timer = setTimeout(() => process.exit(0), 1500);
  if (typeof timer.unref === 'function') timer.unref();
  console.log('[store] 收到 ' + signal + '，会话已保存，准备退出');
}

process.on('exit', () => {
  storeModule.flushSync();
  opLog.flushSync();
});
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

async function start() {
  // 先初始化存储，再监听端口（/health 尽早可用）；模型加载在后台进行
  initPersistence();

  server.listen(PORT, '0.0.0.0', async () => {
    const urls = lanUrls(PORT);
    console.log('');
    console.log('  Nova · 假 AI 整蛊服务');
    console.log('  ------------------------------');
    console.log('  聊天页 : http://localhost:' + PORT + '/');
    console.log('  Agent  : http://localhost:' + PORT + '/agent');
    console.log('  后台   : http://localhost:' + PORT + '/admin');
    if (urls.length === 0) {
      console.log('  局域网 : 未检测到局域网地址');
    } else {
      urls.forEach((url, index) => {
        console.log('  局域网' + (index === 0 ? '' : index + 1) + ' : ' + url);
      });
    }
    console.log('  后台密码: 见 data/config.js 的 admin.password（启动日志不回显）');
    console.log('');
    console.log('  提示：第一次打开 Windows 可能弹防火墙，请允许 Node.js 访问专用网络。');
    console.log('');

    const embedCfg = (engine.getConfig().embedding) || {};
    const modelLabel = process.env.NOVA_EMBED_MODEL_DIR || embedCfg.modelDir || 'models/bge-base-zh-v1.5';
    console.log('  正在加载本地向量模型 ' + modelLabel + ' ...');
    const semanticReady = await engine.initMatcher();
    const matcher = engine.getMatcherInfo();
    if (semanticReady) {
      console.log(
        '  语义层: 已就绪（' + matcher.triggers + ' 条触发词向量已缓存）'
      );
    } else if ((engine.getConfig().matching || {}).semantic && engine.getConfig().matching.semantic.enabled === false) {
      console.log('  语义匹配: 已关闭（config.matching.semantic.enabled）');
    } else {
      console.log('  语义匹配: 已降级（' + ((matcher.embedder && matcher.embedder.error) || matcher.status) + '）');
      console.log('           当前只用关键词 + 二元组匹配，其他功能不受影响。');
    }
    console.log('');
  });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
