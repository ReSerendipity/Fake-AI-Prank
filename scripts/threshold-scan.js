'use strict';

/**
 * T6 阈值复校工具：在给定语料上先算出每条用例的「词法最佳分 + 语义最佳余弦」，
 * 再对 threshold / ceiling / floor 做网格扫描，找出使 tune 全通过、
 * 且正负样本余弦间隔最大的参数组合。
 *
 * 用法：
 *   node scripts/threshold-scan.js [--mode chat|agent|both] [--extra-cases file.json]
 *
 * 输出 ASCII JSON（中文提示走 stderr），避免 CJK 控制台乱码。
 */

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function parseArgs(argv) {
  const args = { cmd: argv[2] || 'scan' };
  for (let i = 3; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    const value = argv[++i];
    if (value === undefined) break;
    args[key] = value;
  }
  return args;
}

async function collect(mode, cases) {
  const engine = require(path.join(ROOT, 'server', 'engine.js'));
  const semantic = require(path.join(ROOT, 'server', 'semantic.js'));
  const embedder = require(path.join(ROOT, 'server', 'embedder.js'));

  const rows = [];
  for (const [expect, query] of cases) {
    const bestLexical = engine.bestLexical(query, mode);
    const [vector] = await embedder.embed([query]);
    const scores = semantic.score(mode, vector);
    let bestSemantic = { id: '-', cosine: 0 };
    for (const [id, cosine] of scores) {
      if (cosine > bestSemantic.cosine) bestSemantic = { id, cosine };
    }
    rows.push({ expect, query, lexical: bestLexical, semantic: bestSemantic });
    process.stderr.write('.');
  }
  process.stderr.write('\n');
  return rows;
}

function evaluate(rows, options, sem, mapFn) {
  let hit = 0;
  let falsePositive = 0;
  const misses = [];
  for (const row of rows) {
    // 直接复用线上 mapCosine，保证与匹配决策语义完全一致
    const mapped = mapFn(row.semantic.cosine, sem);
    const literal = row.lexical.score >= 0.72;
    const decided = literal || mapped <= row.lexical.score ? row.lexical.id : row.semantic.id;
    const ok = row.expect === null ? mapped <= 0 && !literal : decided === row.expect;
    if (!ok) misses.push(row);
    if (ok) hit += 1;
    if (row.expect === null && mapped > 0 && !literal) falsePositive += 1;
  }
  return { hit, total: rows.length, falsePositive, misses };
}

function gridScan(rows, baseOptions, mapFn) {
  const thresholds = [0.66, 0.68, 0.7, 0.72, 0.74];
  const ceilings = [0.74, 0.76, 0.8, 0.84];
  const floors = [0.5, 0.56, 0.62];
  const results = [];
  for (const threshold of thresholds) {
    for (const ceiling of ceilings) {
      if (ceiling <= threshold) continue;
      for (const floor of floors) {
        const sem = { ...baseOptions, threshold, ceiling, floor };
        const ev = evaluate(rows, { floor }, sem, mapFn);
        results.push({
          threshold,
          ceiling,
          floor,
          hit: ev.hit,
          total: ev.total,
          miss: ev.total - ev.hit,
          falsePositive: ev.falsePositive,
        });
      }
    }
  }
  results.sort((a, b) => (b.hit - a.hit) || (a.falsePositive - b.falsePositive) || (b.ceiling - a.ceiling));
  return results;
}

(async () => {
  const args = parseArgs(process.argv);
  const mode = args.mode === 'agent' ? 'agent' : args.mode === 'chat' ? 'chat' : 'both';
  const { CHAT_CASES_ALL, AGENT_CASES_ALL } = require(path.join(ROOT, 'scripts', 'tune.js'));

  let extra = [];
  if (args['extra-cases']) {
    extra = JSON.parse(fs.readFileSync(args['extra-cases'], 'utf8'));
    if (!Array.isArray(extra)) throw new Error('extra-cases 必须是数组');
  }

  const engine = require(path.join(ROOT, 'server', 'engine.js'));
  const ready = await engine.initMatcher();
  if (!ready) {
    console.log(JSON.stringify({ scan: 'disabled', reason: 'semantic index not ready' }));
    process.exit(1);
  }
  const info = engine.getMatcherInfo();
  const baseOptions = engine.semanticOptions();

  const modes = mode === 'both' ? ['chat', 'agent'] : [mode];
  const out = { scan: 'threshold', model: info.embedder && info.embedder.model, dim: info.embedder && info.embedder.dim, triggers: info.triggers, modes: {} };

  for (const m of modes) {
    const cases = (m === 'chat' ? CHAT_CASES_ALL : AGENT_CASES_ALL).concat(extra);
    process.stderr.write('[' + m + '] scoring ' + cases.length + ' cases\n');
    const rows = await collect(m, cases);
    const positives = rows.filter((r) => r.expect !== null && r.lexical.score < 0.72);
    const negatives = rows.filter((r) => r.expect === null);
    const minHitCosine = positives.reduce((min, r) => Math.min(min, r.semantic.cosine), Infinity);
    const maxRejectCosine = negatives.reduce((max, r) => Math.max(max, r.semantic.cosine), -Infinity);
    const grids = gridScan(rows, baseOptions, engine.mapCosine);
    out.modes[m] = {
      cases: cases.length,
      current: evaluate(rows, { floor: baseOptions.floor }, baseOptions, engine.mapCosine),
      minHitCosine: +minHitCosine.toFixed(6),
      maxRejectCosine: +maxRejectCosine.toFixed(6),
      safetyMargin: +(minHitCosine - maxRejectCosine).toFixed(6),
      top: grids.slice(0, 8),
    };
    console.error('');
  }

  console.log(JSON.stringify(out));
  // ONNX/索引句柄可能让事件循环不自动退出，显式结束避免脚本挂住。
  process.exit(0);
})().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
