'use strict';

/**
 * T1 验收：词法索引在百万级场景下的候选收集与精排耗时。
 *
 * 用法：node scripts/perf-lexical.js --scenarios 1000000 [--queries 200] [--seed 7]
 * fixture 为程序化生成的唯一触发词（无需入库），仅用于压测索引结构。
 */

const path = require('path');
const ROOT = path.join(__dirname, '..');
const lexical = require(path.join(ROOT, 'server', 'lexical-index.js'));

function parseArgs(argv) {
  const args = { scenarios: 1000000, queries: 200, seed: 7 };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'scenarios') args.scenarios = Number(argv[++i]);
    else if (key === 'queries') args.queries = Number(argv[++i]);
    else if (key === 'seed') args.seed = Number(argv[++i]);
  }
  return args;
}

const TOPICS = [
  '考研', '求职', '恋爱', '健身', '理财', '旅行', '游戏', '美食', '影视', '音乐',
  '读书', '编程', '设计', '摄影', '绘画', '写作', '职场', '创业', '留学', '考证',
];
const ASPECTS = [
  '怎么入门', '有什么建议', '需要注意什么', '值不值得做', '哪个更合适',
  '怎么坚持下去', '有哪些坑', '怎么提高效率', '预算多少合适', '新手求助',
];
const PREFIX = ['', '最近想', '打算', '纠结', '求教', '求助', '想了解', '准备'];
const SUFFIX = ['', '吗', '呢', '求建议', '有经验的朋友进', '在线等'];

function pad(n, width) {
  return String(n).padStart(width, '0');
}

function buildFixture(count) {
  const batch = [];
  const width = String(count).length;
  for (let i = 0; i < count; i += 1) {
    const topic = TOPICS[i % TOPICS.length];
    const aspect = ASPECTS[Math.floor(i / TOPICS.length) % ASPECTS.length];
    const prefix = PREFIX[Math.floor(i / (TOPICS.length * ASPECTS.length)) % PREFIX.length];
    const suffix = SUFFIX[i % SUFFIX.length];
    const trigger = prefix + topic + aspect + '第' + pad(i, width) + '条' + suffix;
    batch.push({ id: 'fx-' + i, triggers: [trigger], examples: [] });
  }
  return batch;
}

function pct(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

(async () => {
  const args = parseArgs(process.argv);
  const fixture = buildFixture(args.scenarios);

  const buildStart = Date.now();
  const index = lexical.createIndex();
  // 分片追加，模拟增量形态（每片 5 万条）
  const SHARD = 50000;
  for (let s = 0; s < fixture.length; s += SHARD) {
    index.append(fixture.slice(s, s + SHARD));
  }
  const buildMs = Date.now() - buildStart;

  // 查询集合：一半命中 fixture 的具体触发词，一半是泛词/随机串
  const queries = [];
  for (let i = 0; i < args.queries; i += 1) {
    const scenario = fixture[(i * 37) % fixture.length];
    queries.push(scenario.triggers[0]);
  }
  for (let i = 0; i < 20; i += 1) {
    queries.push(TOPICS[i % TOPICS.length] + ASPECTS[(i * 3) % ASPECTS.length]);
  }

  // 预热：让 JIT 稳定后再计时，避免把首次编译开销算进最大值。
  for (let i = 0; i < 8; i += 1) {
    const norm = lexical.normalize(queries[i % queries.length]);
    index.scoreCandidates('warmup', norm, lexical.gramSequence(norm), index.candidates(norm));
  }

  const collectTimes = [];
  const scoreTimes = [];
  const candidateCounts = [];
  const slowest = [];

  for (const query of queries) {
    const norm = lexical.normalize(query);
    let t0 = process.hrtime.bigint();
    const ids = index.candidates(norm);
    let t1 = process.hrtime.bigint();
    const qSeq = lexical.gramSequence(norm);
    const scored = index.scoreCandidates(String(query).toLowerCase(), norm, qSeq, ids);
    let t2 = process.hrtime.bigint();

    const collectMs = Number(t1 - t0) / 1e6;
    const scoreMs = Number(t2 - t1) / 1e6;
    collectTimes.push(collectMs);
    scoreTimes.push(scoreMs);
    candidateCounts.push(ids.length);
    slowest.push({ query, collectMs: +collectMs.toFixed(3), scoreMs: +scoreMs.toFixed(3) });
    void scored;
  }

  collectTimes.sort((a, b) => a - b);
  scoreTimes.sort((a, b) => a - b);
  candidateCounts.sort((a, b) => a - b);
  slowest.sort((a, b) => b.collectMs - a.collectMs);

  console.log(
    JSON.stringify({
      bench: 'lexical-index',
      scenarios: args.scenarios,
      segments: index.segmentInfo().length,
      buildMs,
      queries: queries.length,
      collectMs: {
        p50: +pct(collectTimes, 50).toFixed(3),
        p95: +pct(collectTimes, 95).toFixed(3),
        max: +collectTimes[collectTimes.length - 1].toFixed(3),
      },
      scoreMs: {
        p50: +pct(scoreTimes, 50).toFixed(3),
        p95: +pct(scoreTimes, 95).toFixed(3),
        max: +scoreTimes[scoreTimes.length - 1].toFixed(3),
      },
      totalMs: {
        p50: +(pct(collectTimes, 50) + pct(scoreTimes, 50)).toFixed(3),
        p95: +(pct(collectTimes, 95) + pct(scoreTimes, 95)).toFixed(3),
      },
      candidates: {
        p50: pct(candidateCounts, 50),
        p95: pct(candidateCounts, 95),
        max: candidateCounts[candidateCounts.length - 1],
      },
      rssMB: Math.round(process.memoryUsage().rss / 1048576),
      slowestCollect: slowest.slice(0, 3),
    })
  );
})().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
