'use strict';

/**
 * T5 增量构建管线：只嵌入「新增条目」，以分片方式追加到语义索引 v3。
 *
 * 设计要点（scale-million.md 4.5）：
 * - 旧索引全程可服务：本脚本在进程外构建，服务端继续用旧索引，
 *   只有调用方主动 reload（或下次启动）才原子切换到新 manifest；
 * - 断点续跑：每个分片的嵌入结果先写 <tmp>/pending-<hash>-<mode>.{bin,keys,meta.json}，
 *   重启时命中同名文件直接复用，不重复嵌入；
 * - 并行：多个 worker 子进程各嵌一个切片（每进程独立控制线程数），
 *   内存峰值 = worker 数 × 单进程模型常驻（实测约 170~200MB）。
 *
 * 用法：
 *   node scripts/build-index.js [--mode chat|agent|all] [--workers 4]
 *                               [--limit N] [--keep-pending]
 * 内部：
 *   node scripts/build-index.js worker --mode <m> --slice i --slices K
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const semantic = require(path.join(ROOT, 'server', 'semantic.js'));
const embedder = require(path.join(ROOT, 'server', 'embedder.js'));

function parseArgs(argv) {
  const args = {
    cmd: argv[2] || 'build',
    mode: 'all',
    workers: 4,
    limit: 0,
    keepPending: false,
    slice: 0,
    slices: 1,
  };
  // 注意：子命令（worker）不能消费后续值，否则会把 --mode 当成它的值，
  // 导致 worker 的 --slice/--slices 全部错位、退化成「单人跑全量」。
  const valued = {
    mode: true, workers: true, limit: true, slice: true, slices: true,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'keep-pending') { args.keepPending = true; continue; }
    if (!valued[key]) continue;
    const value = argv[i + 1];
    if (value === undefined) break;
    i += 1;
    if (key === 'mode') args.mode = value;
    else if (key === 'workers') args.workers = Number(value);
    else if (key === 'limit') args.limit = Number(value);
    else if (key === 'slice') args.slice = Number(value);
    else if (key === 'slices') args.slices = Number(value);
  }
  return args;
}

function tmpDir() {
  const dir = process.env.NOVA_BUILD_TMP || path.join(process.env.TEMP, 'nova-build-tmp');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function loadScenarios(mode) {
  const out = {};
  const modes = mode === 'all' ? ['chat', 'agent'] : [mode];
  for (const m of modes) {
    const file = path.join(ROOT, 'data', m + '.js');
    delete require.cache[require.resolve(file)];
    out[m] = require(file);
  }
  return out;
}

function modelTagOf() {
  // 与 server/semantic.js 的 modelTag() 保持一致，但不需要先加载模型：
  // 从 config / 环境变量推导模型目录名，维度对当前 bge 系列固定 768。
  let dir = process.env.NOVA_EMBED_MODEL_DIR || '';
  if (!dir) {
    try {
      const cfg = require(path.join(ROOT, 'data', 'config.js')) || {};
      dir = ((cfg.embedding || {}).modelDir) || 'models/bge-base-zh-v1.5';
    } catch (err) {
      dir = 'models/bge-base-zh-v1.5';
    }
  }
  const info = embedder.info();
  return path.basename(dir.replace(/[\\/]+$/, '')) + '-int8-d' + (info.dim || 768);
}

function sliceRange(length, slices, slice) {
  return [Math.floor((length * slice) / slices), Math.floor((length * (slice + 1)) / slices)];
}

function encodeKeysLocal(rows) {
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

/* ---------------- worker：嵌入一个切片（按模式分组）并写 pending 文件 ---------------- */

async function runWorker(args) {
  const scenarios = loadScenarios(args.mode);
  const entries = semantic._internal.collectEntries(scenarios);
  const tag = modelTagOf();
  const manifest = semantic._internal.readManifest();
  // 全量重建（父进程用 NOVA_BUILD_FULL=1 告知）：worker 必须忽略既有 key，
  // 否则父子两侧的 fresh 切片不同，pending digest 对不上，提交会全部落空。
  let existing = new Set();
  // 注意：env 是字符串，必须显式比较 '1'，否则 '0' 也是 truthy 会误判成全量。
  if (process.env.NOVA_BUILD_FULL !== '1' && manifest && manifest.model === tag) {
    existing = semantic._internal.loadExistingKeys(manifest);
  }
  const fresh = entries.filter((entry) => !existing.has(semantic._internal.keyOf(entry)));
  const [start, end] = sliceRange(fresh.length, args.slices, args.slice);
  const sliceEntries = fresh.slice(start, end);

  const ready = await embedder.init();
  if (!ready) throw new Error('embedder 不可用');

  const byMode = new Map();
  for (const entry of sliceEntries) {
    if (!byMode.has(entry.m)) byMode.set(entry.m, []);
    byMode.get(entry.m).push(entry);
  }

  const dir = tmpDir();
  const results = [];
  for (const [mode, rows] of byMode) {
    const digest = crypto
      .createHash('sha1')
      .update(JSON.stringify(rows.map((e) => [e.m, e.id, e.t])))
      .digest('hex')
      .slice(0, 16);
    const base = path.join(dir, 'pending-' + digest + '-' + mode);
    const binFile = base + '.bin';
    const keysFile = base + '.keys';
    const metaFile = base + '.meta.json';

    if (fs.existsSync(binFile) && fs.existsSync(keysFile) && fs.existsSync(metaFile)) {
      results.push({ mode, count: rows.length, reused: true });
      continue;
    }

    const started = Date.now();
    const { dim, flat } = await semantic._internal.embedEntries(rows);
    const quant = semantic._internal.quantizeVectors(flat);
    fs.writeFileSync(binFile, quant);
    fs.writeFileSync(keysFile, encodeKeysLocal(rows));
    fs.writeFileSync(metaFile, JSON.stringify({ mode, dim, count: rows.length, digest }));
    results.push({ mode, count: rows.length, reused: false, elapsedMs: Date.now() - started });
  }
  console.log(JSON.stringify({ worker: args.slice, results }));
}

/* ---------------- 主流程 ---------------- */

async function build(args) {
  const started = Date.now();
  let mode = args.mode;
  // 签名必须按「全量语料」计算：服务端始终用 chat+agent 全量条目比对 v3，
  // 否则单模式构建写出的 entrySetHash 与服务端不一致，会导致下次启动误判为需要增量。
  const allEntries = semantic._internal.collectEntries(loadScenarios('all'));
  const tag = modelTagOf();
  let setHash = semantic._internal.entrySetHash(allEntries, tag);
  let scenarios = loadScenarios(mode);
  let entries = semantic._internal.collectEntries(scenarios);

  let manifest = semantic._internal.readManifest();
  if (manifest && manifest.model === tag && manifest.entrySetHash === setHash) {
    console.log(JSON.stringify({ stage: 'up-to-date', total: manifest.total, shards: manifest.shards.length }));
    return;
  }

  const modesToBuild = mode === 'all' ? ['chat', 'agent'] : [mode];
  let existing = new Set();
  let gen;
  let shardRecords;
  let stale = 0;
  let fullRebuild = false;
  if (manifest && manifest.model === tag) {
    existing = semantic._internal.loadExistingKeys(manifest);
    const current = new Set(entries.map((entry) => semantic._internal.keyOf(entry)));
    for (const key of existing) {
      const m = key.slice(0, key.indexOf('\u0000'));
      if (!modesToBuild.includes(m)) continue; // 未参与本次构建的模式不算删除
      if (!current.has(key)) stale += 1;
    }
  }

  if (stale > 0 && mode !== 'all') {
    // 单模式构建发现删除：升级为全量重建，避免把另一模式的分片清掉。
    console.error('[build] 目标模式检测到 ' + stale + ' 条删除，升级为全量重建');
    mode = 'all';
    scenarios = loadScenarios('all');
    entries = semantic._internal.collectEntries(scenarios);
    setHash = semantic._internal.entrySetHash(entries, tag);
    existing = new Set();
    fullRebuild = true;
    gen = Date.now().toString(36) + '-' + process.pid;
    shardRecords = [];
  } else if (stale > 0) {
    console.error('[build] 检测到 ' + stale + ' 条已删除条目，走全量重建');
    fullRebuild = true;
    gen = Date.now().toString(36) + '-' + process.pid;
    shardRecords = [];
    existing = new Set();
  } else if (manifest && manifest.model === tag) {
    gen = manifest.gen;
    shardRecords = manifest.shards.slice();
  } else {
    gen = Date.now().toString(36) + '-' + process.pid;
    shardRecords = [];
  }

  const fresh = entries.filter((entry) => !existing.has(semantic._internal.keyOf(entry)));
  if (args.limit > 0 && fresh.length > args.limit) fresh.length = args.limit;
  if (fresh.length === 0) {
    // 数据没变，但签名/模式分布可能是旧版单模式构建写坏的：顺手纠正元数据。
    const modes = [...new Set(allEntries.map((entry) => entry.m))];
    const manifestModes = manifest && Array.isArray(manifest.modes) ? manifest.modes : [];
    const modesChanged =
      manifestModes.length !== modes.length || modes.some((m) => !manifestModes.includes(m));
    if (manifest && manifest.model === tag && (manifest.entrySetHash !== setHash || modesChanged)) {
      const updated = { ...manifest, entrySetHash: setHash, modes, updatedAt: Date.now() };
      semantic._internal.writeManifestAtomic(updated);
      console.log(JSON.stringify({ stage: 'metadata-refreshed', total: updated.total, modes }));
      return;
    }
    console.log(JSON.stringify({ stage: 'no-new-entries', total: shardRecords.reduce((s, r) => s + r.count, 0) }));
    return;
  }

  const dim = embedder.info().dim || 768;
  const workers = Math.max(1, Math.min(args.workers, fresh.length));

  await Promise.all(
    Array.from({ length: workers }, (_, i) => new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          path.join(__dirname, 'build-index.js'),
          'worker',
          '--mode', mode,
          '--slice', String(i),
          '--slices', String(workers),
        ],
        {
          cwd: ROOT,
          env: {
            ...process.env,
            // 每 worker 限制线程数，避免 4×N 线程把 18 逻辑核打满后互相拖累
            NOVA_EMBED_THREADS: String(process.env.NOVA_BUILD_THREADS || 2),
            NOVA_BUILD_WORKER: '1',
            NOVA_BUILD_FULL: fullRebuild ? '1' : '0',
          },
        }
      );
      let out = '';
      child.stdout.on('data', (d) => { out += d.toString(); });
      child.stderr.on('data', (d) => process.stderr.write(d));
      child.on('close', (code) => {
        if (code !== 0) reject(new Error('worker ' + i + ' 退出码 ' + code + ' ' + out));
        else resolve(out.trim());
      });
    }))
  );

  const dir = tmpDir();
  // 只提交本次构建期望的 pending 文件，避免把上一轮遗留的分片误入库
  const expected = expectedPendingNames(fresh, workers);
  const pending = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith('pending-') && name.endsWith('.meta.json'))
    .filter((name) => expected.has(name.slice('pending-'.length, -'.meta.json'.length)))
    .sort();
  let committed = 0;
  for (const name of pending) {
    const base = path.join(dir, name.slice(0, -'.meta.json'.length));
    const meta = JSON.parse(fs.readFileSync(base + '.meta.json', 'utf8'));
    const keysBuffer = fs.readFileSync(base + '.keys');
    const binBuffer = fs.readFileSync(base + '.bin');
    let keyCount = 0;
    let offset = 0;
    while (offset + 8 <= keysBuffer.length) {
      const idLen = keysBuffer.readUInt32LE(offset);
      const textLen = keysBuffer.readUInt32LE(offset + 4 + idLen);
      offset += 8 + idLen + textLen;
      keyCount += 1;
    }
    if (keyCount !== meta.count || binBuffer.length !== meta.count * meta.dim) {
      throw new Error('pending 文件校验失败: ' + name);
    }
    const record = commitShard(gen, shardRecords.length, meta.mode, meta.count, base + '.bin', base + '.keys');
    shardRecords.push(record);
    committed += 1;
    if (!args.keepPending) {
      // commitShard 已经把 .bin/.keys 原子移动到分片目录，这里只需容忍“源文件已不存在”。
      for (const suffix of ['.bin', '.keys', '.meta.json']) {
        try {
          fs.unlinkSync(base + suffix);
        } catch (err) {
          if (err.code !== 'ENOENT') throw err;
        }
      }
    }
  }

  // ANN 增量：新分片追加到上一代索引上，避免重训码本；失败则用全量底库训练。
  // 只做磁盘文件，服务端仍在旧索引上服务，等下次启动/reload 才切换到新 gen。
  const ann = updateAnnIndexes({
    prevManifest: manifest,
    gen,
    dim,
    shardRecords,
    oldShardLen: manifest && manifest.model === tag && gen === manifest.gen ? manifest.shards.length : 0,
    config: require(path.join(ROOT, 'data', 'config.js')),
  });

  const total = shardRecords.reduce((sum, record) => sum + record.count, 0);
  const updated = {
    version: 3,
    model: tag,
    gen,
    dim,
    quant: 'int8',
    total,
    modes: [...new Set(allEntries.map((entry) => entry.m))],
    shards: shardRecords,
    entrySetHash: setHash,
    createdAt: manifest && manifest.createdAt ? manifest.createdAt : Date.now(),
  };
  semantic._internal.writeManifestAtomic(updated);

  console.log(JSON.stringify({
    stage: 'built',
    fresh: fresh.length,
    committed,
    ann,
    total,
    shards: shardRecords.length,
    elapsedMs: Date.now() - started,
  }));
}

/**
 * 增量更新 ANN 索引文件。旧分片数据 + 本次新分片数据按 manifest 顺序拼接，
 * 与 server/semantic.js 的 loadShards 读取顺序保持一致（否则 rerank 会取错向量）。
 */
function updateAnnIndexes(opts) {
  const { prevManifest, gen, dim, shardRecords, oldShardLen, config } = opts;
  const out = [];
  if (shardRecords.length <= oldShardLen) return out;

  let oldGrouped = new Map();
  if (prevManifest && prevManifest.model != null && oldShardLen > 0) {
    try {
      oldGrouped = semantic._internal.loadShards(prevManifest);
    } catch (err) {
      console.warn('[build] 读取旧分片失败，ANN 将全量训练: ' + err.message);
      oldGrouped = new Map();
    }
  }

  const freshByMode = new Map();
  for (let i = oldShardLen; i < shardRecords.length; i += 1) {
    const record = shardRecords[i];
    if (!freshByMode.has(record.mode)) freshByMode.set(record.mode, []);
    const { bin } = semantic._internal.shardPaths(gen, i);
    freshByMode.get(record.mode).push(fs.readFileSync(bin));
  }

  for (const [mode, parts] of freshByMode) {
    let freshLength = 0;
    for (const part of parts) freshLength += part.length;
    const freshData = new Uint8Array(freshLength);
    let offset = 0;
    for (const part of parts) {
      freshData.set(part, offset);
      offset += part.length;
    }
    const old = oldGrouped.get(mode);
    const oldData = old ? (old.data instanceof Uint8Array ? old.data : new Uint8Array(old.data)) : new Uint8Array(0);
    const prevGen = prevManifest && prevManifest.gen === gen ? prevManifest.gen : null;
    const prevAnnFile = prevGen ? path.join(semantic._internal.V3_DIR, 'ann-' + mode + '-' + prevGen + '.bin') : null;
    const annFile = path.join(semantic._internal.V3_DIR, 'ann-' + mode + '-' + gen + '.bin');
    const started = Date.now();
    try {
      const result = semantic._internal.annBackend.appendOrTrainBackend({
        dim,
        oldData,
        oldKind: 'int8',
        oldCount: oldData.length / dim,
        freshData,
        freshKind: 'int8',
        freshCount: freshData.length / dim,
        prevAnnFile,
        annFile,
        config,
      });
      out.push({ mode, count: result.count, appended: result.appended, elapsedMs: Date.now() - started });
    } catch (err) {
      console.warn('[build] ANN 增量失败（服务端下次启动会重新训练）: ' + err.message);
      out.push({ mode, error: err.message });
    }
  }
  return out;
}

function commitShard(gen, index, mode, count, binSrc, keysSrc) {
  const { bin, keys } = semantic._internal.shardPaths(gen, index);
  fs.mkdirSync(semantic._internal.V3_DIR, { recursive: true });
  moveFile(binSrc, bin);
  moveFile(keysSrc, keys);
  return { file: path.basename(bin), keysFile: path.basename(keys), mode, count };
}

/** 与 worker 完全一致地计算本批期望的 pending 文件名（不含扩展名）。 */
function expectedPendingNames(fresh, workers) {
  const out = new Set();
  for (let i = 0; i < workers; i += 1) {
    const [start, end] = sliceRange(fresh.length, workers, i);
    const byMode = new Map();
    for (const entry of fresh.slice(start, end)) {
      if (!byMode.has(entry.m)) byMode.set(entry.m, []);
      byMode.get(entry.m).push(entry);
    }
    for (const [mode, rows] of byMode) {
      const digest = crypto
        .createHash('sha1')
        .update(JSON.stringify(rows.map((e) => [e.m, e.id, e.t])))
        .digest('hex')
        .slice(0, 16);
      out.add(digest + '-' + mode);
    }
  }
  return out;
}

function moveFile(from, to) {
  try {
    fs.renameSync(from, to);
  } catch (err) {
    fs.copyFileSync(from, to);
    fs.unlinkSync(from);
  }
}

(async () => {
  const args = parseArgs(process.argv);
  if (args.cmd === 'worker') {
    await runWorker(args);
    return;
  }
  await build(args);
})().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
