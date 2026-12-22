'use strict';

/**
 * 打字节奏（server/pacing.js）验证脚本：零依赖、确定性、可重复运行。
 *
 * 用法：node scripts/pacing-check.js
 *
 * 断言：
 *   1. |平均字符间隔 / (1000/rate) - 1| <= 0.15      （平均速率不漂）
 *   2. 标点后延迟中位数 >= 普通间隔中位数的 1.5 倍    （停顿确实存在）
 *   3. intensity=0 时相邻延迟变异系数 < 0.5          （可退化为匀速）
 */

const pacing = require('../server/pacing');

// 确定性伪随机（mulberry32），同一 seed 每次结果完全一致
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 中文样本：>= 800 字，含逗号/句号/分号/顿号/问号/感叹号/冒号和段落分隔
const SAMPLE = [
  '清晨六点半，楼下的豆浆铺准时开火，白汽顺着卷帘门往上爬；老板娘一边招呼熟客，一边把刚出锅的油条码进竹篮。',
  '她记得每个人的口味：老张要甜豆浆，不要糖渣；小李只喝咸的，还得加两勺辣油；至于那位总穿灰外套的先生，从来只买一根油条，站在门口吃完就走。',
  '雨下得不大，路面被车轮压出一层薄薄的水膜，路灯的光在里面拉长又碎开，像一条条被揉皱的银线。',
  '我沿着河边慢慢走，风从水面过来，带着一点腥气，也带着秋天特有的凉；偶尔有晨跑的人从身后超过，脚步声在石板上敲出短促的节奏。',
  '我想起很多年前的一个傍晚，也是这样的天气，我们坐在天桥下面躲雨，谁都没有说话；雨水顺着桥沿一排排落下来，像极了某种沉默的告别。',
  '后来我换了城市，换了工作，也换了一群朋友；只是每年入秋，总会有那么一两个瞬间，让我突然回到那场雨里，闻到铁锈和旧报纸混在一起的味道。',
  '街角的旧书店还开着，老板在门口支了张桌子，上面摆着五块钱一本的旧杂志；他说现在没什么人买了，但舍不得关，反正房子是自己的。',
  '我挑了一本封面发黄的散文集，纸页脆得像饼干，翻动时发出细碎的响声；老板说这本放在架子上大概有二十年了，一直没人带走。',
  '付款的时候他问我：你是做文字工作的吧？我说算是，他笑了笑，说那就带走吧，别让它再等了。',
  '回去的路上雨停了，云层裂开一道口子，光落下来，把整条街照得很亮；有人在阳台上收衣服，有人在修自行车，还有孩子在水洼里跳来跳去。',
  '你有多久没有这样走过一段路了？不用赶时间，也不看手机，只是看树、看人、看光怎么一点点挪过墙角。',
  '那天我把书翻到一半就困了，趴在桌上睡了很久；醒来时窗外已经全黑，只剩下楼下的豆浆铺还亮着一盏灯，像给夜留的一点温度。',
  '我把书塞进包里，顺手买了两个包子，热气透过纸袋烫着掌心；路口的红灯很长，长到足够看完一段广告，也足够想清楚今天到底要做点什么。',
  '回到家，窗帘还没拉开，屋子里有股旧木头的气味；我把书放在桌上，泡了杯茶，然后坐下来，听楼下豆浆铺收摊的动静，一声一声，像给这个早晨盖上章。',
].join('\n\n');

function median(values) {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function mean(values) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function stddev(values) {
  if (values.length === 0) return 0;
  const avg = mean(values);
  const variance = mean(values.map((value) => (value - avg) * (value - avg)));
  return Math.sqrt(variance);
}

function simulate(text, options) {
  const rng = mulberry32(options.seed);
  const chunks = [];
  for (const chunk of pacing.planChunks(text, {
    rate: options.rate,
    intensity: options.intensity,
    rng: rng,
  })) {
    chunks.push(chunk);
  }
  const chars = Array.from(text).length;
  const totalMs = chunks.reduce((sum, chunk) => sum + chunk.delay, 0);
  return { chunks: chunks, chars: chars, totalMs: totalMs };
}

const results = [];
let failed = 0;

function check(label, ok, detail) {
  if (!ok) failed += 1;
  console.log(
    (ok ? '  PASS ' : '  FAIL ') + label + (detail ? '  ' + detail : '')
  );
}

/**
 * 断言 1：平均字符间隔 vs 1000/rate
 * 断言 2：标点后延迟中位数 vs 普通间隔中位数
 */
function checkRate(rate) {
  const seed = 20261215;
  const intensity = pacing.DEFAULT_INTENSITY;
  const run = simulate(SAMPLE, { rate: rate, intensity: intensity, seed: seed });
  const target = 1000 / rate;
  const avg = run.totalMs / run.chars;
  const deviation = avg / target - 1;

  const punctDelays = [];
  const plainDelays = [];
  for (const chunk of run.chunks) {
    const perChar = chunk.delay / Array.from(chunk.text).length;
    if (chunk.kind === 'punct' || chunk.kind === 'paragraph') punctDelays.push(perChar);
    else if (chunk.kind === 'plain') plainDelays.push(perChar);
  }

  const punctMedian = median(punctDelays);
  const plainMedian = median(plainDelays);
  const ratio = plainMedian > 0 ? punctMedian / plainMedian : 0;

  console.log('');
  console.log(
    '[rate=' + rate + '] 字数 ' + run.chars +
      ' | 块数 ' + run.chunks.length +
      ' | 总时长 ' + run.totalMs.toFixed(1) + 'ms' +
      ' | 平均字符间隔 ' + avg.toFixed(2) + 'ms' +
      ' | 目标 ' + target.toFixed(2) + 'ms' +
      ' | 偏差 ' + (deviation * 100).toFixed(2) + '%'
  );
  console.log(
    '        标点后中位数 ' + punctMedian.toFixed(2) + 'ms/字 (' + punctDelays.length + ' 块)' +
      ' | 普通中位数 ' + plainMedian.toFixed(2) + 'ms/字 (' + plainDelays.length + ' 块)' +
      ' | 倍数 ' + ratio.toFixed(2) + 'x'
  );

  check(
    'assert1 平均速率偏差 ' + (deviation * 100).toFixed(2) + '% <= 15%',
    Math.abs(deviation) <= 0.15
  );
  check('assert2 标点后延迟中位数 >= 1.5x 普通间隔（' + ratio.toFixed(2) + 'x）', ratio >= 1.5);
}

function checkUniform() {
  const run = simulate(SAMPLE, { rate: 28, intensity: 0, seed: 7 });
  const delays = run.chunks.map((chunk) => chunk.delay);
  const avg = mean(delays);
  const cv = avg > 0 ? stddev(delays) / avg : 0;
  const target = 1000 / 28;
  const avgInterval = run.totalMs / run.chars;
  const deviation = avgInterval / target - 1;

  console.log('');
  console.log(
    '[intensity=0] 块数 ' + delays.length +
      ' | 平均块延迟 ' + avg.toFixed(2) + 'ms' +
      ' | 相邻延迟变异系数 ' + cv.toFixed(3) +
      ' | 平均字符间隔 ' + avgInterval.toFixed(2) + 'ms' +
      ' | 偏差 ' + (deviation * 100).toFixed(2) + '%'
  );

  check('assert3 intensity=0 变异系数 ' + cv.toFixed(3) + ' < 0.5', cv < 0.5);
  check(
    'assert3b intensity=0 平均速率偏差 ' + (deviation * 100).toFixed(2) + '% <= 15%',
    Math.abs(deviation) <= 0.15
  );
}

(function main() {
  const chars = Array.from(SAMPLE).length;
  console.log('Nova pacing check · 打字节奏验证');
  console.log(
    '样本 ' + chars + ' 字 | 默认强度 ' + pacing.DEFAULT_INTENSITY +
      ' | burst ' + pacing.RULES.burst.min + '~' + pacing.RULES.burst.max +
      ' | 标点 ' + pacing.RULES.punctPause.min + '~' + pacing.RULES.punctPause.max +
      ' | 段落 x' + pacing.RULES.paragraphPause +
      ' | 卡顿 ' + (pacing.RULES.stallChance * 100) + '%'
  );

  check('样本长度 >= 800 字（' + chars + '）', chars >= 800);

  [28, 70, 120].forEach(checkRate);
  checkUniform();

  console.log('');
  if (failed > 0) {
    console.log('FAILED: ' + failed + ' 项断言未通过');
    process.exit(1);
  }
  console.log('全部断言通过。');
  process.exit(0);
})();
