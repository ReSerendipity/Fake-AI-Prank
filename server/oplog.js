'use strict';

/**
 * 后台操作日志（NOVA-P5）：
 * 独立文件 data/operations.json（结构 { version:1, savedAt, ops:[...] }），
 * 原子写（tmp + rename）+ 200ms 防抖，exit/SIGTERM 同步 flush。
 * 上限 500 条，超出丢最旧（写一行 `[oplog] pruned N`）。
 *
 * entry 字段：{ id, ts, session, action, detail, undoable, undone }。
 * detail 只含元数据（键路径 / 场景 id / 计数等），禁止写入密码、消息正文全文；
 * 字符串型 detail 截断到 40 字。
 *
 * undo：undoable 的操作注册 undo handler（index.js 侧实现会话状态恢复），
 * undo 成功后原条 undone=true + 追加一条 action:'undo'（undoable:false）。
 * 快照（set_mode/settings/inject/reply 的恢复数据）只存在内存 map，不落盘；
 * 进程重启后 undo 一律不可用（返回 '已过期' 类错误）。
 */

const fs = require('fs');
const path = require('path');

const VERSION = 1;
const MAX_OPS = 500;
const DEBOUNCE_MS = 200;
const DEFAULT_FILE = path.join(__dirname, '..', 'data', 'operations.json');
const MAX_DETAIL_CHARS = 40;
const ACTIONS = ['login', 'set_mode', 'settings', 'inject', 'reply', 'reset', 'delete', 'reload', 'undo'];

/** 进程级存储状态（单进程单实例，与 store.js 风格一致）。 */
const state = {
  file: null,
  ops: [],
  byId: new Map(),
  nextId: 1,
  dirty: false,
  timer: null,
  stopped: false,
  undoHandlers: new Map(),
  exitHooked: false,
  prunedLogged: false,
  prunedTotal: 0,
};

function defaultFile() {
  if (process.env.NOVA_OPLOG_FILE) return path.resolve(process.env.NOVA_OPLOG_FILE);
  return DEFAULT_FILE;
}

function stamp() {
  // Windows 文件名不允许冒号，ISO 时间戳里的 : 和 . 统一换成 -
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function isAction(value) {
  return typeof value === 'string' && ACTIONS.indexOf(value) !== -1;
}

/** detail 递归裁剪：字符串截断到 40 字，结构不展开。 */
function sanitizeDetail(value) {
  if (typeof value === 'string') return value.slice(0, MAX_DETAIL_CHARS);
  if (Array.isArray(value)) return value.map(sanitizeDetail);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) out[key] = sanitizeDetail(value[key]);
    return out;
  }
  return value;
}

function cloneDetail(detail) {
  return JSON.parse(JSON.stringify(detail == null ? {} : detail));
}

function cloneOp(op) {
  return {
    id: op.id,
    ts: op.ts,
    session: op.session,
    action: op.action,
    detail: cloneDetail(op.detail),
    undoable: op.undoable === true,
    undone: op.undone === true,
  };
}

function atomicWrite(file, text) {
  const tmp = file + '.tmp-' + process.pid + '-' + Math.random().toString(36).slice(2, 8);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, file);
    return { ok: true };
  } catch (err) {
    try {
      fs.unlinkSync(tmp);
    } catch (_) {
      // 临时文件可能根本没写出来
    }
    console.error('[oplog] 写盘失败（' + path.basename(file) + '）: ' + (err && err.message));
    return { ok: false, error: err && err.message };
  }
}

function quarantine(reason) {
  const file = state.file;
  const base = path.basename(file).replace(/\.json$/, '');
  const backup = path.join(path.dirname(file), base + '.corrupt-' + stamp() + '.json');
  try {
    fs.renameSync(file, backup);
    console.error('[oplog] 操作日志损坏（' + reason + '），已备份为 ' + path.basename(backup) + '，降级为空');
  } catch (err) {
    console.error('[oplog] 日志损坏备份失败: ' + (err && err.message));
  }
}

function normalizeOp(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  if (!isAction(raw.action)) return null;
  return {
    id,
    ts: Number.isFinite(Number(raw.ts)) ? Number(raw.ts) : Date.now(),
    session: typeof raw.session === 'string' && raw.session ? raw.session : '-',
    action: raw.action,
    detail: sanitizeDetail(raw.detail),
    undoable: raw.undoable === true,
    undone: raw.undone === true,
  };
}

/** 读文件并校验；损坏 → 备份 + 空列表（不阻塞启动）。 */
function loadFromFile() {
  let text = null;
  try {
    text = fs.readFileSync(state.file, 'utf8');
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      console.error('[oplog] 操作日志读取失败: ' + (err && err.message));
    }
    return { ops: [], nextId: 1 };
  }

  if (!String(text).trim()) return { ops: [], nextId: 1 };

  let data = null;
  try {
    data = JSON.parse(text);
  } catch (err) {
    quarantine('JSON 解析失败: ' + (err && err.message));
    return { ops: [], nextId: 1 };
  }

  if (!data || typeof data !== 'object' || !Array.isArray(data.ops)) {
    quarantine('ops 不是数组');
    return { ops: [], nextId: 1 };
  }

  const ops = [];
  let maxId = 0;
  for (const raw of data.ops) {
    const op = normalizeOp(raw);
    if (!op) continue;
    ops.push(op);
    if (op.id > maxId) maxId = op.id;
  }
  return { ops: ops, nextId: maxId + 1 };
}

function initOpLog(options) {
  const opts = options || {};
  state.file = opts.file ? path.resolve(opts.file) : defaultFile();
  try {
    fs.mkdirSync(path.dirname(state.file), { recursive: true });
  } catch (err) {
    console.error('[oplog] 创建目录失败: ' + (err && err.message));
  }

  const loaded = loadFromFile();
  state.ops = loaded.ops;
  for (const op of state.ops) state.byId.set(op.id, op);
  state.nextId = loaded.nextId;
  state.dirty = false;
  state.stopped = false;

  // exit 时同步 flush（与 store.js 一致）
  if (!state.exitHooked) {
    state.exitHooked = true;
    process.on('exit', () => {
      try {
        flushSync();
      } catch (err) {
        // 退出路径不能抛
      }
    });
  }

  return { file: state.file, ops: state.ops.length };
}

function pruneOps() {
  if (state.ops.length > MAX_OPS) {
    const excess = state.ops.length - MAX_OPS;
    const dropped = state.ops.splice(0, excess);
    for (const op of dropped) state.byId.delete(op.id);
    state.prunedTotal += excess;
  }
}

/** 上限裁剪发生过时，写一行 `[oplog] pruned N`（N 为累计丢弃条数），只出现一次。 */
function maybeLogPruned() {
  if (state.prunedTotal > 0 && !state.prunedLogged) {
    state.prunedLogged = true;
    console.log('[oplog] pruned ' + state.prunedTotal);
  }
}

function scheduleWrite() {
  if (state.stopped) return;
  state.dirty = true;
  if (state.timer) return;
  state.timer = setTimeout(() => {
    state.timer = null;
    flush();
  }, DEBOUNCE_MS);
  if (typeof state.timer.unref === 'function') state.timer.unref();
}

function writeFile() {
  maybeLogPruned();
  const payload = {
    version: VERSION,
    savedAt: Date.now(),
    ops: state.ops.map(cloneOp),
  };
  const text = JSON.stringify(payload);
  const res = atomicWrite(state.file, text);
  if (res.ok) state.dirty = false;
  return res;
}

function append(entry) {
  if (state.stopped || !state.file) return null;
  if (!entry || typeof entry !== 'object') return null;
  if (!isAction(entry.action)) return null;
  const id = state.nextId++;
  const op = {
    id,
    ts: Date.now(),
    session: typeof entry.session === 'string' && entry.session ? entry.session : '-',
    action: entry.action,
    detail: sanitizeDetail(entry.detail),
    undoable: entry.undoable === true,
    undone: false,
  };
  state.ops.push(op);
  state.byId.set(id, op);
  pruneOps();
  scheduleWrite();
  return op;
}

function list(opts) {
  let items = state.ops.slice();
  if (opts && Number.isFinite(opts.before)) {
    items = items.filter((op) => op.id < opts.before);
  }
  // 按 id 倒序
  items.sort((a, b) => b.id - a.id);
  if (opts && Number.isFinite(opts.limit)) {
    items = items.slice(0, Math.max(0, Math.floor(opts.limit)));
  }
  return items.map(cloneOp);
}

function registerUndo(id, handler) {
  state.undoHandlers.set(id, handler);
}

function undo(opId) {
  const id = Number(opId);
  if (!Number.isFinite(id)) return { ok: false, error: 'opId 无效' };
  const op = state.byId.get(id);
  if (!op) return { ok: false, error: '操作不存在' };
  if (!op.undoable) return { ok: false, error: '该操作不可撤销' };
  if (op.undone) return { ok: false, error: '该操作已被撤销' };
  const handler = state.undoHandlers.get(id);
  if (!handler) return { ok: false, error: '已过期' };
  let result;
  try {
    result = handler(op) || { ok: true };
  } catch (err) {
    return { ok: false, error: '撤销执行失败: ' + (err && err.message) };
  }
  if (!result || !result.ok) return result;
  op.undone = true;
  // 快照与 handler 都是一次性的，撤销后立即释放，避免内存滞留
  state.undoHandlers.delete(id);
  // 追加一条 undo 记录（undoable:false），保持被撤销条目在列表中
  append({ session: op.session, action: 'undo', detail: {}, undoable: false });
  return { ok: true, op };
}

function flush() {
  if (!state.dirty) return { ok: true, skipped: true };
  return writeFile();
}

function flushSync() {
  return writeFile();
}

function close() {
  if (state.timer) {
    clearTimeout(state.timer);
    state.timer = null;
  }
  flushSync();
  state.stopped = true;
}

module.exports = {
  VERSION,
  MAX_OPS,
  DEBOUNCE_MS,
  DEFAULT_FILE,
  ACTIONS,
  initOpLog,
  append,
  list,
  undo,
  registerUndo,
  flush,
  flushSync,
  close,
};
