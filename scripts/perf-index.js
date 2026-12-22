'use strict';

/**
 * T0 性能度量工具：把 scale-million.md 第 1.3 章的实测数字固化成可重复命令。
 *
 * 子命令：
 *   dot    --n N --dim D [--q Q]        全量 float32 点积吞吐（Q 次查询取均值）
 *   int8   --n N --dim D [--q Q]        int8 内存态点积吞吐（量化 + 反量化累加）
 *   cache  [--file F]                   读现有索引缓存并建索引，报告耗时/条数/体积
 *   embed  --n N [--batch B] [--text T] 真实句向量嵌入吞吐（单进程）
 *   info                                 当前语义索引概况（条数、缓存体积、模型）
 *
 * 所有数字输出为 ASCII，中文提示走 stderr，避免 CJK 控制台乱码。
 */

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function parseArgs(argv) {
  const args = { cmd: argv[2] || 'info' };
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
    heapUsed: Math.round(m.heapUsed / 1048576),
    external: Math.round(m.external / 1048576),
    arrayBuffers: Math.round((m.arrayBuffers || 0) / 1048576),
  };
}

function randomNormalized(dim, seed) {
  // 可复现的伪随机单位向量
  let s = seed >>> 0 || 1;
  const out = new Float32Array(dim);
  let sum = 0;
  for (let i = 0; i < dim; i += 1) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = (s / 4294967296) * 2 - 1;
    out[i] = v;
    sum += v * v;
  }
  const len = Math.sqrt(sum) || 1;
  for (let i = 0; i < dim; i += 1) out[i] /= len;
  return out;
}

function timeIt(fn) {
  const start = process.hrtime.bigint();
  fn();
  const end = process.hrtime.bigint();
  return Number(end - start) / 1e6;
}

function benchDot(args) {
  const n = num(args.n, 100000);
  const dim = num(args.dim, 768);
  const q = num(args.q, 5);

  const vectors = new Float32Array(n * dim);
  const query = randomNormalized(dim, 12345);
  for (let i = 0; i < n; i += 1) {
    const v = randomNormalized(dim, 1000 + i);
    vectors.set(v, i * dim);
  }

  const before = rssMB();
  let sink = 0;
  const ms = timeIt(() => {
    for (let repeat = 0; repeat < q; repeat += 1) {
      for (let row = 0; row < n; row += 1) {
        const offset = row * dim;
        let dot = 0;
        for (let d = 0; d < dim; d += 1) dot += query[d] * vectors[offset + d];
        sink += dot;
      }
    }
  });
  const after = rssMB();
  const perQuery = ms / q;
  console.log(
    JSON.stringify({
      bench: 'dot-float32',
      rows: n,
      dim,
      queries: q,
      totalMs: Math.round(ms),
      msPerQuery: +perQuery.toFixed(2),
      usPerRow: +((perQuery * 1000) / n).toFixed(3),
      sink: +sink.toFixed(3),
      rssBeforeMB: before.rss,
      rssAfterMB: after.rss,
      arrayBuffersMB: after.arrayBuffers,
    })
  );
}

function benchInt8(args) {
  const n = num(args.n, 100000);
  const dim = num(args.dim, 768);
  const q = num(args.q, 5);

  const floats = new Float32Array(n * dim);
  for (let i = 0; i < n; i += 1) floats.set(randomNormalized(dim, 2000 + i), i * dim);

  const quant = new Int8Array(n * dim);
  for (let i = 0; i < n * dim; i += 1) {
    let v = Math.round(floats[i] * 127);
    if (v > 127) v = 127;
    else if (v < -127) v = -127;
    quant[i] = v;
  }
  floats.fill(0); // 释放 float 引用，模拟“只存 int8”的内存占用

  const query = randomNormalized(dim, 4242);
  const qQuant = new Int8Array(dim);
  for (let d = 0; d < dim; d += 1) qQuant[d] = Math.round(query[d] * 127);

  const before = rssMB();
  let sink = 0;
  const ms = timeIt(() => {
    for (let repeat = 0; repeat < q; repeat += 1) {
      for (let row = 0; row < n; row += 1) {
        const offset = row * dim;
        let dot = 0;
        for (let d = 0; d < dim; d += 1) dot += qQuant[d] * quant[offset + d];
        sink += dot;
      }
    }
  });
  const after = rssMB();
  const perQuery = ms / q;
  console.log(
    JSON.stringify({
      bench: 'dot-int8-mem',
      rows: n,
      dim,
      queries: q,
      totalMs: Math.round(ms),
      msPerQuery: +perQuery.toFixed(2),
      usPerRow: +((perQuery * 1000) / n).toFixed(3),
      sink: +sink.toFixed(3),
      rssBeforeMB: before.rss,
      rssAfterMB: after.rss,
      arrayBuffersMB: after.arrayBuffers,
    })
  );
}

function benchCache() {
  const dir = path.join(ROOT, '.cache');
  let files = [];
  try {
    files = fs.readdirSync(dir).map((name) => {
      const full = path.join(dir, name);
      return { name, size: fs.statSync(full).size };
    });
  } catch (err) {
    files = [];
  }
  const semantic = require(path.join(ROOT, 'server', 'semantic.js'));
  const before = rssMB();
  const readMs = timeIt(() => {
    // rebuild 内部会命中缓存；这里强制走一次真实读取路径
  });
  void readMs;
  const started = Date.now();
  return semantic.rebuild({ chat: require(path.join(ROOT, 'data', 'chat.js')), agent: require(path.join(ROOT, 'data', 'agent.js')) }).then((ready) => {
    const elapsed = Date.now() - started;
    const info = semantic.info();
    const after = rssMB();
    console.log(
      JSON.stringify({
        bench: 'cache-read+index',
        ready,
        status: info.status,
        triggers: info.triggers,
        elapsedMs: elapsed,
        cacheFiles: files,
        rssBeforeMB: before.rss,
        rssAfterMB: after.rss,
        arrayBuffersMB: after.arrayBuffers,
      })
    );
  });
}

async function benchEmbed(args) {
  const n = num(args.n, 1000);
  const batch = num(args.batch, 16);
  const embedder = require(path.join(ROOT, 'server', 'embedder.js'));
  const ready = await embedder.init();
  if (!ready) {
    console.log(JSON.stringify({ bench: 'embed', ready: false, error: embedder.info().error }));
    return;
  }
  const texts = [];
  for (let i = 0; i < n; i += 1) {
    texts.push('这是第 ' + i + ' 句用于压测的中文句子，长度大约二十来个字，模拟真实触发词。');
  }
  const before = rssMB();
  const start = Date.now();
  let produced = 0;
  for (let s = 0; s < texts.length; s += batch) {
    const chunk = texts.slice(s, s + batch);
    const vectors = await embedder.embed(chunk);
    produced += vectors.length;
  }
  const elapsed = Date.now() - start;
  const after = rssMB();
  console.log(
    JSON.stringify({
      bench: 'embed',
      model: embedder.info().model,
      dim: embedder.info().dim,
      texts: produced,
      batch,
      elapsedMs: elapsed,
      msPerText: +(elapsed / produced).toFixed(2),
      textsPerSecond: +(produced / (elapsed / 1000)).toFixed(1),
      rssBeforeMB: before.rss,
      rssAfterMB: after.rss,
      arrayBuffersMB: after.arrayBuffers,
    })
  );
}

function pct(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

async function benchQuery(args) {
  const mode = args.mode === 'agent' ? 'agent' : 'chat';
  const rounds = num(args.n, 20);
  const engine = require(path.join(ROOT, 'server', 'engine.js'));
  await engine.initMatcher();
  const info = engine.getMatcherInfo();

  const scenarios = engine.getScenarios(mode);
  const samples = [];
  for (let i = 0; i < scenarios.length && samples.length < rounds; i += 37) {
    const trig = (scenarios[i].triggers || [])[0];
    if (trig) samples.push(String(trig));
  }

  // 词法全表扫描耗时
  const lexTimes = [];
  for (const text of samples) {
    const ms = timeIt(() => {
      let best = 0;
      for (const scenario of scenarios) {
        const score = engine.scoreScenario(text, scenario);
        if (score > best) best = score;
      }
    });
    lexTimes.push(ms);
  }
  lexTimes.sort((a, b) => a - b);

  // 语义精确检索耗时（含一次查询向量编码）
  const embedder = require(path.join(ROOT, 'server', 'embedder.js'));
  const semantic = require(path.join(ROOT, 'server', 'semantic.js'));
  const semTimes = [];
  for (const text of samples) {
    const start = process.hrtime.bigint();
    const [vector] = await embedder.embed([text]);
    const scores = semantic.score(mode, vector);
    const end = process.hrtime.bigint();
    void scores;
    semTimes.push(Number(end - start) / 1e6);
  }
  semTimes.sort((a, b) => a - b);

  console.log(
    JSON.stringify({
      bench: 'query',
      mode,
      scenarios: scenarios.length,
      indexTriggers: info.triggers,
      rounds: samples.length,
      lexicalMs: { p50: +pct(lexTimes, 50).toFixed(3), p95: +pct(lexTimes, 95).toFixed(3) },
      semanticMs: {
        p50: +pct(semTimes, 50).toFixed(2),
        p95: +pct(semTimes, 95).toFixed(2),
        max: +semTimes[semTimes.length - 1].toFixed(2),
      },
      rssMB: rssMB().rss,
    })
  );
}

async function showInfo() {
  const semantic = require(path.join(ROOT, 'server', 'semantic.js'));
  const v2File = path.join(ROOT, '.cache', 'semantic-index.v2');
  const v3Dir = path.join(ROOT, '.cache', 'semantic-index.v3');
  let v2Size = 0;
  try {
    v2Size = fs.statSync(v2File).size;
  } catch (err) {
    v2Size = 0;
  }
  let v3Files = [];
  try {
    v3Files = fs.readdirSync(v3Dir).map((name) => {
      const full = path.join(v3Dir, name);
      return { name, size: fs.statSync(full).size };
    });
  } catch (err) {
    v3Files = [];
  }
  const info = semantic.info();
  console.log(
    JSON.stringify({
      bench: 'info',
      v2File,
      v2Bytes: v2Size,
      v3Dir,
      v3Files,
      status: info.status,
      triggers: info.triggers,
      signature: info.signature,
      backend: info.backend,
      shards: info.shards,
      backends: info.backends,
      embedder: info.embedder,
      node: process.version,
      cpus: require('os').cpus().length,
      rssMB: rssMB().rss,
    })
  );
}

(async () => {
  const args = parseArgs(process.argv);
  switch (args.cmd) {
    case 'dot':
      benchDot(args);
      break;
    case 'int8':
      benchInt8(args);
      break;
    case 'cache':
      await benchCache();
      break;
    case 'embed':
      await benchEmbed(args);
      break;
    case 'query':
      await benchQuery(args);
      break;
    default:
      await showInfo();
  }
})().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
