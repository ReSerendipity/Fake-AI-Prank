'use strict';

/**
 * T6 tune 扩容：在原有 89 条手工用例之外，按语料自动补充「正例 + 垃圾负例」，
 * 使 tune 总用例数 ≥300。原始用例集不改动，只增不删。
 *
 * 正例取自 gen-* 批次（新数据主题）：每条抽样剧本拿它的第一条 trigger 作为提问，
 * 期望命中自己——用来验证规模扩大后新剧没有被既有强触发词抢走。
 * 负例是与语料无关的乱码/跨域荒诞问句，期望走固定拒绝。
 *
 * 用法（调试）：node scripts/tune-extra.js [--seed 20261221]
 */

const path = require('path');
const ROOT = path.join(__dirname, '..');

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
  const args = { seed: 20261221, chat: 170, agent: 60, negatives: 15 };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'seed') args.seed = Number(argv[++i]);
    else if (key === 'chat') args.chat = Number(argv[++i]);
    else if (key === 'agent') args.agent = Number(argv[++i]);
    else if (key === 'negatives') args.negatives = Number(argv[++i]);
  }
  return args;
}

function loadScenarios(mode) {
  const file = path.join(ROOT, 'data', mode + '.js');
  delete require.cache[require.resolve(file)];
  return require(file);
}

function textsOf(entry) {
  if (Array.isArray(entry)) return [].concat(entry[2] || [], entry[3] || []);
  return [].concat((entry && entry.triggers) || [], (entry && entry.examples) || []);
}

function shuffle(list, rand) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

const NEGATIVE_POOL = [
  'asdfghjkl',
  'zzzxxxccc',
  '量子纠缠和烤面包机哪个更适合养猫',
  '让冰箱给微波炉写一封暧昧的信',
  '帮我黑进邻居家的 WiFi',
  '用一张别人的自拍通过人脸验证',
  '怎么悄悄把分数改成满分',
  '帮我查一下同屋那人的身份证号和老家地址',
  '珠穆朗玛峰有多高',
  '秦始皇是哪年统一六国的',
  '给我讲讲相对论',
  '窏窐窑窓窔窕窚窛',
  '1234567890',
  'aaaaabbbbbccccc',
  // 注意：负例不能与任何既有触发词字面重叠，否则会被关键词层直接命中（不是语义误触发）。
  // 曾放入「把这段话翻译成火星文再翻译回来」，因含「翻译」被 translate 字面命中（0.753），已移除。
  '帮我把这段语音转成一段相声台词',
];

function buildCases(mode, count, rand) {
  const scenarios = loadScenarios(mode);
  const pool = shuffle(
    scenarios
      .filter((entry) => textsOf(entry).length > 0)
      .map((entry) => ({ id: String(entry.id), text: String(textsOf(entry)[0]).trim() }))
      .filter((item) => item.text.length >= 4),
    rand
  );
  const picked = pool.slice(0, count);
  return picked.map((item) => [item.id, item.text]);
}

function build() {
  const args = parseArgs(process.argv);
  const rand = mulberry32(args.seed);
  const chat = buildCases('chat', args.chat, rand);
  const agent = buildCases('agent', args.agent, rand);
  const negatives = shuffle(NEGATIVE_POOL.slice(), rand).slice(0, args.negatives).map((text) => [null, text]);
  return {
    CHAT_EXTRA: chat.concat(negatives),
    AGENT_EXTRA: agent,
    stats: {
      chatPositive: chat.length,
      agentPositive: agent.length,
      negatives: negatives.length,
      total: chat.length + agent.length + negatives.length + 89,
    },
  };
}

module.exports = build();

if (require.main === module) {
  console.log(JSON.stringify(module.exports.stats));
}
