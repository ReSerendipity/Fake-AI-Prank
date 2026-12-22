'use strict';

/**
 * 会话持久化 v2：每会话一个分片文件 + 轻量索引 + 懒加载 + LRU 卸载 + 旧数据迁移。
 *
 * 布局：
 *   data/sessions/<id>.json      单会话分片（原子写：tmp + rename）
 *   data/sessions/index.json     轻量索引（id -> mode/updatedAt/count/...），供后台列表
 *   data/sessions/<id>.corrupt-<ISO>.json   损坏分片隔离备份
 *   data/sessions.migrated-<ISO>.json       P1 旧全量文件迁移后改名保留
 *
 * 该模块不依赖 index.js，也不感知 socket 事件；index.js 只把它当“按 id 读写 + 摘要列表”用。
 */

const fs = require('fs');
const path = require('path');
const pacing = require('./pacing');

const VERSION = 1;
const MAX_SESSIONS = 500;
const MAX_MESSAGES = 300;
const DEBOUNCE_MS = 200;
const DEFAULT_CACHE_MAX = 100;
const DEFAULT_DIR = path.join(__dirname, '..', 'data', 'sessions');
const DEFAULT_LEGACY_FILE = path.join(__dirname, '..', 'data', 'sessions.json');
const INDEX_FILE = 'index.json';
const MODES = ['chat', 'agent', 'human'];

/** 进程级存储状态（单进程单实例，与 P1 一致）。 */
const state = {
  dir: null,
  legacyFile: null,
  index: { version: VERSION, savedAt: 0, entries: {} },
  indexDirty: false,
  dirty: new Map(),
  timer: null,
  debounceMs: DEBOUNCE_MS,
  stopped: false,
  corrupt: 0,
  lastResult: null,
};

function finiteNumber(value, fallback) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function safeSessionId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(id);
}

function stamp() {
  // Windows 文件名不允许冒号，ISO 时间戳里的 : 和 . 统一换成 -
  return new Date().toISOString().replace(/[:.]/g, '-');
}

function indexPath() {
  return path.join(state.dir, INDEX_FILE);
}

function shardPath(id) {
  return path.join(state.dir, id + '.json');
}

/**
 * 单条消息落盘/读盘时的字段裁剪，口径与 P1 / index.js 的 session:restore 一致。
 * streaming 一律 false；aborted 保留。
 */
function sanitizeMessage(raw) {
  if (!raw || (raw.role !== 'user' && raw.role !== 'assistant')) return null;

  const text = String(raw.text || '').slice(0, 4000);
  const reasoning = String(raw.reasoning || '').slice(0, 4000);

  const toolCalls = Array.isArray(raw.toolCalls)
    ? raw.toolCalls.slice(0, 20).map((tool) => ({
        id: String((tool && tool.id) || ''),
        tool: String((tool && tool.tool) || ''),
        arg: String((tool && tool.arg) || '').slice(0, 500),
        output: String((tool && tool.output) || '').slice(0, 2000),
        status: 'done',
      }))
    : [];

  const files = Array.isArray(raw.files)
    ? raw.files.slice(0, 10).map((file) => ({
        path: String((file && file.path) || '').slice(0, 300),
        language: String((file && file.language) || '').slice(0, 40),
        code: String((file && file.code) || '').slice(0, 50000),
      }))
    : [];

  if (!text && !reasoning && toolCalls.length === 0 && files.length === 0) return null;

  const message = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : null,
    role: raw.role,
    text,
    reasoning,
    toolCalls,
    files,
    streaming: false,
    createdAt: finiteNumber(raw.createdAt, Date.now()),
  };
  if (raw.aborted) message.aborted = true;
  return message;
}

/** 按单会话上限（丢最旧）裁剪并逐条 sanitize。 */
function sanitizeMessages(messages, maxMessages) {
  const limit = maxMessages || MAX_MESSAGES;
  const list = Array.isArray(messages) ? messages : [];
  const kept = list.slice(-limit);
  const out = [];

  for (const raw of kept) {
    const message = sanitizeMessage(raw);
    if (message) out.push(message);
  }

  return out;
}

/**
 * settings 校验：两个速率 + 打字拟真 pacing。
 * pacing 缺省值优先取 defaults.pacing（会话默认值，来源是 config.streaming.pacing），
 * 老版本数据没有该字段时按默认补齐，不会丢。
 */
function sanitizeSettings(settings, defaults) {
  const base = defaults && typeof defaults === 'object' ? defaults : {};
  const raw = settings && typeof settings === 'object' ? settings : {};
  return {
    tokensPerSecond: clamp(finiteNumber(raw.tokensPerSecond, finiteNumber(base.tokensPerSecond, 28)), 5, 200),
    reasoningTokensPerSecond: clamp(
      finiteNumber(raw.reasoningTokensPerSecond, finiteNumber(base.reasoningTokensPerSecond, 70)),
      5,
      300
    ),
    pacing: pacing.normalizeSettings(raw.pacing, base.pacing),
  };
}

function sanitizeSession(session, defaults) {
  const raw = session && typeof session === 'object' ? session : {};
  return {
    id: raw.id,
    mode: MODES.includes(raw.mode) ? raw.mode : 'chat',
    createdAt: finiteNumber(raw.createdAt, 0),
    updatedAt: finiteNumber(raw.updatedAt, 0),
    // 落盘即历史快照：不存在正在生成的会话
    status: 'idle',
    generation: 0,
    lastScenarioId: typeof raw.lastScenarioId === 'string' ? raw.lastScenarioId : null,
    settings: sanitizeSettings(raw.settings, defaults || {
      tokensPerSecond: 28,
      reasoningTokensPerSecond: 70,
      pacing: pacing.DEFAULT_SETTINGS,
    }),
    messages: sanitizeMessages(raw.messages),
  };
}

/** 索引条目：只放列表需要的轻量字段，绝不含 messages。 */
function indexEntry(session) {
  const messages = Array.isArray(session && session.messages) ? session.messages : [];
  const last = messages[messages.length - 1];
  return {
    mode: MODES.includes(session && session.mode) ? session.mode : 'chat',
    updatedAt: finiteNumber(session && session.updatedAt, Date.now()),
    count: messages.length,
    createdAt: finiteNumber(session && session.createdAt, 0),
    preview: last ? String(last.text || last.reasoning || '').slice(0, 60) : '',
    lastRole: last ? last.role : null,
    status: 'idle',
  };
}

function normalizeEntry(raw) {
  const entry = raw && typeof raw === 'object' ? raw : {};
  return {
    mode: MODES.includes(entry.mode) ? entry.mode : 'chat',
    updatedAt: finiteNumber(entry.updatedAt, 0),
    count: Math.max(0, Math.floor(finiteNumber(entry.count, 0))),
    createdAt: finiteNumber(entry.createdAt, 0),
    preview: typeof entry.preview === 'string' ? entry.preview.slice(0, 60) : '',
    lastRole: entry.lastRole === 'user' || entry.lastRole === 'assistant' ? entry.lastRole : null,
    status: 'idle',
  };
}

/** 原子写：同目录临时文件 + rename 覆盖。失败只打一行日志，绝不抛出。 */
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
    console.error('[store] 写盘失败（' + path.basename(file) + '）: ' + (err && err.message));
    return { ok: false, error: err && err.message };
  }
}

/**
 * 旧数据源：显式参数 > SESSIONS_FILE > （未指定 SESSIONS_DIR 时才看默认 data/sessions.json）。
 * 只要 SESSIONS_DIR 被显式覆盖（测试/多实例），就不去碰真实的 data/sessions.json。
 */
function resolveLegacyFile(explicit) {
  if (explicit) return path.resolve(explicit);
  if (process.env.SESSIONS_FILE) return path.resolve(process.env.SESSIONS_FILE);
  if (process.env.SESSIONS_DIR) return null;
  return DEFAULT_LEGACY_FILE;
}

function emptyIndex() {
  return { version: VERSION, savedAt: 0, entries: {} };
}

function quarantineIndex(reason) {
  const file = indexPath();
  const backup = path.join(state.dir, 'index.corrupt-' + stamp() + '.json');
  try {
    fs.renameSync(file, backup);
    console.error('[store] 索引损坏（' + reason + '），已备份为 ' + path.basename(backup) + '，将按分片扫描重建');
  } catch (err) {
    console.error('[store] 索引损坏（' + reason + '），备份失败: ' + (err && err.message) + '，将按分片扫描重建');
  }
  return emptyIndex();
}

function readIndex() {
  const file = indexPath();
  let text = null;

  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (!err || err.code !== 'ENOENT') {
      console.error('[store] 索引读取失败，将按分片扫描重建: ' + (err && err.message));
    }
    return emptyIndex();
  }

  if (!String(text).trim()) return emptyIndex();

  let data = null;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return quarantineIndex('JSON 解析失败: ' + (err && err.message));
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return quarantineIndex('顶层不是对象');
  }
  if (!data.entries || typeof data.entries !== 'object' || Array.isArray(data.entries)) {
    return quarantineIndex('entries 不是对象');
  }

  const entries = {};
  for (const id of Object.keys(data.entries)) {
    if (!safeSessionId(id)) continue;
    entries[id] = normalizeEntry(data.entries[id]);
  }

  return { version: VERSION, savedAt: finiteNumber(data.savedAt, 0), entries };
}

function writeIndex(force) {
  if (!state.indexDirty && !force) return { ok: true, skipped: true };
  state.index.savedAt = Date.now();
  const res = atomicWrite(indexPath(), JSON.stringify(state.index));
  if (res.ok) state.indexDirty = false;
  return res;
}

function quarantineShard(id, reason) {
  const file = shardPath(id);
  const backup = path.join(state.dir, id + '.corrupt-' + stamp() + '.json');
  state.corrupt += 1;
  try {
    fs.renameSync(file, backup);
    console.error(
      '[store] 会话分片损坏（' + reason + '），已备份为 ' + path.basename(backup) + '，该会话按空数据跳过'
    );
  } catch (err) {
    console.error(
      '[store] 会话分片损坏（' + reason + '），备份失败: ' + (err && err.message) + '，该会话按空数据跳过'
    );
  }
  if (state.index.entries[id]) {
    delete state.index.entries[id];
    state.indexDirty = true;
    writeIndex(true);
  }
  return { ok: false, corrupt: true, backup, path: file };
}

function pickSession(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.session && typeof data.session === 'object' && !Array.isArray(data.session)) {
    return data.session;
  }
  // 兼容直接写裸 session 的文件
  if (data.id && Array.isArray(data.messages)) return data;
  return null;
}

/** 读单个分片。损坏 → 隔离备份 + 计数，返回 ok:false。 */
function readShard(id) {
  const file = shardPath(id);
  let text = null;

  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err && err.code === 'ENOENT') return { ok: false, missing: true, path: file };
    console.error('[store] 分片读取失败（' + id + '）: ' + (err && err.message));
    return { ok: false, path: file };
  }

  if (!String(text).trim()) return quarantineShard(id, '空文件');

  let data = null;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return quarantineShard(id, 'JSON 解析失败: ' + (err && err.message));
  }

  const raw = pickSession(data);
  if (!raw) return quarantineShard(id, 'session 结构不合法');
  if (raw.id && raw.id !== id) return quarantineShard(id, 'id 与文件名不一致');
  if (!Array.isArray(raw.messages)) return quarantineShard(id, 'messages 不是数组');

  const clean = sanitizeSession(raw);
  clean.id = id;
  return { ok: true, session: clean, path: file };
}

/** 写单个分片（不含索引落盘）。成功时同步更新内存索引条目。 */
function writeShard(id, session) {
  const clean = sanitizeSession(session);
  clean.id = id;
  const payload = { version: VERSION, savedAt: Date.now(), session: clean };
  const text = JSON.stringify(payload);
  const res = atomicWrite(shardPath(id), text);
  if (!res.ok) return { ok: false, error: res.error };

  state.index.entries[id] = indexEntry(clean);
  state.indexDirty = true;
  state.dirty.delete(id);
  return { ok: true, path: shardPath(id), count: clean.messages.length, bytes: Buffer.byteLength(text, 'utf8') };
}

function clearTimer() {
  if (!state.timer) return;
  clearTimeout(state.timer);
  state.timer = null;
}

/**
 * 初始化：设定目录、读取索引（损坏则留空，等 reconcile 扫描重建）。
 * 不会载入任何会话消息。
 */
function initStore(options) {
  const opts = options || {};
  state.dir = path.resolve(opts.dir || process.env.SESSIONS_DIR || DEFAULT_DIR);
  state.legacyFile = resolveLegacyFile(opts.legacyFile);
  state.debounceMs = Number.isFinite(opts.debounceMs) ? opts.debounceMs : DEBOUNCE_MS;
  state.stopped = false;
  state.corrupt = 0;
  state.dirty.clear();
  state.lastResult = null;
  clearTimer();

  try {
    fs.mkdirSync(state.dir, { recursive: true });
  } catch (err) {
    console.error('[store] 创建目录失败（' + state.dir + '）: ' + (err && err.message));
  }

  state.index = readIndex();
  state.indexDirty = false;

  return {
    dir: state.dir,
    legacyFile: state.legacyFile,
    entries: Object.keys(state.index.entries).length,
  };
}

function closeStore() {
  flushSync();
  state.stopped = true;
  state.dirty.clear();
}

/** 摘要列表：只读索引，不载入任何消息。 */
function listSummaries() {
  return Object.keys(state.index.entries)
    .map((id) => {
      const entry = state.index.entries[id];
      return {
        id,
        mode: entry.mode,
        status: entry.status || 'idle',
        createdAt: entry.createdAt || 0,
        updatedAt: entry.updatedAt || 0,
        count: entry.count || 0,
        preview: entry.preview || '',
        lastRole: entry.lastRole || null,
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** 懒加载单个会话；损坏 → 隔离备份 + 返回 null。 */
function loadSession(id) {
  if (!safeSessionId(id)) return null;
  const result = readShard(id);
  if (!result.ok) return null;
  return result.session;
}

function saveSession(id, session) {
  let sid = id;
  let target = session;

  if (target == null && id && typeof id === 'object') {
    target = id;
    sid = target.id;
  }

  sid = String(sid || '');
  if (!safeSessionId(sid) || !target || typeof target !== 'object') {
    return { ok: false, error: 'invalid session' };
  }

  const res = writeShard(sid, target);
  if (res.ok) writeIndex(true);
  return res;
}

function deleteSession(id) {
  const sid = String(id || '');
  if (!safeSessionId(sid)) return { ok: false, error: 'invalid id' };

  state.dirty.delete(sid);
  delete state.index.entries[sid];
  state.indexDirty = true;

  let removed = false;
  try {
    fs.unlinkSync(shardPath(sid));
    removed = true;
  } catch (err) {
    if (!err || err.code !== 'ENOENT') {
      console.error('[store] 删除分片失败（' + sid + '）: ' + (err && err.message));
    }
  }

  writeIndex(true);
  return { ok: true, removed };
}

/** 置脏 + 更新索引条目，200ms 防抖后只写这些会话的分片。 */
function scheduleSave(session) {
  if (!session || !safeSessionId(session.id)) return false;
  state.dirty.set(session.id, session);
  state.index.entries[session.id] = indexEntry(session);
  state.indexDirty = true;

  if (state.stopped || state.timer) return true;
  state.timer = setTimeout(() => {
    state.timer = null;
    flush();
  }, state.debounceMs);
  if (typeof state.timer.unref === 'function') state.timer.unref();
  return true;
}

/**
 * 容量上限：索引条目 > MAX_SESSIONS 时按 updatedAt 从旧到新淘汰，删分片 + 删索引项。
 * 可在启动与每次 flush 后调用（dirty 已清空，不会淘汰未落盘的数据）。
 */
function pruneIfNeeded() {
  const ids = Object.keys(state.index.entries);
  if (ids.length <= MAX_SESSIONS) return { pruned: 0, ids: [] };

  ids.sort((a, b) => state.index.entries[b].updatedAt - state.index.entries[a].updatedAt);
  const drop = ids.slice(MAX_SESSIONS);
  const pruned = [];

  for (const id of drop) {
    state.dirty.delete(id);
    delete state.index.entries[id];
    state.indexDirty = true;
    try {
      fs.unlinkSync(shardPath(id));
    } catch (err) {
      if (!err || err.code !== 'ENOENT') {
        console.error('[store] 淘汰分片失败（' + id + '）: ' + (err && err.message));
      }
    }
    pruned.push(id);
  }

  if (pruned.length > 0) {
    writeIndex(true);
    console.log('[store] pruned ' + pruned.length + ' sessions (limit ' + MAX_SESSIONS + ')');
  }
  return { pruned: pruned.length, ids: pruned };
}

/** 把当前所有脏会话写盘，再落索引。 */
function flush() {
  clearTimer();
  const ids = Array.from(state.dirty.keys());
  let written = 0;
  let failed = 0;
  let bytes = 0;

  for (const id of ids) {
    const session = state.dirty.get(id);
    if (!session) continue;
    const res = writeShard(id, session);
    if (res.ok) {
      written += 1;
      bytes += res.bytes || 0;
    } else {
      failed += 1;
    }
  }

  state.dirty.clear();
  const pruned = pruneIfNeeded();
  if (state.indexDirty) writeIndex(true);

  state.lastResult = { ok: failed === 0, written, failed, bytes, pruned: pruned.pruned, prunedIds: pruned.ids };
  return state.lastResult;
}

function flushSync() {
  return flush();
}

/**
 * 启动对账：扫描目录分片 vs 索引，并顺带校验每个分片是否可解析。
 * - 索引缺失/陈旧：以分片为准重建条目（只为拿 mode/count/preview，不保留消息）
 * - 索引多余（文件已不在）：删掉
 * - 损坏分片：隔离备份并计数，不阻塞启动
 *
 * 代价：启动时会把全部分片读一遍（O(数据量)），但解析完立即丢弃消息，
 * 内存里只留索引摘要。
 */
function reconcileIndex() {
  let names = [];
  try {
    names = fs.readdirSync(state.dir);
  } catch (err) {
    console.error('[store] 扫描分片目录失败: ' + (err && err.message));
    return { added: 0, updated: 0, removed: 0, corrupt: 0, total: 0 };
  }

  const seen = new Set();
  let added = 0;
  let updated = 0;
  let corrupt = 0;

  for (const name of names) {
    if (!name.endsWith('.json') || name === INDEX_FILE) continue;
    if (name.indexOf('.corrupt-') !== -1 || name.indexOf('.migrated-') !== -1 || name.indexOf('.tmp-') !== -1) {
      continue;
    }
    const id = name.slice(0, -'.json'.length);
    if (!safeSessionId(id)) continue;

    seen.add(id);
    const loaded = readShard(id);
    if (!loaded.ok) {
      if (loaded.corrupt) corrupt += 1;
      continue;
    }

    const next = indexEntry(loaded.session);
    const prev = state.index.entries[id];
    if (!prev) {
      state.index.entries[id] = next;
      added += 1;
    } else if (
      prev.mode !== next.mode ||
      prev.updatedAt !== next.updatedAt ||
      prev.count !== next.count ||
      prev.preview !== next.preview ||
      prev.lastRole !== next.lastRole
    ) {
      state.index.entries[id] = next;
      updated += 1;
    }
  }

  let removed = 0;
  for (const id of Object.keys(state.index.entries)) {
    if (!seen.has(id)) {
      delete state.index.entries[id];
      removed += 1;
    }
  }

  if (added > 0 || updated > 0 || removed > 0) {
    state.indexDirty = true;
    writeIndex(true);
  }

  return { added, updated, removed, corrupt, total: seen.size };
}

/**
 * 旧数据迁移：读 P1 的全量 sessions.json，逐条写入分片，然后把旧文件改名为
 * sessions.migrated-<ISO>.json 保留（绝不删除用户数据）。
 * 旧文件损坏时不动它，只报错返回。
 */
function migrateLegacy() {
  const file = state.legacyFile;
  if (!file || !fs.existsSync(file)) return { migrated: 0, skipped: 0, missing: true };

  let text = null;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    console.error('[store] 旧数据读取失败（' + file + '）: ' + (err && err.message));
    return { migrated: 0, skipped: 0, error: err && err.message };
  }

  if (!String(text).trim()) return { migrated: 0, skipped: 0, empty: true };

  let data = null;
  try {
    data = JSON.parse(text);
  } catch (err) {
    console.error('[store] 旧数据 JSON 解析失败，保留原文件不迁移: ' + (err && err.message));
    return { migrated: 0, skipped: 0, error: 'invalid json' };
  }

  if (!data || typeof data !== 'object' || !Array.isArray(data.sessions)) {
    console.error('[store] 旧数据缺少 sessions 数组，保留原文件不迁移');
    return { migrated: 0, skipped: 0, error: 'invalid structure' };
  }

  let migrated = 0;
  let skipped = 0;
  let shardExists = 0;

  for (const raw of data.sessions) {
    if (!raw || typeof raw !== 'object' || !safeSessionId(raw.id) || !MODES.includes(raw.mode) || !Array.isArray(raw.messages)) {
      skipped += 1;
      continue;
    }
    if (fs.existsSync(shardPath(raw.id))) {
      // 目标分片已存在：以分片为准，不覆盖
      shardExists += 1;
      continue;
    }
    const clean = sanitizeSession(raw);
    clean.id = raw.id;
    const res = writeShard(clean.id, clean);
    if (res.ok) migrated += 1;
    else skipped += 1;
  }

  if (state.indexDirty) writeIndex(true);

  const target = path.join(path.dirname(file), 'sessions.migrated-' + stamp() + '.json');
  let backup = null;
  try {
    fs.renameSync(file, target);
    backup = target;
    console.log(
      '[store] migrated ' + migrated + ' sessions from ' + path.basename(file) +
      ' -> ' + path.basename(target) + (skipped ? ' (skipped ' + skipped + ')' : '')
    );
  } catch (err) {
    console.error('[store] 旧文件改名失败（迁移已完成，原文件仍在）: ' + (err && err.message));
  }

  return { migrated, skipped, shardExists, backup };
}

function getState() {
  return {
    dir: state.dir,
    legacyFile: state.legacyFile,
    entries: Object.keys(state.index.entries).length,
    dirty: state.dirty.size,
  };
}

function corruptCount() {
  return state.corrupt;
}

module.exports = {
  VERSION,
  MAX_SESSIONS,
  MAX_MESSAGES,
  DEBOUNCE_MS,
  DEFAULT_CACHE_MAX,
  DEFAULT_DIR,
  DEFAULT_LEGACY_FILE,
  INDEX_FILE,
  MODES,
  safeSessionId,
  sanitizeMessage,
  sanitizeMessages,
  sanitizeSettings,
  sanitizeSession,
  indexEntry,
  initStore,
  closeStore,
  listSummaries,
  loadSession,
  saveSession,
  deleteSession,
  scheduleSave,
  flush,
  flushSync,
  pruneIfNeeded,
  reconcileIndex,
  migrateLegacy,
  getState,
  corruptCount,
};
