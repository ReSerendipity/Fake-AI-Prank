'use strict';

/**
 * T2 数据生成器：按「领域 × 子话题 × 意图」生成紧凑行格式剧本。
 *
 * 用法：
 *   node scripts/gen-batch.js --theme 生活效率 --index 1 [--count 3456] [--part 1]
 *                              [--seed 7] [--out-dir <暂存目录>] [--dry-run]
 *
 * 产物：<out-dir 或 data/chat>/gen-<theme>-<index>.js（紧凑行格式，可被 load-dir.js 加载）。
 * 入库前必须通过：node scripts/data-batch-check.js <文件>
 *
 * 设计约束（scale-million.md 4.4）：
 * - 触发词是具体短语（子话题 + 意图），不用“怎么办/是什么”这类裸泛词；
 * - 同一意图在不同批次换一套句式骨架（--part），保证跨批 trigger 不重复；
 * - examples 内嵌本条触发短语原文，保证 self-hit 抽样时能命中自己；
 * - 每条 trigger 唯一（生成时对照既有语料 + data/chat 下已生成批次去重）。
 */

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function parseArgs(argv) {
  const args = { theme: '未命名', index: 1, count: 3456, part: 0, seed: 7, dryRun: false, outDir: '' };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'theme') args.theme = argv[++i];
    else if (key === 'index') args.index = Number(argv[++i]);
    else if (key === 'count') args.count = Number(argv[++i]);
    else if (key === 'part') args.part = Number(argv[++i]);
    else if (key === 'seed') args.seed = Number(argv[++i]);
    else if (key === 'dry-run') args.dryRun = true;
    else if (key === 'out-dir') args.outDir = argv[++i];
  }
  if (!args.part) args.part = ((args.index - 1) % SKETCHES.length) + 1;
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

/** 领域 → 子话题。扩数据优先扩这里。 */
const DOMAINS = [
  ['健身', ['增肌', '减脂', '塑形', '体态矫正', '耐力训练', '力量入门']],
  ['理财', ['记账', '基金定投', '预算规划', '信用卡', '保险配置', '副业收入']],
  ['求职', ['简历', '面试', '谈薪', '试用期', '转行', '裁员应对']],
  ['职场', ['汇报', '跨部门协作', '升职', '加班', '离职', '远程办公']],
  ['恋爱', ['表白', '约会', '分手挽回', '异地恋', '冷战', '见家长']],
  ['家庭', ['亲子沟通', '家务分配', '养老', '装修', '亲戚边界', '家庭预算']],
  ['教育', ['启蒙', '小升初', '中考', '高考', '考研', '留学申请']],
  ['编程', ['入门语言', '前端', '后端', '算法刷题', '调试技巧', '代码重构']],
  ['设计', ['配色', '排版', 'LOGO', '作品集', '海报', '字体选择']],
  ['摄影', ['构图', '用光', '人像', '风光', '后期调色', '器材选购']],
  ['美食', ['家常菜', '烘焙', '减脂餐', '备餐', '地方小吃', '厨房工具']],
  ['旅行', ['行程规划', '穷游', '亲子游', '自驾', '签证', '旅行安全']],
  ['游戏', ['手游', '主机', 'PC 竞技', '独立游戏', '游戏直播', '电竞入门']],
  ['影视', ['科幻片', '纪录片', '悬疑剧', '动画', '电影节', '影评写作']],
  ['音乐', ['入门乐器', '乐理', '合唱', '编曲', '耳机选购', '现场演出']],
  ['读书', ['速读', '精读', '读书笔记', '选书', '英文原版', '共读会']],
  ['写作', ['公众号', '小说', '散文', '文案', '剧本', '投稿']],
  ['心理', ['焦虑', '拖延', '社交恐惧', '情绪管理', '原生家庭', '睡眠']],
  ['健康', ['颈椎', '体检报告', '近视', '过敏', '肠胃', '运动损伤']],
  ['数码', ['手机选购', '笔记本', '耳机', '相机', '智能家居', '电脑装机']],
  ['汽车', ['买车砍价', '保养', '新能源', '自驾路线', '停车', '车险']],
  ['房产', ['租房', '买房', '房贷', '二手房', '装修验收', '物业']],
  ['宠物', ['猫', '狗', '喂食', '疫苗', '行为训练', '老年宠物']],
  ['园艺', ['阳台种菜', '多肉', '月季', '室内绿植', '堆肥', '水培']],
  ['手工', ['编织', '木工', '皮具', '滴胶', '刺绣', '模型拼装']],
  ['运动', ['跑步', '游泳', '瑜伽', '登山', '骑行', '攀岩']],
  ['语言', ['英语口语', '日语', '韩语', '法语', '翻译', '方言学习']],
  ['考试', ['四六级', '公务员', '教资', '注会', '雅思托福', '法考']],
  ['创业', ['选方向', '找合伙人', '融资', '最小验证', '股权', '倒闭善后']],
  ['法律', ['劳动仲裁', '合同审查', '婚姻财产', '消费维权', '交通事故', '知识产权']],
  ['医疗', ['挂号', '体检', '医保', '慢病管理', '就医礼仪', '用药咨询']],
  ['社交', ['破冰', '饭局', '送礼', '冲突化解', '人脉维护', '拒绝别人']],
  ['时间管理', ['日程规划', '番茄钟', '任务拆解', '优先级', '习惯养成', '碎片时间']],
  ['环境', ['垃圾分类', '节能减排', '可持续消费', '二手循环', '无塑生活', '碳足迹']],
  ['安全', ['隐私保护', '反诈', '密码管理', '网络安全', '独居安全', '儿童安全']],
  ['资产配置', ['记账复盘', '被动收入', '退休规划', '税务', '债务清理', '风险对冲']],
  ['短视频', ['脚本', '拍摄', '剪辑', '选题', '涨粉', '直播']],
];

/**
 * T5 扩容子话题包：原 36 个领域各补 6 个新子话题（216 → 432 个子话题）。
 * 现有 216×16×7=24,192 条组合已被 7 个 gen-* 批次耗尽，新批次必须扩池；
 * 新子话题与原池无交集，触发词由「子话题 + 意图 + 句式」保证唯一。
 */
const EXTRA_SUBS = {
  健身: ['居家训练', '普拉提', '拳击', '跑步配速', '运动康复', '拉伸放松'],
  理财: ['黄金', '指数基金', '可转债', '税务优化', '提前还贷', '家庭保障'],
  求职: ['背调', 'offer 选择', '外包避坑', '自由职业', '职业规划', '简历投递'],
  职场: ['向上管理', '会议效率', '邮件写作', '绩效沟通', '副业合规', '职业倦怠'],
  恋爱: ['暧昧期', '同居', '彩礼', '异地奔现', '社交软件', '感情复盘'],
  家庭: ['隔代教育', '夫妻沟通', '家庭仪式感', '财务透明', '二孩', '亲属借贷'],
  教育: ['幼小衔接', '奥数', '素质教育', '志愿填报', '复读', '家庭教育'],
  编程: ['Python', 'JavaScript', 'Go', 'SQL', 'Linux', 'Git'],
  设计: ['UI', 'UX', '插画', '品牌视觉', '动效', '设计规范'],
  摄影: ['手机摄影', '胶片', '棚拍', '街拍', '视频拍摄', '修图思路'],
  美食: ['快手菜', '川菜', '粤菜', '面点', '火锅', '减脂零食'],
  旅行: ['周末游', '露营', '旅居', '邮轮', '跟团避坑', '行李收纳'],
  游戏: ['Steam', 'Switch', 'PS5', '手游氪金', '游戏汉化', '模组'],
  影视: ['美剧', '韩剧', '港片', '纪录片导演', '流媒体', '影视剪辑'],
  音乐: ['吉他', '钢琴', '声乐', '电音', '乐器保养', '音乐留学'],
  读书: ['历史', '哲学', '科幻', '传记', '工具书', '读书方法'],
  写作: ['网文', '诗歌', '非虚构', '演讲', '润色', '写作习惯'],
  心理: ['内耗', '讨好型人格', '抑郁情绪', '亲密关系', '自我接纳', '压力管理'],
  健康: ['睡眠质量', '肩颈', '皮肤', '口腔', '营养补剂', '体检解读'],
  数码: ['键盘', '显示器', '路由器', '充电宝', '平板', '数据备份'],
  汽车: ['新能源车', '燃油车', '洗车', '轮胎', '二手车', '车载用品'],
  房产: ['共有产权', '租房合同', '学区房', '旧改', '租房改造', '搬家'],
  宠物: ['猫咪饮食', '狗狗训练', '小宠', '宠物医院', '宠物用品', '流浪动物'],
  园艺: ['菜园', '兰花', '盆景', '微景观', '园艺工具', '家庭堆肥'],
  手工: ['钩针', '陶土', '银饰', '纸艺', '旧物改造', '手工材料'],
  运动: ['马拉松', '力量举', '羽毛球', '篮球', '热身', '运动营养'],
  语言: ['商务英语', '日语考级', '韩语入门', '德语', '翻译技巧', '语言交换'],
  考试: ['考研复试', '事业单位', '军队文职', '留学申请', '论文答辩', '在职考证'],
  创业: ['个体户', '电商', '自媒体', '加盟避坑', '现金流', '商业计划书'],
  法律: ['工伤', '借贷', '继承', '房产纠纷', '网络维权', '律师咨询'],
  医疗: ['儿科', '皮肤科', '牙科', '中医', '急诊', '报告解读'],
  社交: ['同事关系', '邻里', '同学会', '社交边界', '幽默感', '公共表达'],
  时间管理: ['GTD', '四象限', '拖延症', '晨间流程', '时间日志', '周复盘'],
  环境: ['旧衣回收', '节水节电', '绿色出行', '极简生活', '环保包装', '二手平台'],
  安全: ['手机防盗', '儿童防骗', '隐私设置', '紧急避险', '食品安全', '消防安全'],
  资产配置: ['指数定投', '债券', 'REITs', '保险配置', '遗产规划', '资产再平衡'],
  短视频: ['短视频运营', '剪辑软件', '脚本模板', '账号定位', '投流', '版权'],
};

for (const [domain, subs] of DOMAINS) {
  const extra = EXTRA_SUBS[domain];
  if (extra) subs.push(...extra);
}

/** 意图 → 语义尾词（与子话题拼成具体短语）。 */
const INTENTS = [
  { key: '入门', tail: '入门', alt: '上手' },
  { key: '避坑', tail: '避坑', alt: '踩坑' },
  { key: '提速', tail: '效率', alt: '提速' },
  { key: '预算', tail: '预算', alt: '花费' },
  { key: '坚持', tail: '坚持', alt: '半途而废' },
  { key: '选型', tail: '选择', alt: '取舍' },
  { key: '误区', tail: '误区', alt: '误解' },
  { key: '计划', tail: '计划', alt: '安排' },
  { key: '判断', tail: '判断', alt: '挑选' },
  { key: '短期', tail: '突击', alt: '速成' },
  { key: '长期', tail: '规划', alt: '路线' },
  { key: '求助', tail: '求助', alt: '请教' },
  { key: '工具', tail: '装备', alt: '工具' },
  { key: '复盘', tail: '复盘', alt: '总结' },
  { key: '进阶', tail: '进阶', alt: '突破' },
  { key: '对比', tail: '对比', alt: '自学与报班' },
];

/** 句式骨架（套在「子话题 + 意图尾词」上生成 trigger）。 */
const SKETCHES = [
  (s, t) => `${s}${t}怎么开始`,
  (s, t) => `关于${s}${t}，有什么实用建议`,
  (s, t) => `${s}${t}总是做不好，怎么办`,
  (s, t) => `新手问：${s}${t}从哪入手`,
  (s, t) => `${s}${t}这条路怎么走`,
  (s, t) => `${s}${t}第一步先做什么`,
  (s, t) => `${s}${t}的实用方法有哪些`,
  (s, t) => `${s}${t}别走弯路，给点建议`,
  (s, t) => `${s}${t}应该按什么顺序来`,
  (s, t) => `${s}${t}刚开始怎么上手`,
  (s, t) => `${s}${t}最忌讳什么`,
  (s, t) => `${s}${t}怎么少花冤枉钱`,
  (s, t) => `${s}${t}有没有过来人带一带`,
  (s, t) => `${s}${t}练多久能见效`,
  (s, t) => `${s}${t}实操步骤是什么`,
  (s, t) => `${s}${t}从零基础到上手要几步`,
  (s, t) => `${s}${t}最容易半途而废的点在哪`,
  (s, t) => `${s}${t}怎么判断自己适不适合`,
  (s, t) => `${s}${t}先学理论还是直接动手`,
  (s, t) => `${s}${t}每天投入多少时间合理`,
  (s, t) => `${s}${t}跟谁学比较靠谱`,
  // scale2 新增句式骨架（第 22~69 条）：与既有 21 套无重叠，供新批次独占使用。
  (s, t) => `${s}${t}开始前要准备什么`,
  (s, t) => `想搞懂${s}${t}，先看什么`,
  (s, t) => `${s}${t}卡住了怎么破局`,
  (s, t) => `${s}${t}有哪些常见坑要绕开`,
  (s, t) => `${s}${t}三个月能到什么水平`,
  (s, t) => `${s}${t}怎么制定可执行的安排`,
  (s, t) => `${s}${t}和别的比难点在哪`,
  (s, t) => `${s}${t}求一份入门清单`,
  (s, t) => `${s}${t}怎么边做边纠错`,
  (s, t) => `${s}${t}有哪些关键指标要看`,
  (s, t) => `${s}${t}时间紧怎么抓重点`,
  (s, t) => `${s}${t}做一遍够不够`,
  (s, t) => `${s}${t}能不能靠自学搞定`,
  (s, t) => `${s}${t}报班值不值`,
  (s, t) => `${s}${t}有哪些免费资源`,
  (s, t) => `${s}${t}老手都怎么复盘`,
  (s, t) => `${s}${t}怎么找到真实项目练手`,
  (s, t) => `${s}${t}遇到瓶颈期怎么办`,
  (s, t) => `${s}${t}怎么把大目标拆小`,
  (s, t) => `${s}${t}每天练什么最划算`,
  (s, t) => `${s}${t}如何避免三分钟热度`,
  (s, t) => `${s}${t}需要准备哪些工具材料`,
  (s, t) => `${s}${t}预算有限怎么起步`,
  (s, t) => `${s}${t}第一次尝试要注意什么`,
  (s, t) => `${s}${t}有哪些必须避开的大坑`,
  (s, t) => `${s}${t}怎么判断教程靠不靠谱`,
  (s, t) => `${s}${t}多久能看到第一份成果`,
  (s, t) => `${s}${t}怎么和日常工作结合`,
  (s, t) => `${s}${t}碎片时间能做什么`,
  (s, t) => `${s}${t}想放弃的时候怎么撑过去`,
  (s, t) => `${s}${t}从零开始的路线图`,
  (s, t) => `${s}${t}实操中容易忽略的细节`,
  (s, t) => `${s}${t}怎么验收自己学没学会`,
  (s, t) => `${s}${t}有哪些进阶方向`,
  (s, t) => `${s}${t}怎么做出自己的作品`,
  (s, t) => `${s}${t}初学者最常犯的错误`,
  (s, t) => `${s}${t}要不要请人带`,
  (s, t) => `${s}${t}怎么安排练习节奏`,
  (s, t) => `${s}${t}学到什么程度算入门`,
  (s, t) => `${s}${t}怎么在忙的时候坚持`,
  (s, t) => `${s}${t}有哪些小众但实用的技巧`,
  (s, t) => `${s}${t}怎么把经验沉淀下来`,
  (s, t) => `${s}${t}适合从哪个切入点开始`,
  (s, t) => `${s}${t}怎么解决看不到反馈的问题`,
  (s, t) => `${s}${t}做对了会有什么变化`,
  (s, t) => `${s}${t}求一条稳妥的上手路径`,
  (s, t) => `${s}${t}怎么避免越学越乱`,
  (s, t) => `${s}${t}最值得投入的一件事是什么`,
  (s, t) => `${s}${t}有没有可照抄的流程`,
  (s, t) => `${s}${t}怎么把复杂问题讲简单`,
  (s, t) => `${s}${t}最后悔没早知道的事`,
];

/** 批次与骨架的对应关系：每批独占三套，保证跨批 trigger 不重复。
 *  scale2 扩到 69 套骨架 = 23 个批次包（原 7 包语义不变，新批用第 8~23 包）。 */
const PARTS = Array.from({ length: Math.floor(SKETCHES.length / 3) }, (_, p) => [p * 3, p * 3 + 1, p * 3 + 2]);

/** 示例问法模板：把触发短语原样包进去，保证自命中抽样能命中自己。 */
const EXAMPLE_TEMPLATES = [
  (p) => `我刚想问${p}`,
  (p) => `${p}，网上说法不一，听谁的`,
  (p) => `求教一下：${p}`,
  (p) => `关于${p}，过来人有什么经验`,
  (p) => `纠结很久了，${p}`,
  (p) => `${p}（新手向）`,
];

function normalizeText(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function textsOf(entry) {
  if (Array.isArray(entry)) return [].concat(entry[2] || [], entry[3] || []);
  return [].concat((entry && entry.triggers) || [], (entry && entry.examples) || []);
}

// 分块 push：语料增大后单次数组可能很大，直接展开会触发
// RangeError: Maximum call stack size exceeded（2026-12-22 第 114 批实测）。
function pushChunks(out, list) {
  const CHUNK = 500;
  for (let i = 0; i < list.length; i += CHUNK) out.push(...list.slice(i, i + CHUNK));
}

function existingEntries() {
  const out = [];
  for (const file of ['chat.js', 'agent.js']) {
    delete require.cache[require.resolve(path.join(ROOT, 'data', file))];
    pushChunks(out, require(path.join(ROOT, 'data', file)));
  }
  const dir = path.join(ROOT, 'data', 'chat');
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((file) => file.endsWith('.js')).sort();
  } catch (err) {
    files = [];
  }
  for (const file of files) {
    const full = path.join(dir, file);
    delete require.cache[require.resolve(full)];
    const list = require(full);
    if (Array.isArray(list)) pushChunks(out, list);
  }
  return out;
}

function buildAnswer(domain, sub) {
  return (
    `关于${sub}，我的建议是先把它拆成三步：花二十分钟摸清基本概念和常见术语，` +
    `再找一个你能坚持的最小动作连续做七天，最后回头看看反馈决定要不要加码。` +
    `别一上来就追求完美方案，${domain}里大部分人的问题不是懂得少，而是启动太晚、复盘太少。` +
    `如果你愿意，可以告诉我你现在卡在哪一步，我按你的情况再收敛一版。`
  );
}

function buildReasoning(domain, sub) {
  return [`${domain}下的${sub}问题，对方通常只想先要一个能落地的顺序。`, '先给结构，再给最小行动，避免空泛鼓励。'];
}

function main() {
  const args = parseArgs(process.argv);
  const rand = mulberry32(args.seed);
  const used = new Set();
  for (const entry of existingEntries()) {
    for (const t of textsOf(entry)) {
      const norm = normalizeText(t);
      if (norm) used.add(norm);
    }
  }

  const rows = [];
  outer: for (const [domain, subs] of DOMAINS) {
    for (const sub of subs) {
      for (const intent of INTENTS) {
        if (rows.length >= args.count) break outer;

        // 本批独占三套句式骨架，与其它批次完全不重叠
        const partSketches = PARTS[(args.part - 1) % PARTS.length];
        const sketchA = SKETCHES[partSketches[0]];
        const sketchB = SKETCHES[partSketches[1]];
        const sketchC = SKETCHES[partSketches[2]];

        const candidates = [
          sketchA(sub, intent.tail),
          sketchB(sub, intent.alt),
          sketchC(sub, intent.tail),
        ];
        const triggers = [];
        for (const text of candidates) {
          const norm = normalizeText(text);
          if (!norm || used.has(norm)) continue;
          used.add(norm);
          triggers.push(text);
        }
        if (triggers.length < 2) continue;

        // examples 内嵌 trigger 原文
        const examples = [];
        for (let i = 0; i < 4; i += 1) {
          const phrase = triggers[i % triggers.length];
          const template = EXAMPLE_TEMPLATES[(i + Math.floor(rand() * EXAMPLE_TEMPLATES.length)) % EXAMPLE_TEMPLATES.length];
          const text = template(phrase);
          const norm = normalizeText(text);
          if (!norm || used.has(norm)) continue;
          used.add(norm);
          examples.push(text);
        }
        if (examples.length < 3) continue;

        const id = `gen-${args.index}-${rows.length}`;
        rows.push([
          id,
          `${sub} · ${intent.key}`,
          triggers.slice(0, 3),
          examples.slice(0, 4),
          buildReasoning(domain, sub),
          buildAnswer(domain, sub),
          [
            [`${sub}每个人的起点不同，先说你现在的状态我再给建议。`, `先把${sub}的目标写下来，越具体越好，下周这个时候再看进度。`],
            [`${domain}里${sub}最怕一知半解还硬上。`, `${sub}不用一次到位，先用最低成本试错，再决定要不要投入更多。`],
          ],
          1,
        ]);
      }
    }
  }

  const body = rows.map((row) => '  ' + JSON.stringify(row)).join(',\n');
  const content =
    "'use strict';\n\n" +
    '/**\n * 生成批次 · ' + args.theme + '（第 ' + args.index + ' 批，句式包 ' + args.part + '，种子 ' + args.seed + '）。\n' +
    ' * 由 scripts/gen-batch.js 生成，格式见 data/load-dir.js。\n' +
    ' */\nmodule.exports = [\n' + body + '\n];\n';

  const outFile = args.outDir
    ? path.join(args.outDir, `gen-${args.theme}-${args.index}.js`)
    : path.join(ROOT, 'data', 'chat', `gen-${args.theme}-${args.index}.js`);

  if (args.dryRun) {
    console.log(JSON.stringify({ theme: args.theme, index: args.index, part: args.part, rows: rows.length, outFile, dryRun: true }));
    return;
  }
  fs.writeFileSync(outFile, content, 'utf8');
  console.log(JSON.stringify({
    theme: args.theme,
    index: args.index,
    part: args.part,
    rows: rows.length,
    texts: rows.reduce((sum, row) => sum + row[2].length + row[3].length, 0),
    outFile,
    bytes: Buffer.byteLength(content, 'utf8'),
  }));
}

main();
