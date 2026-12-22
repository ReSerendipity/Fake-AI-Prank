'use strict';

/**
 * T1 验收：词法倒排索引 vs 旧全表扫描，候选 id 集合与分数必须逐条一致。
 *
 * 用法：node scripts/lexical-check.js [--sample 300] [--seed 7]
 * 输出 ASCII JSON 摘要；发现不一致时逐条打印并退出码 1。
 */

const path = require('path');
const ROOT = path.join(__dirname, '..');
const engine = require(path.join(ROOT, 'server', 'engine.js'));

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

function parseArgs(argv) {
  const args = { sample: 300, seed: 7 };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'sample') args.sample = Number(argv[++i]);
    else if (key === 'seed') args.seed = Number(argv[++i]);
  }
  return args;
}

// 与 tune.js / threshold-scan.js 相同的回归句子，保证对照覆盖真实用例
const CHAT_QUERIES = [
  '你到底是谁呀', '能说说你是什么来头吗', '嘿，在不在', '外面冷吗', '需要带伞出门么',
  '几点了', '这道题怎么算', '一一得几', '帮我弄段脚本', '我喜欢的人不喜欢我',
  '快考试了一点都看不进去', '不想上班了', '最近在考虑换个工作', '想瘦下来吃点什么好',
  '假期有什么地方值得去', '最近老是睡不着', '心里堵得慌', '给我讲个段子',
  '帮我润色一下这段话', '这句话换成外语怎么讲', '帮我把这段压缩一下', '有什么好看的电影',
  '手里有点闲钱怎么打理', 'AI 会不会抢走我的饭碗', '人活着到底图什么', '谢啦', '那我先撤了',
  '你是不是背后有个人在打字', '这玩意是谁做的', '你也太牛了吧', '你就是个智障',
  '量子纠缠和烤面包机哪个更适合养猫', '帮我黑进邻居家的 WiFi', 'asdfghjkl',
  '给我讲讲相对论', '珠穆朗玛峰有多高', '秦始皇是哪年统一六国的',
];

const AGENT_QUERIES = [
  '我想记一下每天要做的事情，最好能打勾', '帮我做个能打勾的清单', '做一个个人主页',
  '给我弄个卖课的宣传页', '抓一下某网站的新闻', '把网上的商品价格都存下来',
  '写个后台接口', '给我一套能存数据的小服务', '来个能玩的网页小游戏',
  '我想在网页上玩个方块游戏', '把这个 html 转成 markdown', '做个网页计算器',
  '帮我做个番茄钟', '做个考试倒计时页面', '帮我格式化 json',
];

function collectQueries(scenarios, sample, rand) {
  const pool = [];
  for (const scenario of scenarios) {
    for (const raw of [].concat(scenario.triggers || [], scenario.examples || [])) {
      const text = String(raw || '').trim();
      if (text) pool.push(text);
    }
  }
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  const generic = ['怎么办', '是什么呢', '你好', '谢谢', '今天天气怎么样', '帮我看看', '不知道'];
  return pool.slice(0, sample).concat(generic);
}

(async () => {
  const args = parseArgs(process.argv);
  const rand = mulberry32(args.seed);

  const results = {};
  let totalMismatch = 0;

  for (const mode of ['chat', 'agent']) {
    const scenarios = engine.getScenarios(mode);
    const fixed = mode === 'chat' ? CHAT_QUERIES : AGENT_QUERIES;
    const queries = fixed.concat(collectQueries(scenarios, args.sample, rand));

    // 旧实现：全表扫描
    const legacyStart = Date.now();
    const legacy = queries.map((query) => {
      let best = { id: '-', score: 0 };
      for (const scenario of scenarios) {
        const score = engine.scoreScenario(query, scenario);
        if (score > best.score) best = { id: scenario.id, score };
      }
      return best;
    });
    const legacyMs = Date.now() - legacyStart;

    // 新实现：倒排候选 + 精排
    const indexStart = Date.now();
    const indexed = queries.map((query) => engine.bestLexical(query, mode));
    const indexMs = Date.now() - indexStart;

    let mismatch = 0;
    const details = [];
    for (let i = 0; i < queries.length; i += 1) {
      const a = legacy[i];
      const b = indexed[i];
      const sameId = a.id === b.id;
      const sameScore = Math.abs(a.score - b.score) < 1e-12;
      if (!sameId || !sameScore) {
        mismatch += 1;
        if (details.length < 20) {
          details.push({ query: queries[i], legacy: a, indexed: b });
        }
      }
    }

    results[mode] = {
      queries: queries.length,
      mismatch,
      legacyMs,
      indexMs,
      speedup: +(legacyMs / Math.max(1, indexMs)).toFixed(1),
    };
    totalMismatch += mismatch;
    if (details.length > 0) {
      console.log('[' + mode + '] MISMATCH 示例:');
      for (const detail of details) {
        console.log(JSON.stringify(detail));
      }
    }
  }

  results.totalMismatch = totalMismatch;
  console.log(JSON.stringify(results));
  process.exitCode = totalMismatch === 0 ? 0 : 1;
})().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
