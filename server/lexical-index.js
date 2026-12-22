'use strict';

/**
 * T1 词法索引：把「全表扫描所有场景」换成「bigram 倒排收集候选 + 候选精排」。
 *
 * 正确性红线：一个场景只有在「某个 trigger 与查询共享至少一个 bigram」时才可能拿到
 * substring/dice 分数（substring 命中必然共享 bigram；dice>0 也必然共享 bigram）。
 * 因此用 bigram 倒排筛出的候选集，是旧全表扫描结果的超集；再对候选跑与旧版完全
 * 相同的打分公式，得到的分数与旧实现一致。
 *
 * 结构支持增量：每次新增数据作为一个 segment 追加，旧 segment 不动（配合 T5）。
 * 候选收集用「标记数组 + 按全局下标升序输出」，保证同分排序与旧实现一致。
 */

const GRAM_BASE = 0x200000; // 2^21 > 最大码点 0x110000，两个码点打包成一个无冲突整数
const CJK_RE = /[\u3400-\u9fff]/;

/**
 * 候选收集的兜底参数（T1 风险条款授权「先按 bigram 命中率截断」）：
 * - CAP：单次查询最多参与精排的场景数；
 * - BUCKET_BUDGET：标记阶段最多遍历的倒排条目数，超出后只使用最稀有的一部分 bigram；
 * - MAX_BUCKET：单个 bigram 桶的上限，超过它的超高频桶不参与标记。
 * 仅在场景数超过 EXACT_SCENARIO_LIMIT（目标千万级文本规模）时生效；常规规模下走精确并集，
 * 保证与旧全表扫描的候选集合完全一致。
 */
const EXACT_SCENARIO_LIMIT = Number(process.env.NOVA_LEXICAL_EXACT_LIMIT || 20000);
const DEFAULT_CAP = Number(process.env.NOVA_LEXICAL_CAP || 2000);
const DEFAULT_BUCKET_BUDGET = Number(process.env.NOVA_LEXICAL_BUCKET_BUDGET || 4000);
const DEFAULT_MAX_BUCKET = Number(process.env.NOVA_LEXICAL_MAX_BUCKET || 6000);

function gramKey(a, b) {
  return a * GRAM_BASE + b;
}

/**
 * 归一化文本的 bigram 键序列（升序、含重复），与 engine.bigrams 语义一一对应。
 * 用 Float64Array：码点最大 0x110000，两个码点打包后约 2^42，超出 32 位整数，
 * 必须用 64 位容器，否则会因截断产生大量冲突。
 */
function gramSequence(normText) {
  const chars = Array.from(normText);
  if (chars.length === 0) return new Float64Array(0);
  if (chars.length === 1) {
    const out = new Float64Array(1);
    out[0] = gramKey(chars[0].codePointAt(0), 0);
    return out;
  }
  const out = new Float64Array(chars.length - 1);
  for (let i = 0; i < chars.length - 1; i += 1) {
    out[i] = gramKey(chars[i].codePointAt(0), chars[i + 1].codePointAt(0));
  }
  out.sort();
  return out;
}

function uniqueSorted(sequence) {
  if (sequence.length === 0) return new Float64Array(0);
  const out = [];
  let prev = sequence[0];
  out.push(prev);
  for (let i = 1; i < sequence.length; i += 1) {
    if (sequence[i] !== prev) {
      out.push(sequence[i]);
      prev = sequence[i];
    }
  }
  return Float64Array.from(out);
}

/** 两个升序序列的多重集交集大小。 */
function intersectionCount(a, b) {
  let i = 0;
  let j = 0;
  let count = 0;
  while (i < a.length && j < b.length) {
    const x = a[i];
    const y = b[j];
    if (x === y) {
      count += 1;
      i += 1;
      j += 1;
    } else if (x < y) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return count;
}

function normalize(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function latinBoundary(haystack, needle) {
  const index = haystack.indexOf(needle);
  if (index === -1) return false;
  const before = index > 0 ? haystack[index - 1] : ' ';
  const after = index + needle.length < haystack.length ? haystack[index + needle.length] : ' ';
  return !/[a-z0-9]/i.test(before) && !/[a-z0-9]/i.test(after);
}

function substringScoreNorm(qNorm, tNorm, rawQueryLower, rawTriggerLower, hasCJK) {
  if (!qNorm || !tNorm) return 0;
  if (qNorm === tNorm) return 1;
  if (!qNorm.includes(tNorm)) return 0;

  if (hasCJK) {
    if (tNorm.length < 2) return 0;
  } else {
    if (tNorm.length < 4) return 0;
    if (!latinBoundary(rawQueryLower, rawTriggerLower)) return 0;
  }

  const coverage = tNorm.length / qNorm.length;
  return 0.72 + 0.25 * coverage;
}

function createIndex() {
  /** @type {Array<{raw:string[],norm:string[],grams:Int32Array[]}>} */
  const scenarios = [];
  /** @type {Array<{start:number,end:number,postings:Map<number,Int32Array>}>} */
  const segments = [];
  let stamp = new Int32Array(0);
  let hits = new Int32Array(0);
  let buffer = new Int32Array(0);
  let generation = 0;

  function ensureArrays() {
    if (stamp.length < scenarios.length) {
      stamp = new Int32Array(scenarios.length);
      hits = new Int32Array(scenarios.length);
      // 定长 typed buffer 收集候选：向普通 Array push 在几十万量级会退化成字典模式。
      buffer = new Int32Array(scenarios.length);
    }
  }

  function append(batch) {
    const start = scenarios.length;
    const buckets = new Map();

    for (const scenario of batch) {
      const index = scenarios.length;
      const rawList = [];
      const normList = [];
      const gramList = [];
      const lowerList = [];
      const cjkList = [];
      for (const raw of scenario.triggers || []) {
        const rawText = String(raw == null ? '' : raw);
        const norm = normalize(rawText);
        if (!norm) continue;
        const grams = gramSequence(norm);
        rawList.push(rawText);
        normList.push(norm);
        gramList.push(grams);
        lowerList.push(rawText.toLowerCase());
        cjkList.push(CJK_RE.test(norm));
        for (const key of uniqueSorted(grams)) {
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = [];
            buckets.set(key, bucket);
          }
          bucket.push(index);
        }
      }
      scenarios.push({ raw: rawList, norm: normList, grams: gramList, lower: lowerList, cjk: cjkList });
    }

    const postings = new Map();
    for (const [key, list] of buckets) {
      const ids = Int32Array.from(list);
      ids.sort();
      postings.set(key, ids);
    }

    segments.push({ start, end: scenarios.length, postings });
    ensureArrays();
    return { start, end: scenarios.length, scenarios: scenarios.length - start };
  }

  /**
   * 候选收集：返回与查询共享 bigram 的场景下标（升序、去重）。
   *
   * 两级控制（不改变常规规模下的结果）：
   * 1) 只使用最稀有的一部分查询 bigram 做倒排标记，累计遍历量受 BUCKET_BUDGET 限制；
   * 2) 若候选仍多于 CAP，按命中的 bigram 个数降序保留前 CAP，再恢复下标升序。
   *
   * @param {string} normQuery 归一化查询
   * @param {{cap?:number, bucketBudget?:number}} [options]
   */
  function candidates(normQuery, options) {
    if (!normQuery) return [];
    const opts = options || {};
    // 常规规模（当前线上语料）走精确并集；目标规模下才启用预算与截断。
    const exact = scenarios.length <= EXACT_SCENARIO_LIMIT;
    const cap = exact ? Number.MAX_SAFE_INTEGER : (opts.cap == null ? DEFAULT_CAP : opts.cap);
    const bucketBudget = exact
      ? Number.MAX_SAFE_INTEGER
      : (opts.bucketBudget == null ? DEFAULT_BUCKET_BUDGET : opts.bucketBudget);
    const maxBucket = exact
      ? Number.MAX_SAFE_INTEGER
      : (opts.maxBucket == null ? DEFAULT_MAX_BUCKET : opts.maxBucket);

    ensureArrays();
    generation += 1;
    const qUnique = uniqueSorted(gramSequence(normQuery));

    // 按倒排桶大小升序取 bigram：稀有桶先标记，累计不超过预算；
    // 超过 MAX_BUCKET 的超大桶直接丢弃（至少保留一个桶，避候候选为空）。
    const ranked = [];
    for (let i = 0; i < qUnique.length; i += 1) {
      ranked.push([postingSize(qUnique[i]), qUnique[i]]);
    }
    ranked.sort((a, b) => a[0] - b[0]);
    const chosen = [];
    let budget = 0;
    for (let i = 0; i < ranked.length; i += 1) {
      const size = ranked[i][0];
      if (size > maxBucket && chosen.length > 0) continue;
      if (chosen.length > 0 && budget + size > bucketBudget) break;
      chosen.push(ranked[i][1]);
      budget += size;
    }

    const st = stamp;
    const ht = hits;
    const buf = buffer;
    const gen = generation;
    let count = 0;
    for (let s = 0; s < segments.length; s += 1) {
      const postings = segments[s].postings;
      for (let c = 0; c < chosen.length; c += 1) {
        const ids = postings.get(chosen[c]);
        if (!ids) continue;
        for (let k = 0; k < ids.length; k += 1) {
          const id = ids[k];
          if (st[id] !== gen) {
            st[id] = gen;
            ht[id] = 1;
            buf[count] = id;
            count += 1;
          } else {
            ht[id] += 1;
          }
        }
      }
    }

    if (count <= cap) {
      // 必须按全局下标升序返回：旧全表扫描按场景顺序入列，同分时取最先出现的场景，
      // 依赖稳定排序；倒排标记顺序是乱的，这里补一次排序。
      const out = buf.slice(0, count);
      out.sort();
      return out;
    }

    // 命中 bigram 数降序保留前 cap：计数排序（同命中数按下标升序，保持确定性）。
    // 只分配 cap 规模的输出，避免在百万级 count 上分配大数组触发 GC 抖动。
    const maxHit = chosen.length;
    const counts = new Int32Array(maxHit + 1);
    for (let i = 0; i < count; i += 1) counts[ht[buf[i]]] += 1;

    let need = cap;
    let threshold = 1;
    for (let h = maxHit; h >= 1; h -= 1) {
      need -= counts[h];
      threshold = h;
      if (need <= 0) break;
    }

    const kept = [];
    for (let i = 0; i < count && kept.length < cap; i += 1) {
      const id = buf[i];
      if (ht[id] >= threshold) kept.push(id);
    }
    if (kept.length > cap) kept.length = cap;
    kept.sort((a, b) => a - b);
    return kept;
  }

  /**
   * 对候选场景逐一打分（公式与旧 scoreScenario 完全一致），返回降序数组。
   * @param {string} rawQueryLower 小写原始查询
   * @param {string} qNorm 归一化查询
   * @param {Float64Array} qSeq 归一化查询的 bigram 多重集（升序）
   * @param {Int32Array|number[]} ids 候选场景下标（升序）
   */
  function scoreCandidates(rawQueryLower, qNorm, qSeq, ids) {
    const scored = [];
    const qLen = qSeq.length;
    for (let n = 0; n < ids.length; n += 1) {
      const scenario = scenarios[ids[n]];
      let best = 0;
      const normList = scenario.norm;
      const gramList = scenario.grams;
      const lowerList = scenario.lower;
      const cjkList = scenario.cjk;

      for (let k = 0; k < normList.length; k += 1) {
        const grams = gramList[k];
        const gLen = grams.length;
        if (gLen === 0 || qLen === 0) continue;

        // 内联多重集交集：交为 0 时 substring 也不可能命中。
        let i = 0;
        let j = 0;
        let inter = 0;
        while (i < qLen && j < gLen) {
          const x = qSeq[i];
          const y = grams[j];
          if (x === y) {
            inter += 1;
            i += 1;
            j += 1;
          } else if (x < y) {
            i += 1;
          } else {
            j += 1;
          }
        }
        if (inter === 0) continue;

        const t = normList[k];
        let substring = 0;
        if (qNorm === t) {
          substring = 1;
        } else if (qNorm.length >= t.length && qNorm.includes(t)) {
          if (cjkList[k]) {
            if (t.length >= 2) substring = 0.72 + 0.25 * (t.length / qNorm.length);
          } else if (t.length >= 4 && latinBoundary(rawQueryLower, lowerList[k])) {
            substring = 0.72 + 0.25 * (t.length / qNorm.length);
          }
        }

        const dice = ((2 * inter) / (qLen + gLen)) * 0.92;
        const score = substring > dice ? substring : dice;
        if (score > best) best = score;
      }

      if (best > 0) scored.push({ index: ids[n], score: best });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored;
  }

  function get(index) {
    return scenarios[index] || null;
  }

  function size() {
    return scenarios.length;
  }

  function segmentInfo() {
    return segments.map((segment) => ({
      start: segment.start,
      end: segment.end,
      postingKeys: segment.postings.size,
    }));
  }

  /** 某个 bigram 键命中的场景总数（跨 segment 求和），供候选数直方图监控用。 */
  function postingSize(key) {
    let total = 0;
    for (const segment of segments) {
      const ids = segment.postings.get(key);
      if (ids) total += ids.length;
    }
    return total;
  }

  return { append, candidates, scoreCandidates, get, size, segmentInfo, postingSize };
}

module.exports = {
  createIndex,
  normalize,
  gramSequence,
  uniqueSorted,
  intersectionCount,
  substringScoreNorm,
  exactScenarioLimit: () => EXACT_SCENARIO_LIMIT,
  defaultCap: () => DEFAULT_CAP,
  defaultBucketBudget: () => DEFAULT_BUCKET_BUDGET,
  defaultMaxBucket: () => DEFAULT_MAX_BUCKET,
};
