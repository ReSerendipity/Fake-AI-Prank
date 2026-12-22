'use strict';

const path = require('path');
const embedder = require('./embedder');
const semantic = require('./semantic');
const lexicalIndex = require('./lexical-index');

const DATA_DIR = path.join(__dirname, '..', 'data');

// 触发词被直接包含时 substringScore 至少是这个值。
// 达到这个分数说明有字面命中，不需要再跑向量模型。
const LITERAL_HIT = 0.72;
// 语义分数映射到关键词分数区间时用的上限，略低于 Dice 的理论上限 0.92
const SEMANTIC_CEILING_SCORE = 0.92;

function loadModule(name, fallback) {
  const full = path.join(DATA_DIR, name);
  try {
    delete require.cache[require.resolve(full)];
    return require(full);
  } catch (err) {
    console.error('[data] 加载 ' + name + ' 失败: ' + err.message);
    return fallback;
  }
}

let config = loadModule('config.js', {});
let chatScenarios = loadModule('chat.js', []);
let agentScenarios = loadModule('agent.js', []);

// T1：词法倒排索引（按模式各一份）。语义索引重建代价高，词法索引重建很便宜。
let lexical = { chat: lexicalIndex.createIndex(), agent: lexicalIndex.createIndex() };
let lexicalBuiltAt = 0;
rebuildLexicalGuard();

// 首次载入数据后立刻建词法索引；后续由 reloadData() 重建。
function rebuildLexicalGuard() {
  if (lexical.chat.size() === 0 && lexical.agent.size() === 0) rebuildLexical();
}

function getConfig() {
  return config;
}

function getScenarios(mode) {
  return mode === 'agent' ? agentScenarios : chatScenarios;
}

function listScenarios(mode) {
  return getScenarios(mode).map((scenario) => ({
    id: scenario.id,
    title: scenario.title || scenario.id,
    triggers: scenario.triggers || [],
    weight: scenario.weight || 1,
  }));
}

function getScenario(mode, id) {
  return getScenarios(mode).find((scenario) => scenario.id === id) || null;
}

function rebuildLexical() {
  const started = Date.now();
  lexical = {
    chat: lexicalIndex.createIndex(),
    agent: lexicalIndex.createIndex(),
  };
  lexical.chat.append(chatScenarios);
  lexical.agent.append(agentScenarios);
  lexicalBuiltAt = Date.now();
  return {
    chat: lexical.chat.size(),
    agent: lexical.agent.size(),
    elapsedMs: lexicalBuiltAt - started,
  };
}

function getLexical(mode) {
  return lexical[mode === 'agent' ? 'agent' : 'chat'];
}

function reloadData() {
  config = loadModule('config.js', config);
  chatScenarios = loadModule('chat.js', chatScenarios);
  agentScenarios = loadModule('agent.js', agentScenarios);
  rebuildLexical();

  // 剧本变了，语义索引要在后台重建；重建完成前继续用旧索引，不影响请求。
  semantic.rebuild(scenarioMap()).catch(() => {});

  return {
    chat: chatScenarios.length,
    agent: agentScenarios.length,
    updatedAt: Date.now(),
  };
}

function scenarioMap() {
  return { chat: chatScenarios, agent: agentScenarios };
}

/**
 * 启动时调用：加载本地向量模型并预计算所有触发词向量。
 * 模型缺失或加载失败时返回 false，匹配会退化成纯关键词模式。
 */
async function initMatcher() {
  if (!semanticOptions().enabled) return false;
  return semantic.rebuild(scenarioMap());
}

function getMatcherInfo() {
  return semantic.info();
}

/**
 * 归一化：只保留字母和数字，去掉空格和标点。
 * 中文会被保留，英文会转小写。
 */
function normalize(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function bigrams(value) {
  const chars = Array.from(value);
  if (chars.length === 0) return [];
  if (chars.length === 1) return [chars[0]];
  const out = [];
  for (let i = 0; i < chars.length - 1; i += 1) {
    out.push(chars[i] + chars[i + 1]);
  }
  return out;
}

function diceCoefficient(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const left = bigrams(a);
  const right = bigrams(b);
  if (left.length === 0 || right.length === 0) return 0;

  const counts = new Map();
  for (const gram of left) {
    counts.set(gram, (counts.get(gram) || 0) + 1);
  }

  let intersection = 0;
  for (const gram of right) {
    const count = counts.get(gram) || 0;
    if (count > 0) {
      intersection += 1;
      counts.set(gram, count - 1);
    }
  }

  return (2 * intersection) / (left.length + right.length);
}

function latinBoundary(haystack, needle) {
  const index = haystack.indexOf(needle);
  if (index === -1) return false;
  const before = index > 0 ? haystack[index - 1] : ' ';
  const after = index + needle.length < haystack.length ? haystack[index + needle.length] : ' ';
  return !/[a-z0-9]/i.test(before) && !/[a-z0-9]/i.test(after);
}

function substringScore(query, trigger) {
  const q = normalize(query);
  const t = normalize(trigger);
  if (!q || !t) return 0;
  if (q === t) return 1;

  // 只允许“用户输入包含触发词”，不允许反向包含。
  // 否则短问题会被长触发词误伤，例如“你是谁”命中“你是谁开发”。
  if (!q.includes(t)) return 0;

  const hasCJK = /[\u3400-\u9fff]/.test(t);
  if (hasCJK) {
    if (t.length < 2) return 0;
  } else {
    if (t.length < 4) return 0;
    const rawQuery = String(query).toLowerCase();
    const rawTrigger = String(trigger).toLowerCase();
    if (!latinBoundary(rawQuery, rawTrigger)) return 0;
  }

  const coverage = t.length / q.length;
  return 0.72 + 0.25 * coverage;
}

function scoreScenario(query, scenario) {
  const q = normalize(query);
  let best = 0;

  for (const trigger of scenario.triggers || []) {
    const substring = substringScore(query, trigger);
    const dice = diceCoefficient(q, normalize(trigger)) * 0.92;
    const score = Math.max(substring, dice);
    if (score > best) best = score;
  }

  return best;
}

function semanticOptions() {
  const raw = (config.matching && config.matching.semantic) || {};
  const num = (value, fallback) => (typeof value === 'number' && isFinite(value) ? value : fallback);
  return {
    enabled: raw.enabled !== false,
    // 余弦低于这个值就当作不相关
    threshold: num(raw.threshold, 0.62),
    // 余弦达到这个值即视为满分语义命中
    ceiling: num(raw.ceiling, 0.86),
    // 语义命中映射到关键词分数时能拿到的最低分（要高于 matching.threshold 才能通过）
    floor: num(raw.floor, 0.62),
    minChars: num(raw.minChars, 2),
  };
}

function mapCosine(cosine, options) {
  if (!(cosine >= options.threshold)) return 0;
  const span = Math.max(0.0001, options.ceiling - options.threshold);
  const ratio = Math.min(1, (cosine - options.threshold) / span);
  return options.floor + ratio * (SEMANTIC_CEILING_SCORE - options.floor);
}

async function mergeSemantic(query, mode, lexical, options) {
  let queryVector = null;
  try {
    const vectors = await embedder.embed([query]);
    queryVector = vectors[0];
  } catch (err) {
    console.warn('[engine] 语义匹配跳过: ' + err.message);
    return lexical;
  }

  const scores = semantic.score(mode, queryVector);
  if (scores.size === 0) return lexical;

  const merged = new Map();
  for (const item of lexical) {
    merged.set(item.scenario.id, { ...item, source: 'lexical', cosine: null });
  }

  for (const [id, cosine] of scores) {
    const score = mapCosine(cosine, options);
    if (score <= 0) continue;

    const existing = merged.get(id);
    if (!existing) {
      const scenario = getScenario(mode, id);
      if (!scenario) continue;
      merged.set(id, { scenario, score, source: 'semantic', cosine });
    } else if (score > existing.score) {
      existing.score = score;
      existing.source = 'semantic';
      existing.cosine = cosine;
    }
  }

  return Array.from(merged.values()).sort((a, b) => b.score - a.score);
}

/**
 * 词法层最优命中（T1 索引路径）。供 tune / threshold-scan 等工具使用，
 * 避免它们自己在百万级场景上做全表扫描。
 */
function bestLexical(query, mode) {
  const qNorm = normalize(query);
  if (!qNorm) return { id: '-', score: 0, index: -1 };
  const index = getLexical(mode);
  const ids = index.candidates(qNorm);
  const qSeq = lexicalIndex.gramSequence(qNorm);
  const scored = index.scoreCandidates(String(query).toLowerCase(), qNorm, qSeq, ids);
  if (scored.length === 0) return { id: '-', score: 0, index: -1 };
  const scenario = getScenarios(mode)[scored[0].index];
  return { id: scenario.id, score: scored[0].score, index: scored[0].index };
}

/**
 * 本地匹配：
 * 1. 关键词/短语包含关系（T1 起走 bigram 倒排候选 + 精排）
 * 2. 中文字符二元组 Dice 相似度
 * 3. 没有字面命中时，用本地向量模型补一层语义召回
 * 4. 同分候选按 weight 加权随机
 *
 * 以后接更强的判断模型时，只需要替换这个函数。
 */
async function matchScenario(query, mode, options) {
  const opts = options || {};
  const q = normalize(query);
  if (!q) return null;

  const scenarios = getScenarios(mode);
  const index = getLexical(mode);
  const candidateIds = index.candidates(q);
  const qSeq = lexicalIndex.gramSequence(q);
  const scoredIndices = index.scoreCandidates(String(query).toLowerCase(), q, qSeq, candidateIds);
  const scored = scoredIndices.map((item) => ({
    scenario: scenarios[item.index],
    score: item.score,
    source: 'lexical',
    cosine: null,
  }));

  const bestScore = scored.length > 0 ? scored[0].score : 0;
  const sem = semanticOptions();

  if (
    opts.semantic !== false &&
    sem.enabled &&
    bestScore < LITERAL_HIT &&
    semantic.isReady() &&
    q.length >= sem.minChars
  ) {
    const merged = await mergeSemantic(query, mode, scored, sem);
    scored.length = 0;
    for (const item of merged) scored.push(item);
  }

  if (scored.length === 0) return null;

  scored.sort((a, b) => b.score - a.score);

  const threshold = (config.matching && config.matching.threshold) || 0.5;
  if (scored[0].score < threshold) return null;

  // 避免连续两次完全相同：只影响候选排序，不影响“是否匹配”的判断
  if (opts.lastId) {
    const last = scored.find((item) => item.scenario.id === opts.lastId);
    if (last && scored.length > 1) {
      last.score *= 0.75;
      scored.sort((a, b) => b.score - a.score);
    }
  }

  const top = scored[0];
  const margin = (config.matching && config.matching.margin) || 0.05;
  const maxCandidates = (config.matching && config.matching.maxCandidates) || 3;
  let pool = scored
    .filter((item) => item.score >= Math.max(threshold, top.score - margin))
    .slice(0, maxCandidates);

  if (pool.length === 0) pool = [top];

  const weights = pool.map((item) => {
    const base = item.scenario.weight == null ? 1 : item.scenario.weight;
    return Math.max(0.01, base) * Math.pow(item.score, 3);
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = Math.random() * total;

  for (let i = 0; i < pool.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) {
      return {
        scenario: pool[i].scenario,
        score: pool[i].score,
        source: pool[i].source,
        cosine: pool[i].cosine,
      };
    }
  }

  const last = pool[pool.length - 1];
  return {
    scenario: last.scenario,
    score: last.score,
    source: last.source,
    cosine: last.cosine,
  };
}

function getFallback() {
  const fallback = config.fallback || {};
  return {
    id: '__fallback__',
    title: '固定拒绝',
    reasoning: Array.isArray(fallback.reasoning) ? fallback.reasoning : [],
    answer: fallback.refusal || '抱歉，我无法协助这个请求。',
    delayMs: fallback.delayMs || 900,
  };
}

module.exports = {
  getConfig,
  getScenarios,
  listScenarios,
  getScenario,
  reloadData,
  matchScenario,
  getFallback,
  initMatcher,
  getMatcherInfo,
  bestLexical,
  rebuildLexical,
  getLexical,
  getLexicalInfo: () => ({
    chat: lexical.chat.size(),
    agent: lexical.agent.size(),
    builtAtMs: lexicalBuiltAt,
    segments: { chat: lexical.chat.segmentInfo(), agent: lexical.agent.segmentInfo() },
  }),
  // 导出给测试用
  normalize,
  diceCoefficient,
  scoreScenario,
  mapCosine,
  semanticOptions,
};
