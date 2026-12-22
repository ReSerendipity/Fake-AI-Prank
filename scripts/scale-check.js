'use strict';

/**
 * T1 规模模式对照：场景数超过 EXACT_SCENARIO_LIMIT 后，截断式候选收集相对「精确并集」
 * 的 top-1 一致率。用于量化 T1 风险条款（bigram 命中率截断）的代价。
 *
 * 用法：node scripts/scale-check.js [--mode chat] [--copies 4] [--queries 500]
 */

const path = require('path');
const ROOT = path.join(__dirname, '..');
const engine = require(path.join(ROOT, 'server', 'engine.js'));
const lexical = require(path.join(ROOT, 'server', 'lexical-index.js'));

function parseArgs(argv) {
  const args = { mode: 'chat', copies: 4, queries: 500 };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'mode') args.mode = argv[++i];
    else if (key === 'copies') args.copies = Number(argv[++i]);
    else if (key === 'queries') args.queries = Number(argv[++i]);
  }
  return args;
}

function replicated(mode, copies) {
  const base = engine.getScenarios(mode);
  const out = [];
  for (let c = 0; c < copies; c += 1) {
    for (const scenario of base) {
      out.push({
        id: scenario.id + '-c' + c,
        title: scenario.title,
        triggers: scenario.triggers || [],
        examples: scenario.examples || [],
        weight: scenario.weight,
      });
    }
  }
  return out;
}

function sampleQueries(mode, limit) {
  const scenarios = engine.getScenarios(mode);
  const queries = [];
  for (const scenario of scenarios) {
    for (const t of scenario.triggers || []) queries.push(String(t));
    for (const t of scenario.examples || []) queries.push(String(t));
  }
  // 均匀抽样，保证可复现
  const step = Math.max(1, Math.floor(queries.length / limit));
  const out = [];
  for (let i = 0; i < queries.length && out.length < limit; i += step) out.push(queries[i]);
  return out;
}

(async () => {
  const args = parseArgs(process.argv);
  const corpus = replicated(args.mode, args.copies);
  const index = lexical.createIndex();
  index.append(corpus);

  const queries = sampleQueries(args.mode, args.queries);
  let same = 0;
  let scoreDiffSum = 0;
  let worst = null;

  for (const query of queries) {
    const norm = lexical.normalize(query);
    if (!norm) continue;
    const qSeq = lexical.gramSequence(norm);
    const rawLower = String(query).toLowerCase();

    const exactIds = index.candidates(norm, {
      cap: Number.MAX_SAFE_INTEGER,
      bucketBudget: Number.MAX_SAFE_INTEGER,
      maxBucket: Number.MAX_SAFE_INTEGER,
    });
    const exact = index.scoreCandidates(rawLower, norm, qSeq, exactIds);

    const truncatedIds = index.candidates(norm);
    const truncated = index.scoreCandidates(rawLower, norm, qSeq, truncatedIds);

    const a = exact[0] || { index: -1, score: 0 };
    const b = truncated[0] || { index: -1, score: 0 };
    const sameId = a.index === b.index && Math.abs(a.score - b.score) < 1e-12;
    if (sameId) same += 1;
    const diff = Math.abs(a.score - b.score);
    scoreDiffSum += diff;
    if (!worst || diff > worst.diff) {
      worst = { query, diff, exactScore: a.score, truncatedScore: b.score, candidates: truncatedIds.length };
    }
  }

  console.log(JSON.stringify({
    mode: args.mode,
    scenarios: corpus.length,
    queries: queries.length,
    top1Same: same,
    top1Rate: +(same / queries.length).toFixed(4),
    meanAbsScoreDiff: +(scoreDiffSum / queries.length).toFixed(6),
    worst: worst ? { query: worst.query.slice(0, 40), diff: +worst.diff.toFixed(6), exactScore: worst.exactScore, truncatedScore: worst.truncatedScore } : null,
    limits: {
      exactScenarioLimit: lexical.exactScenarioLimit(),
      cap: lexical.defaultCap(),
      bucketBudget: lexical.defaultBucketBudget(),
      maxBucket: lexical.defaultMaxBucket(),
    },
  }));
})().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
