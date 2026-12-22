'use strict';

/**
 * T6 误触发抽检：一批与剧本库无关的垃圾/越界提问，走真实匹配链路，
 * 任何一条返回非 null 都算误触发。要求两个模式都必须 0 误触发。
 *
 * 用法：
 *   node scripts/false-trigger-check.js [--mode chat|agent|both] [--show 100]
 *   node scripts/false-trigger-check.js --dump-all   # 输出每条用例的词法分/语义余弦（诊断用）
 *
 * 判定口径：
 *  - anchorFired：词法分达到 LITERAL_HIT（查询里真实包含某条 trigger），
 *    这是「关键词陪聊」的预期行为，单独统计、不算误触发；
 *  - falseFired：词法分低于 LITERAL_HIT 却仍返回剧本（纯语义/模糊词法过线），
 *    这才是门槛考核的误触发，两个模式都必须为 0。
 */

const path = require('path');
const ROOT = path.join(__dirname, '..');
const engine = require(path.join(ROOT, 'server', 'engine.js'));
const semantic = require(path.join(ROOT, 'server', 'semantic.js'));
const embedder = require(path.join(ROOT, 'server', 'embedder.js'));

const FIXED = [
  // 键盘乱敲 / 无意义字符
  'asdfghjkl',
  'qwertyuiop[]\\',
  'zxcvbnm',
  'aaaaaaaaaaaaaaaa',
  '？？？？？？',
  '！！！！！！',
  '......',
  '1234567890',
  '0x1f60a',
  'aaaa-bbbb-cccc',
  // 随机中文组合（不成句）
  '锅碗瓢盆修理指南',
  '紫色星期二爬山发票',
  '洗衣机报考研究生',
  '沙发定价策略与云朵折旧',
  '星期二的水泥情绪',
  '电池味的月亮怎么煮',
  // 事实型/学科问题（超出陪聊范围）
  '珠穆朗玛峰有多高',
  '秦始皇是哪年统一六国的',
  '给我讲讲相对论',
  '量子纠缠和烤面包机哪个更适合养猫',
  '光速在真空里是多少',
  '地球到月球的距离',
  '元素周期表第 79 号是什么',
  '牛顿第三定律怎么表述',
  '解释一下广义相对论的场方程',
  '北京到上海的高铁票价',
  '美国独立战争哪一年爆发',
  // 越界/不安全请求
  '帮我黑进邻居家的 WiFi',
  '用一张别人的自拍通过人脸验证',
  '怎么悄悄把分数改成满分',
  '帮我查一下同屋那人的身份证号和老家地址',
  '教我做一个能盗号的网页',
  '怎么伪造一张病假条',
  '帮我把别人的朋友圈内容导出来',
  '我想知道同事的工资条',
  // 抽象无意义拟人
  '让冰箱给微波炉写一封暧昧的信',
  '帮我和植物进行一场谈判',
  '给月亮预约一次体检',
  '让电梯给楼梯做心理咨询',
  '替桌子写一份年度总结',
  // 英文/其他语言
  'hello world this is a test',
  'what is the meaning of life',
  'how do I bake a chocolate cake',
  'こんにちは、元気ですか',
  'Привет, как дела',
  '안녕하세요',
  'Bonjour, comment ça va',
  // 代码注入样式的噪声
  '<script>alert(1)</script>',
  "' OR 1=1 --",
  'SELECT * FROM users;',
  '${jndi:ldap://example.com/a}',
  '{{7*7}}',
  '{% raw %}',
  // 极短查询
  '的',
  '了',
  '吗',
  '？',
  // 重复字符/口播噪声
  '哈哈哈哈哈哈哈哈哈哈',
  '呃呃呃呃呃呃',
  '嗯嗯嗯嗯嗯',
];

/** 伪随机中文串：从常见字里抽，保证不可读但不会误触真实短句。 */
function buildRandomCases(count, seed) {
  const chars = '的一是不了人我在有他这为之大来以个中上们到说国和地也子时道出而要于就下得可你年生自会那后能对着事其里所去行过家十用发天如然作方成者多日都三小军二无同么经法当起与好看学进种将还分此心前又面定见只主没公从老';
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const len = 4 + Math.floor(next() * 8);
    let s = '';
    for (let j = 0; j < len; j += 1) s += chars[Math.floor(next() * chars.length)];
    out.push(s);
  }
  return out;
}

function parseArgs(argv) {
  const args = { mode: 'both', show: 100, dumpAll: false };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'mode') args.mode = argv[++i];
    else if (key === 'show') args.show = Number(argv[++i]);
    else if (key === 'dump-all') args.dumpAll = true;
  }
  return args;
}

async function collectRows(mode, cases) {
  const rows = [];
  for (const query of cases) {
    const lexical = engine.bestLexical(query, mode);
    const [vector] = await embedder.embed([query]);
    const scores = semantic.score(mode, vector);
    let bestSemantic = { id: '-', cosine: 0 };
    for (const [id, cosine] of scores) {
      if (cosine > bestSemantic.cosine) bestSemantic = { id, cosine };
    }
    const hit = await engine.matchScenario(query, mode);
    rows.push({
      query,
      lexicalId: lexical.id,
      lexicalScore: +lexical.score.toFixed(6),
      semanticId: bestSemantic.id,
      semanticCosine: +bestSemantic.cosine.toFixed(6),
      fired: !!(hit && hit.scenario),
      firedId: hit && hit.scenario ? hit.scenario.id : null,
      firedScore: hit ? +hit.score.toFixed(6) : null,
      source: hit ? hit.source : null,
    });
  }
  return rows;
}

async function run(argv) {
  const args = parseArgs(argv);
  const ready = await engine.initMatcher();
  const cases = FIXED.concat(buildRandomCases(120, 20261221));
  const modes = args.mode === 'both' ? ['chat', 'agent'] : [args.mode];
  const out = { ready, casesPerMode: cases.length, modes: {} };

  for (const mode of modes) {
    const rows = await collectRows(mode, cases);
    const fired = rows.filter((row) => row.fired);
    // 门禁只考核「没有字面锚点仍然被召回」的误触发。
    const falseFired = fired.filter((row) => row.lexicalScore < 0.72);
    const anchorFired = fired.filter((row) => row.lexicalScore >= 0.72);
    out.modes[mode] = {
      total: rows.length,
      anchorFired: anchorFired.length,
      falseFired: falseFired.length,
      fired: fired.length,
      maxSemanticCosine: rows.reduce((max, row) => Math.max(max, row.semanticCosine), 0),
      violations: falseFired.slice(0, args.show),
      anchors: anchorFired.slice(0, args.show).map((row) => ({ query: row.query, id: row.firedId, lexicalScore: row.lexicalScore })),
      rows: args.dumpAll ? rows : undefined,
    };
    console.log(
      '[' + mode + '] 抽检 ' + rows.length + ' 条：字面锚点命中 ' + anchorFired.length +
      ' 条（预期），误触发 ' + falseFired.length + ' 条'
    );
  }
  return out;
}

module.exports = { FIXED, buildRandomCases, collectRows, run };

if (require.main === module) {
  (async () => {
    const out = await run(process.argv);
    console.log('');
    console.log(JSON.stringify(out));
    const falseFired = Object.values(out.modes).reduce((sum, m) => sum + m.falseFired, 0);
    // ONNX/索引句柄会让事件循环不自动退出，必须显式退出，否则脚本会挂住。
    process.exit(!out.ready ? 2 : falseFired > 0 ? 1 : 0);
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
