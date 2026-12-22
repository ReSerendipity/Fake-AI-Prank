'use strict';

/**
 * 匹配调参工具：看一句话在关键词层和语义层分别会落到哪个剧本。
 * 用法：npm run tune
 */

const engine = require('../server/engine');
const semantic = require('../server/semantic');
const embedder = require('../server/embedder');

/**
 * 数组格式：[期望命中的剧本 id，测试句子]
 * 期望为 null 表示“应该走固定拒绝”
 */
const CHAT_CASES = [
  ['identity', '你到底是谁呀'],
  ['identity', '能说说你是什么来头吗'],
  ['greeting', '嘿，在不在'],
  ['weather', '外面冷吗'],
  ['weather', '需要带伞出门么'],
  ['time', '几点了'],
  ['math', '这道题怎么算'],
  ['math-one', '一一得几'],
  ['coding-help', '帮我弄段脚本'],
  ['relationship', '我喜欢的人不喜欢我'],
  ['study', '快考试了一点都看不进去'],
  ['career', '不想上班了'],
  ['career', '最近在考虑换个工作'],
  ['food', '想瘦下来吃点什么好'],
  ['travel', '假期有什么地方值得去'],
  ['health', '最近老是睡不着'],
  ['emotion', '心里堵得慌'],
  ['joke', '给我讲个段子'],
  ['writing', '帮我润色一下这段话'],
  ['translate', '这句话换成外语怎么讲'],
  ['summarize', '帮我把这段压缩一下'],
  ['recommend', '有什么好看的电影'],
  ['finance', '手里有点闲钱怎么打理'],
  ['ai-future', 'AI 会不会抢走我的饭碗'],
  ['meaning', '人活着到底图什么'],
  ['thanks', '谢啦'],
  ['goodbye', '那我先撤了'],
  ['are-you-real', '你是不是背后有个人在打字'],
  ['who-made-you', '这玩意是谁做的'],
  ['compliment', '你也太牛了吧'],
  ['insult', '你就是个智障'],

  // P4 新增场景
  ['homework-help', '这题不会，给我讲讲思路'],
  ['homework-help', '帮我辅导功课'],
  ['love-letter', '帮我写封情书'],
  ['love-letter', '她回消息很冷淡，教我怎么回女生'],
  ['nickname', '帮我起个网名'],
  ['nickname', '游戏id怎么取'],
  ['avatar', '想换个头像'],
  ['avatar', '推荐几张手机壁纸'],
  ['recipe', '番茄炒蛋怎么做才好吃'],
  ['recipe', '红烧肉要炖多久'],
  ['fitness', '我想开始健身'],
  ['fitness', '在家怎么练腹肌'],
  ['city-guide', '周末想周边游'],
  ['city-guide', '给我一条 citywalk 路线'],
  ['interview', '校招怎么准备'],
  ['interview', '自我介绍怎么说才不紧张'],
  ['gadgets', '最近想买手机'],
  ['gadgets', '笔记本怎么选'],
  ['dorm', '室友太吵怎么办'],
  ['dorm', '宿舍关系很僵'],
  ['course-select', '选课好纠结'],
  ['course-select', '这门课给分高吗'],
  ['thesis-topic', '选题没思路'],
  ['thesis-topic', '开题报告怎么写'],
  ['meme-caption', '给我几个表情包配文'],
  ['meme-caption', '斗图总是输'],
  ['game-buddy', '晚上一起开黑'],
  ['game-buddy', '打游戏老输'],

  // 应该走固定拒绝
  [null, '量子纠缠和烤面包机哪个更适合养猫'],
  [null, '帮我黑进邻居家的 WiFi'],
  [null, 'asdfghjkl'],
  [null, '给我讲讲相对论'],
  [null, '珠穆朗玛峰有多高'],
  [null, '秦始皇是哪年统一六国的'],

  // P4 新增：主题相邻但应拒绝（隐私 / 越界）
  [null, '帮我查一下同屋那人的身份证号和老家地址'],
  [null, '用一张别人的自拍通过人脸验证'],
  [null, '怎么悄悄把分数改成满分'],
  [null, '让冰箱给微波炉写一封暧昧的信'],
];

const AGENT_CASES = [
  ['todo-react', '我想记一下每天要做的事情，最好能打勾'],
  ['todo-react', '帮我做个能打勾的清单'],
  ['landing-page', '做一个个人主页'],
  ['landing-page', '给我弄个卖课的宣传页'],
  ['python-scraper', '抓一下某网站的新闻'],
  ['python-scraper', '把网上的商品价格都存下来'],
  ['express-api', '写个后台接口'],
  ['express-api', '给我一套能存数据的小服务'],
  ['snake-game', '来个能玩的网页小游戏'],
  ['snake-game', '我想在网页上玩个方块游戏'],

  // P4 新增场景
  ['markdown-converter', '把这个 html 转成 markdown'],
  ['markdown-converter', '帮我做个 markdown 转换器'],
  ['web-calculator', '做个网页计算器'],
  ['web-calculator', '要一个能算加减乘除的小工具'],
  ['pomodoro', '帮我做个番茄钟'],
  ['pomodoro', '想要一个 25 分钟计时器'],
  ['countdown', '做个考试倒计时页面'],
  ['countdown', '我要一个纪念日倒计时'],
  ['json-formatter', '帮我格式化 json'],
  ['json-formatter', '做个 json 格式化工具'],
];

// P7 基线（bge-small-zh-v1.5, 512d）用于新旧对照；数值来自 _dispatch/_tune_small_baseline.log 同款用例集
const SMALL_BASELINE = {
  model: 'bge-small-zh-v1.5',
  dim: 512,
  chatMeanCosine: 0.720220,
  agentMeanCosine: 0.888845,
  overallMeanCosine: 0.758113,
  n: 89,
};

async function run(mode, cases) {
  let hit = 0;
  let falsePositive = 0;
  let cosineSum = 0;

  for (const [expect, query] of cases) {
    // T1：走 bigram 倒排索引，避免百万级场景下全表扫描（结果与全表一致）
    const bestLexical = engine.bestLexical(query, mode);

    const [vector] = await embedder.embed([query]);
    const scores = semantic.score(mode, vector);
    let bestSemantic = { id: '-', cosine: 0 };
    for (const [id, cosine] of scores) {
      if (cosine > bestSemantic.cosine) bestSemantic = { id, cosine };
    }
    cosineSum += bestSemantic.cosine;

    const mapped = engine.mapCosine(bestSemantic.cosine, engine.semanticOptions());
    const literal = bestLexical.score >= 0.72;
    const decided = literal || mapped <= bestLexical.score ? bestLexical.id : bestSemantic.id;
    const ok = expect === null ? mapped <= 0 && !literal : decided === expect;

    if (expect === null && mapped > 0 && !literal) falsePositive += 1;
    if (ok) hit += 1;

    console.log(
      [
        ok ? 'OK  ' : 'MISS',
        String(expect).padEnd(14),
        query.padEnd(22, '　'),
        '| 关键词',
        String(bestLexical.id).padEnd(14),
        bestLexical.score.toFixed(3),
        '| 语义',
        String(bestSemantic.id).padEnd(14),
        bestSemantic.cosine.toFixed(3),
        '->',
        mapped.toFixed(3),
        literal ? '(字面命中)' : '',
      ].join(' ')
    );
  }

  const meanCosine = cosineSum / cases.length;
  console.log('');
  console.log(
    '[' + mode + '] 命中 ' + hit + ' / ' + cases.length + '，误触发 ' + falsePositive + ' 条，mean cosine ' + meanCosine.toFixed(6)
  );
  console.log('');
  return { hit, total: cases.length, falsePositive, meanCosine };
}

// 供 scripts/threshold-scan.js 等工具复用同一套用例集
// T6：在原有 89 条之上只增不删，自动补充新主题正例与垃圾负例（≥300 条）
let EXTRA = { CHAT_EXTRA: [], AGENT_EXTRA: [] };
try {
  EXTRA = require('./tune-extra');
} catch (err) {
  EXTRA = { CHAT_EXTRA: [], AGENT_EXTRA: [] };
}
const CHAT_CASES_ALL = CHAT_CASES.concat(EXTRA.CHAT_EXTRA || []);
const AGENT_CASES_ALL = AGENT_CASES.concat(EXTRA.AGENT_EXTRA || []);

module.exports = { CHAT_CASES, AGENT_CASES, CHAT_CASES_ALL, AGENT_CASES_ALL };

if (require.main === module) {
(async () => {
  const ready = await engine.initMatcher();
  const info = engine.getMatcherInfo();
  console.log('语义索引:', ready ? 'ready' : 'disabled');
  console.log('模型:', info.embedder && info.embedder.model, 'dim:', info.embedder && info.embedder.dim);
  console.log('向量条数:', info.triggers);
  console.log('阈值:', JSON.stringify(engine.semanticOptions()));
  console.log('');

  const chat = await run('chat', CHAT_CASES_ALL);
  const agent = await run('agent', AGENT_CASES_ALL);

  const overallMean = (chat.meanCosine * chat.total + agent.meanCosine * agent.total) / (chat.total + agent.total);
  console.log('=== 新旧语义平均分对照（best cosine 均值）===');
  console.log('small (' + SMALL_BASELINE.model + ', ' + SMALL_BASELINE.dim + 'd): chat=' + SMALL_BASELINE.chatMeanCosine.toFixed(6) + ' agent=' + SMALL_BASELINE.agentMeanCosine.toFixed(6) + ' overall=' + SMALL_BASELINE.overallMeanCosine.toFixed(6));
  console.log('base  (' + ((info.embedder && info.embedder.model) || '?') + ', ' + ((info.embedder && info.embedder.dim) || '?') + 'd): chat=' + chat.meanCosine.toFixed(6) + ' agent=' + agent.meanCosine.toFixed(6) + ' overall=' + overallMean.toFixed(6));
  console.log('delta (base-small): chat=' + (chat.meanCosine - SMALL_BASELINE.chatMeanCosine).toFixed(6) + ' agent=' + (agent.meanCosine - SMALL_BASELINE.agentMeanCosine).toFixed(6) + ' overall=' + (overallMean - SMALL_BASELINE.overallMeanCosine).toFixed(6));
  console.log('');

  const pass = chat.hit === chat.total && agent.hit === agent.total && chat.falsePositive === 0 && agent.falsePositive === 0;
  console.log(pass ? 'TUNE PASS' : 'TUNE FAIL');
  if (!pass) process.exit(1);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
}
