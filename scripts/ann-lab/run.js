'use strict';

/**
 * T3 ANN 选型评测（先实验后编码，禁止直接上生产）。
 *
 * 子命令：
 *   prepare --mode chat --min 200000 --out <prefix>
 *       从真实语料收集去重文本，嵌入并落盘为 <prefix>.meta.json + <prefix>.vec.bin
 *   bench   --corpus <prefix> --backend exact|ivfpq|hnsw [参数...]
 *       在指定语料上构建索引并评测 recall@1 / p50 / p95 / 内存 / 构建耗时
 *
 * 结果统一输出 ASCII JSON（中文提示走 stderr），便于落盘与汇总。
 */

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

function parseArgs(argv) {
  const args = { cmd: argv[2] || 'help' };
  for (let i = 3; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    const value = argv[++i];
    if (value === undefined) break;
    args[key] = value;
  }
  return args;
}

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function rssMB() {
  const m = process.memoryUsage();
  return {
    rss: Math.round(m.rss / 1048576),
    arrayBuffers: Math.round((m.arrayBuffers || 0) / 1048576),
    external: Math.round((m.external || 0) / 1048576),
  };
}

function pct(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function corpusTexts(mode) {
  const file = mode === 'agent' ? 'agent.js' : 'chat.js';
  delete require.cache[require.resolve(path.join(ROOT, 'data', file))];
  const rows = require(path.join(ROOT, 'data', file));
  const seen = new Set();
  const texts = [];
  const ids = [];
  for (const row of rows) {
    const item = Array.isArray(row)
      ? { id: row[0], triggers: row[2] || [], examples: row[3] || [] }
      : { id: row.id, triggers: row.triggers || [], examples: row.examples || [] };
    for (const t of [].concat(item.triggers, item.examples)) {
      const text = String(t == null ? '' : t).trim();
      if (!text) continue;
      if (seen.has(text)) continue;
      seen.add(text);
      texts.push(text);
      ids.push(String(item.id));
    }
  }
  return { texts, ids };
}

async function prepare(args) {
  const mode = args.mode === 'agent' ? 'agent' : 'chat';
  const min = num(args.min, 200000);
  const prefix = args.out || path.join(process.env.TEMP, 'nova-ann-corpus');

  const { texts: allTexts, ids: allIds } = corpusTexts(mode);
  if (allTexts.length < min) {
    console.error('[prepare] 语料文本不足：' + allTexts.length + ' < ' + min);
    process.exitCode = 2;
    return;
  }
  // 需要更多时循环复制（保持分布）；足够时均匀抽样
  let picked = allTexts;
  let pickedIds = allIds;
  if (allTexts.length > min) {
    const step = allTexts.length / min;
    picked = [];
    pickedIds = [];
    for (let i = 0; i < min; i += 1) {
      const idx = Math.floor(i * step);
      picked.push(allTexts[idx]);
      pickedIds.push(allIds[idx]);
    }
  }

  // 分片：把抽样后的数组按连续区间切开，合并时直接拼接即可还原顺序。
  // 多个进程同时跑不同分片可把嵌入吞吐提升数倍（每进程仍只用少量线程）。
  const shards = num(args.shards, 1);
  const shardIndex = Math.min(shards - 1, Math.max(0, num(args.shard, 1) - 1));
  const rangeStart = Math.floor((picked.length * shardIndex) / shards);
  const rangeEnd = Math.floor((picked.length * (shardIndex + 1)) / shards);
  const shardTexts = picked.slice(rangeStart, rangeEnd);
  const shardIds = pickedIds.slice(rangeStart, rangeEnd);

  // 断点续跑（实验语料用）：跳过本分片已嵌入的前 K 条，产物用 .s<K> 后缀另存，
  // 避免覆盖已完成的分片；最终由组装脚本按文本去重合并。
  const skip = Math.min(num(args.skip, 0), shardTexts.length);
  const done = skip;
  const restTexts = shardTexts.slice(skip);
  const restIds = shardIds.slice(skip);

  const embedder = require(path.join(ROOT, 'server', 'embedder.js'));
  const ready = await embedder.init();
  if (!ready) {
    console.error('[prepare] 嵌入模型不可用: ' + (embedder.info().error || 'unknown'));
    process.exitCode = 3;
    return;
  }
  const dim = embedder.info().dim;
  const vectors = new Float32Array(restTexts.length * dim);
  const batch = num(args.batch, 16);
  const started = Date.now();
  for (let start = 0; start < restTexts.length; start += batch) {
    const chunk = restTexts.slice(start, start + batch);
    const computed = await embedder.embed(chunk);
    for (let i = 0; i < computed.length; i += 1) vectors.set(computed[i], (start + i) * dim);
    if ((start / batch) % 200 === 0) {
      console.error('[prepare:' + shardIndex + '] ' + (done + start + chunk.length) + '/' + shardTexts.length);
    }
  }

  if (shards <= 1) {
    fs.writeFileSync(prefix + '.meta.json', JSON.stringify({ mode, dim, count: restTexts.length, queries: num(args.queries, 0) }));
    fs.writeFileSync(prefix + '.texts.json', JSON.stringify(restTexts));
    fs.writeFileSync(prefix + '.ids.json', JSON.stringify(restIds));
    fs.writeFileSync(prefix + '.vec.bin', Buffer.from(vectors.buffer));
    console.log(JSON.stringify({
      stage: 'prepare',
      mode,
      texts: shardTexts.length,
      dim,
      elapsedMs: Date.now() - started,
      meta: prefix + '.meta.json',
      vec: prefix + '.vec.bin',
      vecBytes: vectors.byteLength,
      rssMB: rssMB(),
    }));
    return;
  }

  const suffix = skip > 0 ? '.s' + skip : '';
  fs.writeFileSync(prefix + '.part.' + shardIndex + suffix + '.meta.json', JSON.stringify({ mode, dim, count: restTexts.length, shards, index: shardIndex, start: rangeStart + skip, end: rangeEnd }));
  fs.writeFileSync(prefix + '.part.' + shardIndex + suffix + '.texts.json', JSON.stringify(restTexts));
  fs.writeFileSync(prefix + '.part.' + shardIndex + suffix + '.ids.json', JSON.stringify(restIds));
  fs.writeFileSync(prefix + '.part.' + shardIndex + suffix + '.vec.bin', Buffer.from(vectors.buffer));
  console.log(JSON.stringify({
    stage: 'prepare-shard',
    mode,
    shard: shardIndex,
    shards,
    skip,
    texts: restTexts.length,
    dim,
    elapsedMs: Date.now() - started,
    vecBytes: vectors.byteLength,
    rssMB: rssMB(),
  }));
}

/** 合并分片产物为 bench 可用的单语料文件。 */
function merge(args) {
  const prefix = args.out || args.prefix || path.join(process.env.TEMP, 'nova-ann-corpus');
  const dir = path.dirname(prefix);
  const base = path.basename(prefix);
  const parts = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith(base + '.part.') && name.endsWith('.meta.json'))
    .map((name) => {
      const meta = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
      meta.file = name.slice(0, -'.meta.json'.length);
      return meta;
    })
    .sort((a, b) => a.index - b.index);
  if (parts.length === 0) throw new Error('没有找到分片文件：' + prefix + '.part.*');
  // 允许混合分片方案（例如先按 3 分片跑，再把最慢的一片拆成 2 份补跑）：
  // 只要 index 唯一、mode/dim 一致即可；给了 --expect N 时校验总条数。
  const seen = new Set();
  for (const part of parts) {
    if (seen.has(part.index)) throw new Error('分片序号重复：' + part.index);
    seen.add(part.index);
    if (part.mode !== parts[0].mode || part.dim !== parts[0].dim) throw new Error('分片 mode/dim 不一致');
  }
  const expect = num(args.expect, 0);
  const totalCount = parts.reduce((sum, part) => sum + part.count, 0);
  if (expect > 0 && totalCount !== expect) throw new Error('合并总条数不符：' + totalCount + ' != ' + expect);
  const dim = parts[0].dim;
  const total = totalCount;
  const vectors = new Float32Array(total * dim);
  const texts = [];
  const ids = [];
  let offset = 0;
  for (const part of parts) {
    const buf = fs.readFileSync(path.join(dir, part.file + '.vec.bin'));
    const partVectors = new Float32Array(buf.buffer, buf.byteOffset, part.count * dim);
    vectors.set(partVectors, offset * dim);
    offset += part.count;
    // 分块 push：分片文本量可达数十万条，直接展开会触发调用栈溢出
    const partTexts = JSON.parse(fs.readFileSync(path.join(dir, part.file + '.texts.json'), 'utf8'));
    const partIds = JSON.parse(fs.readFileSync(path.join(dir, part.file + '.ids.json'), 'utf8'));
    for (let i = 0; i < partTexts.length; i += 500) texts.push(...partTexts.slice(i, i + 500));
    for (let i = 0; i < partIds.length; i += 500) ids.push(...partIds.slice(i, i + 500));
  }
  fs.writeFileSync(prefix + '.meta.json', JSON.stringify({ mode: parts[0].mode, dim, count: total }));
  fs.writeFileSync(prefix + '.texts.json', JSON.stringify(texts));
  fs.writeFileSync(prefix + '.ids.json', JSON.stringify(ids));
  fs.writeFileSync(prefix + '.vec.bin', Buffer.from(vectors.buffer));
  console.log(JSON.stringify({ stage: 'merge', mode: parts[0].mode, shards, texts: total, dim, vecBytes: vectors.byteLength }));
}

function loadCorpus(prefix) {
  const meta = JSON.parse(fs.readFileSync(prefix + '.meta.json', 'utf8'));
  const texts = JSON.parse(fs.readFileSync(prefix + '.texts.json', 'utf8'));
  const buf = fs.readFileSync(prefix + '.vec.bin');
  const vectors = new Float32Array(buf.buffer, buf.byteOffset, meta.count * meta.dim);
  return { meta, texts, vectors };
}

/** 精确 top-k（暴力内积），用于基线与 recall 对照。并列规则必须与 ANN 一致。 */
function exactTopK(vectors, dim, query, k) {
  const n = vectors.length / dim;
  const heap = [];
  const order = (a, b) => a[0] - b[0] || b[1] - a[1]; // 升序：最差在堆顶
  const push = (score, index) => {
    if (heap.length < k) {
      heap.push([score, index]);
      heap.sort(order);
    } else if (score > heap[0][0] || (score === heap[0][0] && index < heap[0][1])) {
      heap[0] = [score, index];
      heap.sort(order);
    }
  };
  for (let i = 0; i < n; i += 1) {
    const base = i * dim;
    let dot = 0;
    for (let d = 0; d < dim; d += 1) dot += query[d] * vectors[base + d];
    push(dot, i);
  }
  return heap
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .map(([score, index]) => ({ index, score }));
}

function makeQueries(corpus, count) {
  const n = corpus.texts.length;
  const step = Math.max(1, Math.floor(n / count));
  const out = [];
  // 起点必须是整数下标：step/2 可能是 .5，用它索引数组会得到 undefined
  for (let i = Math.floor(step / 2); i < n && out.length < count; i += step) {
    out.push({ text: corpus.texts[i], index: Math.floor(i) });
  }
  return out;
}

async function bench(args) {
  const prefix = args.corpus || path.join(process.env.TEMP, 'nova-ann-corpus');
  const backendName = args.backend || 'exact';
  const queryCount = num(args.queries, 60);
  let corpus = loadCorpus(prefix);
  const limit = num(args.limit, 0);
  if (limit > 0 && limit < corpus.meta.count) {
    const stride = corpus.meta.count / limit;
    const texts = [];
    const rows = [];
    for (let i = 0; i < limit; i += 1) {
      const idx = Math.floor(i * stride);
      texts.push(corpus.texts[idx]);
      rows.push(idx);
    }
    const dim = corpus.meta.dim;
    const vectors = new Float32Array(limit * dim);
    for (let i = 0; i < rows.length; i += 1) {
      vectors.set(corpus.vectors.subarray(rows[i] * dim, (rows[i] + 1) * dim), i * dim);
    }
    corpus = { meta: { ...corpus.meta, count: limit, sampledFrom: corpus.meta.count }, texts, vectors };
  }
  const { dim, count } = corpus.meta;

  const embedder = require(path.join(ROOT, 'server', 'embedder.js'));
  const ready = await embedder.init();
  if (!ready) throw new Error('embedder unavailable');

  // 查询向量（计时不含编码）
  const queryItems = makeQueries(corpus, queryCount);
  const encodeStarted = Date.now();
  const queryVectors = [];
  for (const item of queryItems) {
    const [v] = await embedder.embed([item.text]);
    queryVectors.push(v);
  }
  const encodeMs = (Date.now() - encodeStarted) / queryItems.length;

  // 精确基线 top1
  const tExact = Date.now();
  const exactTop1 = queryVectors.map((v) => exactTopK(corpus.vectors, dim, v, 1)[0].index);
  const exactMs = (Date.now() - tExact) / queryVectors.length;

  const rssBefore = rssMB();
  let index = null;
  const buildStarted = Date.now();
  if (backendName === 'ivfpq') {
    const { IvfPQ } = require('./pq');
    index = new IvfPQ({
      dim,
      nlist: num(args.nlist, 128),
      m: num(args.m, 16),
      ksub: num(args.ksub, 64),
      trainSample: num(args['train-sample'], 20000),
      seed: num(args.seed, 12345),
    });
    index.build(splitRows(corpus.vectors, dim));
  } else if (backendName === 'hnsw') {
    const { HNSW } = require('./hnsw');
    index = new HNSW({
      dim,
      M: num(args.M, 16),
      efConstruction: num(args['efc'], 128),
      efSearch: num(args.ef, 64),
      seed: num(args.seed, 999),
    });
    index.add(splitRows(corpus.vectors, dim));
  } else if (backendName !== 'exact') {
    throw new Error('unknown backend: ' + backendName);
  }
  const buildMs = Date.now() - buildStarted;
  const rssAfter = rssMB();

  // 检索评测（支持一次建索引、扫描多组 nprobe/rerank）
  const k = 5;
  const nprobes = args['sweep-nprobe']
    ? String(args['sweep-nprobe']).split(',').map((x) => num(x, 1))
    : [num(args.nprobe, 8)];
  const reranks = args['sweep-rerank']
    ? String(args['sweep-rerank']).split(',').map((x) => num(x, 0))
    : [num(args.rerank, 0)];

  const variants = [];
  for (const nprobe of nprobes) {
    for (const rerank of reranks) {
      const times = [];
      let hit1 = 0;
      let hit5 = 0;
      const scoreOf = backendName === 'exact'
        ? (v) => exactTopK(corpus.vectors, dim, v, k)
        : (v) => index.search(v, k, nprobe, rerank);

      for (let qi = 0; qi < queryVectors.length; qi += 1) {
        const start = process.hrtime.bigint();
        const result = scoreOf(queryVectors[qi]);
        const end = process.hrtime.bigint();
        times.push(Number(end - start) / 1e6);
        const top = result[0];
        const topIndex = top ? (backendName === 'hnsw' ? top.id : top.index) : -1;
        if (topIndex === exactTop1[qi]) hit1 += 1;
        const indices = new Set(result.map((x) => (backendName === 'hnsw' ? x.id : x.index)));
        if (indices.has(exactTop1[qi])) hit5 += 1;
      }
      times.sort((a, b) => a - b);
      variants.push({
        nprobe,
        rerank,
        recallAt1: +(hit1 / queryVectors.length).toFixed(4),
        recallAt5: +(hit5 / queryVectors.length).toFixed(4),
        searchMs: { p50: +pct(times, 50).toFixed(3), p95: +pct(times, 95).toFixed(3), max: +times[times.length - 1].toFixed(3) },
      });
    }
  }
  const firstVariant = variants[0] || {};

  const memoryBytes = index
    ? index.memoryBytes()
    : corpus.vectors.byteLength;

  console.log(JSON.stringify({
    stage: 'bench',
    backend: backendName,
    params: {
      nlist: num(args.nlist, 0),
      m: num(args.m, 0),
      ksub: num(args.ksub, 0),
      nprobe: num(args.nprobe, 0),
      rerank: num(args.rerank, 0),
      M: num(args.M, 0),
      efc: num(args['efc'], 0),
      ef: num(args.ef, 0),
    },
    rows: count,
    dim,
    queries: queryVectors.length,
    recallAt1: firstVariant.recallAt1,
    recallAt5: firstVariant.recallAt5,
    searchMs: firstVariant.searchMs,
    variants,
    exactMsPerQuery: +exactMs.toFixed(2),
    encodeMsPerQuery: +encodeMs.toFixed(2),
    buildMs,
    memoryBytes,
    rssBeforeMB: rssBefore.rss,
    rssAfterMB: rssAfter.rss,
    rssArrayBuffersMB: rssAfter.arrayBuffers,
  }));
}

function splitRows(vectors, dim) {
  const n = vectors.length / dim;
  const rows = new Array(n);
  for (let i = 0; i < n; i += 1) rows[i] = vectors.subarray(i * dim, (i + 1) * dim);
  return rows;
}

(async () => {
  const args = parseArgs(process.argv);
  if (args.cmd === 'prepare') {
    await prepare(args);
  } else if (args.cmd === 'merge') {
    merge(args);
  } else if (args.cmd === 'bench') {
    await bench(args);
  } else {
    console.error('用法: node scripts/ann-lab/run.js prepare|bench ...');
    process.exitCode = 2;
  }
})().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
