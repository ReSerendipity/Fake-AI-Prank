'use strict';

/**
 * T2 批次自检：数据文件在入库前必须通过的三项检查。
 *
 * 用法：
 *   node scripts/data-batch-check.js data/chat/gen-生活效率-1.js [--sample 200] [--threshold 0.8]
 *
 * 检查项（对应 scale-million.md 4.4 / T2 验收）：
 *  1. errors=0：条目 id 唯一；trigger 相对既有语料与批内均唯一（复用 data-check 的口径）；
 *  2. 近似重复率：批内 & 与既有语料抽样的文本两两 bigram Jaccard ≥ threshold 的比例 < 1%；
 *  3. self-hit ≥95%：抽样剧本的一条 trigger/example 作为查询，词法链路 top-1 命中自己。
 *
 * 输出单行 JSON；任一项不达标 exit 1。
 */

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const lexical = require(path.join(ROOT, 'server', 'lexical-index.js'));

function parseArgs(argv) {
  const args = { files: [], sample: 200, threshold: 0.8, seed: 7, dupCap: 1500 };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'sample') args.sample = Number(argv[++i]);
    else if (key === 'threshold') args.threshold = Number(argv[++i]);
    else if (key === 'seed') args.seed = Number(argv[++i]);
    else if (key === 'dup-cap') args.dupCap = Number(argv[++i]);
    else if (!argv[i].startsWith('--')) args.files.push(argv[i]);
  }
  return args;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeText(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function bigrams(norm) {
  const chars = Array.from(norm);
  const out = [];
  for (let i = 0; i < chars.length - 1; i += 1) {
    out.push(chars[i] + chars[i + 1]);
  }
  return out;
}

function jaccard(a, b) {
  if (a.length === 0 && b.length === 0) return 1;
  const map = new Map();
  for (const g of a) map.set(g, (map.get(g) || 0) + 1);
  let inter = 0;
  for (const g of b) {
    const c = map.get(g);
    if (c > 0) {
      inter += 1;
      map.set(g, c - 1);
    }
  }
  const union = a.length + b.length - inter;
  return union === 0 ? 0 : inter / union;
}

function loadBatch(file) {
  const full = path.isAbsolute(file) ? file : path.join(ROOT, file);
  delete require.cache[require.resolve(full)];
  const list = require(full);
  if (!Array.isArray(list)) throw new Error('批次文件没有导出数组: ' + full);
  return { full, list };
}

/** 展开紧凑行（与 load-dir.expandEntry 等价，只取需要的字段）。 */
function expandLite(item) {
  if (!Array.isArray(item)) return item;
  return {
    id: item[0],
    title: item[1],
    triggers: item[2] || [],
    examples: item[3] || [],
    reasoning: item[4],
    answer: item[5],
    variants: item[6] || [],
    weight: item[7] == null ? 1 : item[7],
    toolCalls: item[8] || [],
    files: item[9] || [],
  };
}

// 分块 push：语料增大后单次展开可能触发 Maximum call stack size exceeded
// （2026-12-22 第 114 批实测）。
function pushChunks(out, list) {
  const CHUNK = 500;
  for (let i = 0; i < list.length; i += CHUNK) out.push(...list.slice(i, i + CHUNK));
}

function existingCorpus(mode, excludeFiles) {
  const excluded = new Set((excludeFiles || []).map((f) => path.resolve(f)));
  const entries = [];
  for (const file of ['chat.js', 'agent.js']) {
    delete require.cache[require.resolve(path.join(ROOT, 'data', file))];
    pushChunks(entries, require(path.join(ROOT, 'data', file)));
  }
  // data/chat/ 下已有的生成批次也要算进既有语料（排除正在被检查的文件本身）
  if (mode !== 'agent') {
    const dir = path.join(ROOT, 'data', 'chat');
    let files = [];
    try {
      files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
    } catch (err) {
      files = [];
    }
    for (const file of files) {
      const full = path.resolve(path.join(dir, file));
      if (excluded.has(full)) continue;
      delete require.cache[require.resolve(full)];
      const list = require(full);
      if (Array.isArray(list)) pushChunks(entries, list);
    }
  }
  return entries.map(expandLite);
}

function checkUniques(batchRows, existing) {
  const ids = new Set();
  const triggers = new Set();
  const errors = [];
  for (const entry of existing) {
    for (const t of [].concat(entry.triggers || [], entry.examples || [])) triggers.add(normalizeText(t));
  }
  for (const row of batchRows) {
    const entry = expandLite(row);
    if (!entry.id) errors.push({ type: 'missing-id', entry });
    if (ids.has(entry.id)) errors.push({ type: 'duplicate-id', id: entry.id });
    ids.add(entry.id);
    for (const t of [].concat(entry.triggers || [])) {
      const norm = normalizeText(t);
      if (!norm) continue;
      if (triggers.has(norm)) errors.push({ type: 'duplicate-trigger', id: entry.id, trigger: String(t).slice(0, 30) });
      triggers.add(norm);
    }
  }
  return { errors, ids: ids.size };
}

function sample(list, cap, rand) {
  if (list.length <= cap) return list.slice();
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy.slice(0, cap);
}

function duplicateStats(batchRows, existing, rand, cap, nearThreshold) {
  const batchTexts = [];
  for (const row of batchRows) {
    const entry = expandLite(row);
    for (const t of [].concat(entry.triggers || [], entry.examples || [])) {
      const norm = normalizeText(t);
      if (norm) batchTexts.push({ id: entry.id, text: norm, grams: bigrams(norm) });
    }
  }
  const pool = [];
  for (const entry of existing) {
    for (const t of [].concat(entry.triggers || [], entry.examples || [])) {
      const norm = normalizeText(t);
      if (norm) pool.push({ id: entry.id, text: norm, grams: bigrams(norm) });
    }
  }

  // 批内 + 与既有语料抽样，两两比对（抽样规模上限 cap，保证可复现且耗时可控）
  const a = sample(batchTexts, cap, rand);
  const b = sample(pool, cap, rand);

  let pairCount = 0;
  let near = 0;
  const seen = new Set();
  let exact = 0;
  for (const item of batchTexts) {
    if (seen.has(item.text)) exact += 1;
    seen.add(item.text);
  }

  const worst = { score: 0 };
  const compare = (x, y) => {
    pairCount += 1;
    const score = jaccard(x.grams, y.grams);
    if (score >= nearThreshold) {
      near += 1;
      if (score > worst.score) {
        worst.score = +score.toFixed(4);
        worst.a = x.text.slice(0, 30);
        worst.b = y.text.slice(0, 30);
      }
    }
  };
  for (let i = 0; i < a.length; i += 1) {
    for (let j = i + 1; j < a.length; j += 1) compare(a[i], a[j]);
    for (let j = 0; j < b.length; j += 1) compare(a[i], b[j]);
  }

  return {
    sampleCap: cap,
    batchTexts: batchTexts.length,
    existingSampled: b.length,
    pairs: pairCount,
    exactDuplicates: exact,
    nearDuplicates: near,
    nearRate: pairCount ? +(near / pairCount).toFixed(6) : 0,
    worst,
  };
}

function selfHit(batchRows, existing, sample, rand) {
  const combined = existing.concat(batchRows.map(expandLite));
  const index = lexical.createIndex();
  index.append(combined);

  const pool = [];
  for (let i = 0; i < batchRows.length; i += 1) {
    const entry = expandLite(batchRows[i]);
    for (const t of [].concat(entry.triggers || [], entry.examples || [])) {
      const text = String(t == null ? '' : t).trim();
      if (text) pool.push({ owner: existing.length + i, text });
    }
  }
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  const picked = pool.slice(0, sample);

  let passed = 0;
  const misses = [];
  for (const item of picked) {
    const norm = lexical.normalize(item.text);
    if (!norm) continue;
    const ids = index.candidates(norm);
    const scored = index.scoreCandidates(item.text.toLowerCase(), norm, lexical.gramSequence(norm), ids);
    const top = scored[0];
    if (top && top.index === item.owner) passed += 1;
    else if (misses.length < 20) {
      misses.push({ expected: combined[item.owner].id, got: top ? combined[top.index].id : null, text: item.text.slice(0, 30) });
    }
  }
  return { sampled: picked.length, passed, rate: picked.length ? +(passed / picked.length).toFixed(4) : 0, misses };
}

(function run() {
  const args = parseArgs(process.argv);
  if (args.files.length === 0) {
    console.error('用法: node scripts/data-batch-check.js <batch.js> [--sample 200] [--threshold 0.8]');
    process.exit(2);
  }
  const rand = mulberry32(args.seed);
  const checkedFiles = args.files.map((f) => path.isAbsolute(f) ? f : path.join(ROOT, f));
  const existingChat = existingCorpus('chat', checkedFiles);

  let allRows = [];
  const files = [];
  for (const file of args.files) {
    const loaded = loadBatch(file);
    files.push(loaded.full);
    allRows = allRows.concat(loaded.list);
  }

  const uniqueness = checkUniques(allRows, existingChat);
  const duplicates = duplicateStats(allRows, existingChat, rand, args.dupCap, args.threshold);
  const hit = selfHit(allRows, existingChat, args.sample, rand);

  const ok =
    uniqueness.errors.length === 0 &&
    duplicates.nearRate < 0.01 &&
    hit.rate >= 0.95;

  console.log(JSON.stringify({
    files,
    rows: allRows.length,
    checks: {
      unique: { ok: uniqueness.errors.length === 0, errors: uniqueness.errors.length, samples: uniqueness.errors.slice(0, 10) },
      duplicates: { ok: duplicates.nearRate < 0.01, nearRate: duplicates.nearRate, nearDuplicates: duplicates.nearDuplicates, exactDuplicates: duplicates.exactDuplicates, pairs: duplicates.pairs, worst: duplicates.worst },
      selfHit: { ok: hit.rate >= 0.95, rate: hit.rate, sampled: hit.sampled, misses: hit.misses.slice(0, 10) },
    },
    ok,
  }));
  process.exitCode = ok ? 0 : 1;
})();
