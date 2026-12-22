'use strict';

/**
 * 语义索引 v3：触发词向量预计算 + 可持久化后端（exact / IVF-PQ）。
 *
 * 相比 v2（单文件全量重建）的改动：
 * - 底库改为「按模式分片」存储：.cache/semantic-index.v3/shard-<gen>-NNNNNN.{bin,keys}，
 *   新增数据只需追加新分片并原子更新 manifest.json，旧分片不重写（配合增量构建）；
 * - manifest 记录：格式版本、模型 tag、维度、量化方式、条数、模式分布、分片清单、
 *   条目集合 hash（entrySetHash，与行序无关，用于快速判定是否需要嵌入）、分片代数 gen；
 * - 检索后端抽象见 server/ann-backend.js：默认 ann（IVF-PQ，底库 int8），
 *   可用 NOVA_SEMANTIC_BACKEND=exact 回滚到与历史完全一致的全量精确比较；
 * - 仍然保留 v2 单文件缓存的读取能力（一个版本周期），便于回滚。
 *
 * int8 对称量化步长 1/127；读取时必须 `if (q > 127) q -= 256` 还原补码，
 * 这是已修复的 bug，任何新格式都不能丢掉该语义。
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const embedder = require('./embedder');
const annBackend = require('./ann-backend');

const CACHE_DIR = path.join(__dirname, '..', '.cache');
const V2_FILE = path.join(CACHE_DIR, 'semantic-index.v2');
const V3_DIR = path.join(CACHE_DIR, 'semantic-index.v3');
const V3_MANIFEST = path.join(V3_DIR, 'manifest.json');
const CACHE_VERSION = 3;

const SHARD_SIZE = (() => {
  const raw = Number(process.env.NOVA_V3_SHARD_SIZE);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 100000;
})();

let indexes = null; // Map<mode, { dim, count, backend, ids, kind }>
let status = 'idle';
let lastError = null;
let signature = '';
let manifestCache = null;
let buildPromise = null;

function round(value) {
  return Math.round(value * 10000) / 10000;
}

function modelTag() {
  const info = embedder.info();
  const name = (info && info.model) || 'unknown-model';
  const dim = (info && info.dim) || 0;
  return name + '-int8-d' + dim;
}

function config() {
  try {
    return require(path.join(__dirname, '..', 'data', 'config.js')) || {};
  } catch (err) {
    return {};
  }
}

/* ---------------- 条目收集与哈希 ---------------- */

function collectEntries(scenariosByMode) {
  const entries = [];
  const seen = new Set();

  for (const mode of Object.keys(scenariosByMode)) {
    for (const scenario of scenariosByMode[mode] || []) {
      // triggers 同时参与关键词匹配和语义匹配；
      // examples 只进语义索引，用来补充“同一种需求的不同说法”。
      const texts = [].concat(scenario.triggers || [], scenario.examples || []);

      for (const raw of texts) {
        const text = String(raw || '').trim();
        if (!text) continue;
        const key = mode + '\u0000' + scenario.id + '\u0000' + text;
        if (seen.has(key)) continue;
        seen.add(key);
        entries.push({ m: mode, id: scenario.id, t: text });
      }
    }
  }

  return entries;
}

function keyOf(entry) {
  return entry.m + '\u0000' + entry.id + '\u0000' + entry.t;
}

/** 与行序无关的条目集合 hash：判断“数据有没有变”用它，任意位置增删都能识别。 */
function entrySetHash(entries, tag) {
  const hash = crypto.createHash('sha1');
  hash.update(tag || modelTag());
  const byMode = new Map();
  for (const entry of entries) {
    if (!byMode.has(entry.m)) byMode.set(entry.m, []);
    byMode.get(entry.m).push(entry.id + '\u0000' + entry.t);
  }
  for (const mode of [...byMode.keys()].sort()) {
    hash.update('\u0001' + mode + '\u0002');
    const list = byMode.get(mode).sort();
    for (const item of list) hash.update(item + '\u0003');
  }
  return hash.digest('hex').slice(0, 20);
}

/** 旧的顺序敏感 hash（v2 兼容与诊断用）。 */
function hashEntries(entries, tag) {
  const hash = crypto.createHash('sha1');
  hash.update(tag || modelTag());
  for (const entry of entries) {
    hash.update('\u0001');
    hash.update(entry.m);
    hash.update('\u0002');
    hash.update(entry.id);
    hash.update('\u0003');
    hash.update(entry.t);
  }
  return hash.digest('hex').slice(0, 20);
}

/* ---------------- 量化 ---------------- */

function quantizeVectors(vectors) {
  const out = Buffer.allocUnsafe(vectors.length);
  for (let i = 0; i < vectors.length; i += 1) {
    let value = Math.round(vectors[i] * 127);
    if (value > 127) value = 127;
    else if (value < -127) value = -127;
    out[i] = value; // Buffer 赋值自动按补码取模
  }
  return out;
}

function dequantizeToFloat(buffer) {
  const out = new Float32Array(buffer.length);
  for (let i = 0; i < buffer.length; i += 1) {
    let q = buffer[i];
    if (q > 127) q -= 256; // 补码还原，勿删
    out[i] = q / 127;
  }
  return out;
}

/* ---------------- 分片文件（keys 为长度前缀二进制） ---------------- */

function encodeKeys(rows) {
  let total = 0;
  for (const row of rows) {
    total += 4 + Buffer.byteLength(row.id, 'utf8') + 4 + Buffer.byteLength(row.t, 'utf8');
  }
  const out = Buffer.allocUnsafe(total);
  let offset = 0;
  for (const row of rows) {
    const idBuf = Buffer.from(row.id, 'utf8');
    const textBuf = Buffer.from(row.t, 'utf8');
    out.writeUInt32LE(idBuf.length, offset);
    idBuf.copy(out, offset + 4);
    out.writeUInt32LE(textBuf.length, offset + 4 + idBuf.length);
    textBuf.copy(out, offset + 8 + idBuf.length);
    offset += 8 + idBuf.length + textBuf.length;
  }
  return out;
}

function decodeKeys(buffer) {
  const rows = [];
  let offset = 0;
  while (offset + 8 <= buffer.length) {
    const idLen = buffer.readUInt32LE(offset);
    const id = buffer.toString('utf8', offset + 4, offset + 4 + idLen);
    const textLen = buffer.readUInt32LE(offset + 4 + idLen);
    const t = buffer.toString('utf8', offset + 8 + idLen, offset + 8 + idLen + textLen);
    rows.push({ id, t });
    offset += 8 + idLen + textLen;
  }
  return rows;
}

function shardPaths(gen, index) {
  const name = 'shard-' + gen + '-' + String(index).padStart(6, '0');
  return {
    bin: path.join(V3_DIR, name + '.bin'),
    keys: path.join(V3_DIR, name + '.keys'),
  };
}

function writeShardAtomic(gen, shardIndex, rows, quantBuffer) {
  fs.mkdirSync(V3_DIR, { recursive: true });
  const { bin, keys } = shardPaths(gen, shardIndex);
  const tmpBin = bin + '.' + process.pid + '.tmp';
  const tmpKeys = keys + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmpBin, quantBuffer);
  fs.writeFileSync(tmpKeys, encodeKeys(rows));
  fs.renameSync(tmpBin, bin);
  fs.renameSync(tmpKeys, keys);
  return { file: path.basename(bin), keysFile: path.basename(keys), mode: rows[0].m, count: rows.length };
}

function readManifest() {
  try {
    if (!fs.existsSync(V3_MANIFEST)) return null;
    const manifest = JSON.parse(fs.readFileSync(V3_MANIFEST, 'utf8'));
    if (manifest.version !== CACHE_VERSION) return null;
    return manifest;
  } catch (err) {
    return null;
  }
}

function writeManifestAtomic(manifest) {
  fs.mkdirSync(V3_DIR, { recursive: true });
  manifest.version = CACHE_VERSION;
  manifest.updatedAt = Date.now();
  const tmp = V3_MANIFEST + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(manifest), 'utf8');
  fs.renameSync(tmp, V3_MANIFEST);
}

/** 读入 manifest 里所有分片，返回 Map<mode, {data:Int8Array|Buffer, ids, count}>。 */
function loadShards(manifest) {
  const grouped = new Map();
  for (const shard of manifest.shards) {
    if (!grouped.has(shard.mode)) grouped.set(shard.mode, { parts: [], ids: [], count: 0 });
    const group = grouped.get(shard.mode);
    const buffer = fs.readFileSync(path.join(V3_DIR, shard.file));
    if (buffer.length < shard.count * manifest.dim) throw new Error('分片过短: ' + shard.file);
    group.parts.push({ buffer, count: shard.count });
    const keysBuffer = fs.readFileSync(path.join(V3_DIR, shard.keysFile));
    for (const row of decodeKeys(keysBuffer)) group.ids.push(row.id);
    group.count += shard.count;
  }
  const out = new Map();
  for (const [mode, group] of grouped) {
    const data = Buffer.allocUnsafe(group.count * manifest.dim);
    let offset = 0;
    for (const part of group.parts) {
      part.buffer.copy(data, offset, 0, part.count * manifest.dim);
      offset += part.count * manifest.dim;
    }
    if (group.ids.length !== group.count) throw new Error('分片 keys 数量不匹配: ' + mode);
    out.set(mode, { data, ids: group.ids, count: group.count });
  }
  return out;
}

/** 读取现有全部条目的 key（增量去重用）。 */
function loadExistingKeys(manifest) {
  const keys = new Set();
  for (const shard of manifest.shards) {
    const buffer = fs.readFileSync(path.join(V3_DIR, shard.keysFile));
    for (const row of decodeKeys(buffer)) keys.add(shard.mode + '\u0000' + row.id + '\u0000' + row.t);
  }
  return keys;
}

/** 从磁盘分片重算 entrySetHash（T5 提交外部算好的分片时使用）。 */
function hashKeysFromDisk(manifest) {
  const byMode = new Map();
  const push = (mode, id, t) => {
    if (!byMode.has(mode)) byMode.set(mode, []);
    byMode.get(mode).push(id + '\u0000' + t);
  };
  for (const shard of manifest.shards) {
    const buffer = fs.readFileSync(path.join(V3_DIR, shard.keysFile));
    for (const row of decodeKeys(buffer)) push(shard.mode, row.id, row.t);
  }
  const hash = crypto.createHash('sha1');
  hash.update(manifest.model);
  for (const mode of [...byMode.keys()].sort()) {
    hash.update('\u0001' + mode + '\u0002');
    const list = byMode.get(mode).sort();
    for (const item of list) hash.update(item + '\u0003');
  }
  return hash.digest('hex').slice(0, 20);
}

/* ---------------- v2 单文件兼容读取 ---------------- */

function readCacheV2(entriesHash, tag) {
  try {
    if (!fs.existsSync(V2_FILE)) return null;
    const buffer = fs.readFileSync(V2_FILE);
    if (buffer.length < 8) return null;

    const headerLen = buffer.readUInt32LE(0);
    const header = JSON.parse(buffer.slice(4, 4 + headerLen).toString('utf8'));
    if (header.version !== 2) return null;
    if (header.model !== (tag || modelTag()) || header.hash !== entriesHash) return null;

    const count = header.count;
    const dim = header.dim;
    if (!count || !dim) return null;

    const payload = buffer.slice(4 + headerLen);
    if (payload.length < count * dim) return null;

    const modes = header.modes;
  const rows = header.rows;
    const grouped = new Map();
    for (let i = 0; i < count; i += 1) {
      const mode = modes[i];
      if (!grouped.has(mode)) grouped.set(mode, { ids: [], vectors: [] });
      const group = grouped.get(mode);
      group.ids.push(rows[i]);
      const vector = new Float32Array(dim);
      const base = i * dim;
      for (let d = 0; d < dim; d += 1) {
        let q = payload[base + d];
        if (q > 127) q -= 256; // 补码还原，勿删
        vector[d] = q / 127;
      }
      group.vectors.push(vector);
    }

    const out = new Map();
    for (const [mode, group] of grouped) {
      const vectors = new Float32Array(group.vectors.length * dim);
      for (let i = 0; i < group.vectors.length; i += 1) {
        vectors.set(group.vectors[i], i * dim);
      }
      out.set(mode, { data: vectors, ids: group.ids, count: group.vectors.length, kind: 'float32' });
    }
    return out;
  } catch (err) {
    return null;
  }
}

/* ---------------- 后端构建 ---------------- */

function buildBackends(grouped, tag, dim, gen) {
  const cfg = config();
  const out = new Map();
  for (const [mode, item] of grouped) {
    let data = item.data;
    let kind = item.kind || 'int8';
    if (annBackend.backendName(cfg) === 'exact' && kind === 'int8') {
      data = dequantizeToFloat(data);
      kind = 'float32';
    }
    // 索引文件按分片代数 gen 命名：同一代数据对应同一个文件，增量追加只改写本代文件。
    const tagPart = gen || signature.slice(0, 12);
    const annFile = path.join(V3_DIR, 'ann-' + mode + '-' + tagPart + '.bin');
    const backend = annBackend.createBackend({
      dim,
      data,
      kind,
      count: item.count,
      modelTag: tag,
      mode,
      config: cfg,
      annFile,
    });
    out.set(mode, { dim, count: item.count, backend, ids: item.ids, kind: backend.kind });
  }
  return out;
}

/* ---------------- 主流程 ---------------- */

async function embedEntries(entries) {
  const vectors = [];
  const CHUNK = 32;
  for (let start = 0; start < entries.length; start += CHUNK) {
    const chunk = entries.slice(start, start + CHUNK).map((entry) => entry.t);
    const computed = await embedder.embed(chunk);
    for (const vector of computed) vectors.push(Array.from(vector, round));
  }
  const dim = vectors.length ? vectors[0].length : 0;
  const flat = new Float32Array(vectors.length * dim);
  for (let i = 0; i < vectors.length; i += 1) flat.set(vectors[i], i * dim);
  return { dim, flat };
}

async function build(scenariosByMode) {
  const entries = collectEntries(scenariosByMode);

  if (entries.length === 0) {
    status = 'empty';
    indexes = new Map();
    return false;
  }

  const ready = await embedder.init();
  if (!ready) {
    status = 'disabled';
    lastError = embedder.info().error;
    return false;
  }

  const tag = modelTag();
  signature = entrySetHash(entries, tag);

  // 1) 命中现有 v3：直接加载，不嵌入
  let manifest = readManifest();
  if (manifest && manifest.model === tag && manifest.entrySetHash === signature) {
    const grouped = loadShards(manifest);
    indexes = buildBackends(grouped, tag, manifest.dim, manifest.gen);
    manifestCache = manifest;
    status = 'ready';
    lastError = null;
    console.log('[semantic] v3 缓存命中：' + manifest.total + ' 条，' + manifest.shards.length + ' 个分片');
    return true;
  }

  // 2) v2 兼容路径（一个版本周期的回滚窗口）
  const orderHash = hashEntries(entries, tag);
  const v2 = readCacheV2(orderHash, tag);
  if (v2) {
    const first = v2.values().next().value;
    const dim = first && first.count ? first.data.length / first.count : 0;
    indexes = buildBackends(v2, tag, dim, null);
    status = 'ready';
    lastError = null;
    console.log('[semantic] 命中 v2 缓存（回滚窗口），将在后续构建中迁移到 v3');
    return true;
  }

  // 3) 增量追加：复用已有分片，只嵌入新条目
  const started = Date.now();
  let existingKeys = new Set();
  let gen;
  let shards;
  let dim;
  if (manifest && manifest.model === tag) {
    existingKeys = loadExistingKeys(manifest);
    gen = manifest.gen;
    shards = manifest.shards.slice();
    dim = manifest.dim;
  } else {
    gen = Date.now().toString(36) + '-' + process.pid;
    shards = [];
  }
  const fresh = entries.filter((entry) => !existingKeys.has(keyOf(entry)));

  let grouped;
  if (fresh.length === 0 && manifest && manifest.model === tag) {
    grouped = loadShards(manifest);
    dim = manifest.dim;
  } else {
    const embedded = await embedEntries(fresh);
    dim = embedded.dim;
    // 分片必须按模式切：collectEntries 的输出是「chat 块 + agent 块」，
    // 直接按条数区间切会把两种模式混进同一分片，导致 keys 与向量错位。
    const byMode = new Map();
    for (const entry of fresh) {
      if (!byMode.has(entry.m)) byMode.set(entry.m, []);
      byMode.get(entry.m).push(entry);
    }
    let cursor = 0;
    for (const [, rows] of byMode) {
      for (let start = 0; start < rows.length; start += SHARD_SIZE) {
        const slice = rows.slice(start, start + SHARD_SIZE);
        const quant = quantizeVectors(embedded.flat.subarray((cursor + start) * dim, (cursor + start + slice.length) * dim));
        shards.push(writeShardAtomic(gen, shards.length, slice, quant));
      }
      cursor += rows.length;
    }
    const updated = {
      version: CACHE_VERSION,
      model: tag,
      gen,
      dim,
      quant: 'int8',
      total: shards.reduce((sum, shard) => sum + shard.count, 0),
      modes: [...new Set(entries.map((entry) => entry.m))],
      shards,
      entrySetHash: signature,
      createdAt: manifest && manifest.createdAt ? manifest.createdAt : Date.now(),
    };
    writeManifestAtomic(updated);
    manifestCache = updated;
    grouped = loadShards(updated);
    console.log(
      '[semantic] 增量构建：新增 ' + fresh.length + ' 条，总 ' + updated.total + ' 条，耗时 ' + (Date.now() - started) + 'ms'
    );
  }

  indexes = buildBackends(grouped, tag, dim, gen);
  status = 'ready';
  lastError = null;
  return true;
}

function rebuild(scenariosByMode) {
  if (buildPromise) return buildPromise;
  buildPromise = build(scenariosByMode)
    .catch((err) => {
      status = 'error';
      lastError = err.message;
      console.error('[semantic] 建立索引失败: ' + err.message);
      return false;
    })
    .finally(() => {
      buildPromise = null;
    });
  return buildPromise;
}

/**
 * 返回每个剧本的最高余弦相似度。mode 不存在的返回空 Map。
 * exact 后端与历史行为逐行等价；ann 后端返回 top-k 候选内的最大值。
 */
function score(mode, queryVector) {
  const out = new Map();
  if (!indexes) return out;

  const index = indexes.get(mode);
  if (!index) return out;

  const { backend, ids } = index;
  backend.forEachScore(queryVector, (row, cosine) => {
    const id = ids[row];
    if (id == null) return;
    const previous = out.get(id);
    if (previous == null || cosine > previous) out.set(id, cosine);
  });

  return out;
}

function info() {
  const backends = indexes
    ? Array.from(indexes.entries()).map(([mode, index]) => ({
        mode,
        backend: index.kind,
        count: index.count,
        memoryBytes: index.backend.memoryBytes(),
      }))
    : [];
  return {
    ready: status === 'ready',
    status,
    error: lastError,
    triggers: indexes
      ? Array.from(indexes.values()).reduce((sum, index) => sum + index.count, 0)
      : 0,
    signature,
    backend: annBackend.backendName(config()),
    shards: manifestCache ? manifestCache.shards.length : 0,
    cacheDir: V3_DIR,
    backends,
    embedder: embedder.info(),
  };
}

module.exports = {
  rebuild,
  score,
  info,
  isReady: () => status === 'ready',
  // 供增量构建管线（T5）使用
  _internal: {
    collectEntries,
    entrySetHash,
    hashEntries,
    keyOf,
    readManifest,
    writeManifestAtomic,
    loadExistingKeys,
    loadShards,
    hashKeysFromDisk,
    writeShardAtomic,
    shardPaths,
    quantizeVectors,
    dequantizeToFloat,
    embedEntries,
    buildBackends,
    annBackend,
    encodeKeys,
    decodeKeys,
    V3_DIR,
    V3_MANIFEST,
    SHARD_SIZE,
    CACHE_VERSION,
  },
};
