'use strict';

/**
 * scale2 · Agent 模式数据生成器：按「类别 × 主题 × 意图」生成紧凑行格式的假编程 Agent 剧本。
 *
 * 用法：
 *   node scripts/gen-agent-batch.js --index 201 [--part 1] [--span 2] [--count 7000]
 *                                    [--seed 7] [--out-dir <暂存目录>] [--dry-run]
 *
 * 与 gen-batch.js 的区别：产物写入 data/agent/，条目带简单的 toolCalls 表演序列；
 * trigger/example 仍内嵌本条触发短语，保证 self-hit；跨 chat/agent 全局去重。
 * 单批默认使用 2 个句式包（--span 2），约 6,400 行 / 4.5 万条源文本。
 */

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

function parseArgs(argv) {
  const args = { index: 201, part: 1, span: 2, count: 7000, seed: 7, dryRun: false, outDir: '' };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i].replace(/^--/, '');
    if (key === 'index') { args.index = Number(argv[i + 1]); i += 1; }
    else if (key === 'part') { args.part = Number(argv[i + 1]); i += 1; }
    else if (key === 'span') { args.span = Number(argv[i + 1]); i += 1; }
    else if (key === 'count') { args.count = Number(argv[i + 1]); i += 1; }
    else if (key === 'seed') { args.seed = Number(argv[i + 1]); i += 1; }
    else if (key === 'dry-run') args.dryRun = true;
    else if (key === 'out-dir') { args.outDir = argv[i + 1]; i += 1; }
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

const DOMAINS = [
  ['frontend', '前端', [
    '登录页', '注册页', '个人中心', '商品列表', '商品详情', '购物车', '结算页', '订单列表',
    '搜索页', '首页 Banner', 'Tab 导航', '侧边栏', '表格组件', '表单校验', '分页组件',
    '图片上传', '头像裁剪', '消息列表', '聊天窗口', '评论区', '弹窗组件', '日期选择器',
    '城市选择器', '轮播图', '骨架屏', '暗黑模式', '响应式布局', '下拉刷新', '权限菜单',
  ]],
  ['backend', '后端', [
    '登录接口', '注册接口', 'JWT 鉴权', '中间件', '统一错误处理', '分页查询', '文件上传',
    '图片压缩', '短信验证码', '邮件发送', '微信支付', '支付宝对接', 'RESTful API',
    'GraphQL 接口', 'WebSocket 推送', '定时任务', '队列消费', '缓存策略', '数据库迁移',
    '连接池', 'SQL 优化', '事务处理', '接口限流', '跨域配置', '日志收集', '单元测试',
    '接口文档', '健康检查', '灰度发布', '配置中心',
  ]],
  ['devops', '运维', [
    'Nginx 反向代理', 'HTTPS 证书', 'Docker 镜像', 'Docker Compose', 'K8s 部署',
    'CI 流水线', 'CD 自动发布', '日志采集', '监控告警', '链路追踪', '服务器巡检',
    '备份恢复', '负载均衡', '容器日志', '镜像加速', '环境变量管理', '密钥管理',
    '域名解析', 'CDN 加速', '防火墙规则', '磁盘清理', '进程守护', '系统调优',
    '漏洞扫描', '发布回滚', '容量规划', '灰度切流', '日志轮转', '证书续期',
  ]],
  ['data', '数据', [
    'Pandas 入门', '数据清洗', '缺失值处理', '重复数据去重', '数据透视表', 'SQL 基础',
    'SQL 窗口函数', 'Excel 自动化', 'CSV 处理', 'JSON 解析', '网页爬虫', '反爬应对',
    '数据可视化', '折线图', '柱状图', '热力图', '统计分析', '假设检验', '回归分析',
    '聚类分析', '时间序列', '特征工程', '模型评估', '分析报告', '数据库设计',
    '索引优化', '数据仓库', 'ETL 流程', 'API 取数', '数据脱敏',
  ]],
  ['docs', '文档', [
    'API 文档', 'README', '需求文档', '设计文档', '部署文档', '变更记录', '接口说明',
    '数据库字典', '操作手册', '故障复盘', '周报模板', '会议纪要', '技术方案',
    '验收清单', '测试用例', '代码注释', 'SDK 说明', '错误码表', '配置说明', '发布说明',
  ]],
  ['script', '脚本', [
    '批量重命名', '文件整理', '格式转换', '图片压缩', '日志分析', '定时备份', '数据导出',
    '爬虫脚本', '自动化测试', '监控脚本', '文本替换', 'Excel 合并', 'PDF 处理',
    '视频抽帧', '音频转文字', '仓库同步', '环境初始化', '一键部署', '数据迁移', '定时提醒',
  ]],
  ['miniapp', '小程序', [
    '微信小程序', '小程序登录', '小程序支付', '小程序分包', '小程序组件', '小程序请求',
    '小程序缓存', '小程序分享', '小程序地图', '消息推送', '小游戏开发', '碰撞检测',
    '游戏积分', '游戏排行榜', '游戏存档', '游戏音效', '屏幕适配', '性能优化',
    '小程序发布', '防沉迷',
  ]],
  ['misc', '通用', [
    'Git 工作流', '分支管理', '冲突解决', '提交规范', '代码评审', '正则表达式',
    '算法刷题', 'LeetCode', '调试技巧', '断点调试', '性能分析', '内存泄漏排查',
    '编辑器快捷键', 'VS Code 插件', 'npm 发布', '依赖管理', 'TypeScript 入门',
    '单元测试', '重构技巧', '设计模式',
  ]],
];

/** 意图 → 语义尾词。 */
const INTENTS = [
  { key: '实现', tail: '实现', alt: '写法' },
  { key: '避坑', tail: '避坑', alt: '踩坑' },
  { key: '重构', tail: '重构', alt: '整理' },
  { key: '测试', tail: '测试', alt: '单测' },
  { key: '校验', tail: '校验', alt: '检查' },
  { key: '优化', tail: '优化', alt: '提速' },
  { key: '接入', tail: '接入', alt: '对接' },
  { key: '文档', tail: '文档', alt: '说明' },
  { key: '排错', tail: '排错', alt: '报错' },
  { key: '脚手架', tail: '脚手架', alt: '模板' },
  { key: '评审', tail: '评审', alt: '审查' },
  { key: '部署', tail: '部署', alt: '上线' },
];

/** 句式骨架（24 套 = 8 个句式包，每包 3 套）。 */
const SKETCHES = [
  (s, t) => `${s}${t}怎么写`,
  (s, t) => `帮我${s}${t}，要能直接跑`,
  (s, t) => `${s}${t}有哪些坑`,
  (s, t) => `${s}${t}怎么排查`,
  (s, t) => `${s}${t}的最佳实践`,
  (s, t) => `求一个${s}${t}的示例`,
  (s, t) => `${s}${t}的步骤是什么`,
  (s, t) => `${s}${t}从哪下手`,
  (s, t) => `${s}${t}报错一般怎么解决`,
  (s, t) => `${s}${t}怎么测试`,
  (s, t) => `${s}${t}怎么优化`,
  (s, t) => `${s}${t}需要哪些依赖`,
  (s, t) => `${s}${t}按什么顺序做`,
  (s, t) => `${s}${t}有哪些注意事项`,
  (s, t) => `${s}${t}代码给一份`,
  (s, t) => `${s}${t}失败最常见的原因`,
  (s, t) => `${s}${t}和其它方案比差在哪`,
  (s, t) => `${s}${t}的最小可用版本`,
  (s, t) => `${s}${t}上生产要注意什么`,
  (s, t) => `${s}${t}怎么验收`,
  (s, t) => `${s}${t}求助`,
  (s, t) => `${s}${t}别踩坑`,
  (s, t) => `${s}${t}怎么少走弯路`,
  (s, t) => `${s}${t}第一步做什么`,
];

const PARTS = Array.from({ length: Math.floor(SKETCHES.length / 3) }, (_, p) => [p * 3, p * 3 + 1, p * 3 + 2]);

const EXAMPLE_TEMPLATES = [
  (p) => `我想问：${p}`,
  (p) => `${p}，网上说法不一`,
  (p) => `求教一下 ${p}`,
  (p) => `${p}（要有完整代码）`,
  (p) => `纠结很久了，${p}`,
  (p) => `${p}，最好能直接运行`,
];

const TOOL_TEMPLATES = {
  frontend: (topic) => [
    ['Read', 'src/App.jsx', '确认当前路由与状态管理'],
    ['Write', `src/components/${topic.replace(/\s+/g, '')}.jsx`, '写入组件实现'],
    ['Bash', 'npm run build', '✓ built in 1.31s'],
  ],
  backend: (topic) => [
    ['Read', 'src/app.js', '确认现有中间件与路由结构'],
    ['Write', `src/routes/${topic.replace(/\s+/g, '')}.js`, '写入接口实现'],
    ['Bash', 'npm test', '✓ 14 passed'],
  ],
  devops: (topic) => [
    ['Bash', 'kubectl get pods', '列出当前 Pod 状态'],
    ['Write', `deploy/${topic.replace(/\s+/g, '')}.yaml`, '写入编排清单'],
    ['Bash', 'kubectl apply -f deploy', 'configured'],
  ],
  data: (topic) => [
    ['Bash', 'python -c "import pandas"', 'pandas 2.2.3'],
    ['Write', `scripts/${topic.replace(/\s+/g, '')}.py`, '写入处理脚本'],
    ['Bash', 'python scripts/run.py', '处理完成，输出 out.csv'],
  ],
  docs: (topic) => [
    ['Read', 'README.md', '确认现有章节结构'],
    ['Write', `docs/${topic.replace(/\s+/g, '')}.md`, '写入文档正文'],
    ['Bash', 'git diff --stat', 'docs 更新 1 个文件'],
  ],
  script: (topic) => [
    ['Bash', 'ls -la', '查看目录现状'],
    ['Write', `scripts/${topic.replace(/\s+/g, '')}.sh`, '写入脚本'],
    ['Bash', 'bash scripts/run.sh', '执行成功'],
  ],
  miniapp: (topic) => [
    ['Read', 'app.json', '确认小程序目录结构'],
    ['Write', `pages/${topic.replace(/\s+/g, '')}/index.js`, '写入页面逻辑'],
    ['Bash', 'npm run build:mp', '构建完成'],
  ],
  misc: (topic) => [
    ['Bash', 'git status', '查看当前改动'],
    ['Write', `src/${topic.replace(/\s+/g, '')}.js`, '写入示例代码'],
    ['Bash', 'node src/run.js', '运行通过'],
  ],
};

function normalizeText(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function textsOf(entry) {
  if (Array.isArray(entry)) return [].concat(entry[2] || [], entry[3] || []);
  return [].concat((entry && entry.triggers) || [], (entry && entry.examples) || []);
}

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
  return out;
}

function buildReasoning(cat, topic) {
  return [
    `对方要的是${topic}的可落地做法，不是概念科普。`,
    '先给能跑的最小实现，再补边界与验证方式。',
  ];
}

function buildAnswer(cat, topic) {
  const head = `先用二十分钟把${topic}的范围钉死：输入是什么、输出是什么、失败时怎么提示。`;
  const body = {
    frontend: `然后做一个最小可用的${topic}：结构拆成展示与状态两层，交互先覆盖主路径，再补加载、空态和错误态。写完用真实尺寸的数据过一遍，窄屏和长文案都要看。`,
    backend: `接着把${topic}拆成路由、校验、业务三层：参数先校验再进业务，错误统一走错误处理中间件，关键路径补日志和指标。最后写一组覆盖正常与边界输入的测试。`,
    devops: `落地${topic}时先确认现状与回滚点，再小步变更：先在预发验证，观察核心指标无异常后再推生产；所有动作都要可回滚、可审计。`,
    data: `处理${topic}时先把口径说清楚：数据从哪来、粒度是什么、缺失怎么处理。先出一个小样本验证流程，再放大到全量，最后把结论和不确定项一起交付。`,
    docs: `${topic}的关键是让读者三步内找到要的东西：先写读者画像与使用场景，再按任务组织内容，最后补示例和常见问题；写完找一个不熟悉的人试读一遍。`,
    script: `把${topic}拆成幂等的小步骤：每一步都能单独跑、失败后能重跑；路径和编码显式写明，输出加时间戳，方便排查。`,
    miniapp: `做${topic}时先确认平台约束（包大小、权限、审核要求），再搭最小闭环：核心功能可用、异常有兜底、埋点齐全，最后真机验证一轮再提审。`,
    misc: `围绕${topic}先建立一个可复现的小例子，把问题收窄到最小范围；然后按「是什么—为什么—怎么验证」三段输出结论，避免空泛建议。`,
  }[cat] || `先把${topic}拆成可执行的小步，再做验证。`;
  return head + body + '如果你把现在的报错或卡点贴出来，我可以按你的环境再收敛一版。';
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
  const partCount = Math.max(1, Math.min(args.span, PARTS.length - args.part + 1));

  outer: for (let p = 0; p < partCount; p += 1) {
    const partIndex = args.part - 1 + p;
    const partSketches = PARTS[partIndex % PARTS.length];
    for (const [cat, catName, topics] of DOMAINS) {
      for (const topic of topics) {
        for (const intent of INTENTS) {
          if (rows.length >= args.count) break outer;

          const candidates = [
            SKETCHES[partSketches[0]](topic, intent.tail),
            SKETCHES[partSketches[1]](topic, intent.alt),
            SKETCHES[partSketches[2]](topic, intent.tail),
          ];
          const triggers = [];
          for (const text of candidates) {
            const norm = normalizeText(text);
            if (!norm || used.has(norm)) continue;
            used.add(norm);
            triggers.push(text);
          }
          if (triggers.length < 2) continue;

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

          rows.push([
            `ga-${args.index}-${rows.length}`,
            `${topic} · ${intent.key}`,
            triggers.slice(0, 3),
            examples.slice(0, 4),
            buildReasoning(cat, topic),
            buildAnswer(cat, topic),
            [
              [`${topic}最怕一上来就写大。先把最小闭环跑通，再逐步加边界。`, `建议先把${topic}的输入输出写成两行备注，照着它实现，返工会少很多。`],
              [`如果${topic}在真实环境失败，多半是环境与依赖差异。`, `把${topic}的失败现象记下来，先排除环境因素，再怀疑逻辑。`],
            ],
            1,
            TOOL_TEMPLATES[cat](topic),
          ]);
        }
      }
    }
  }

  const body = rows.map((row) => '  ' + JSON.stringify(row)).join(',\n');
  const content =
    "'use strict';\n\n" +
    '/**\n * scale2 生成批次 · Agent 模式（第 ' + args.index + ' 批，句式包 ' + args.part + '~' + (args.part + partCount - 1) + '，种子 ' + args.seed + '）。\n' +
    ' * 由 scripts/gen-agent-batch.js 生成，格式见 data/load-dir.js。\n' +
    ' */\nmodule.exports = [\n' + body + '\n];\n';

  const outFile = args.outDir
    ? path.join(args.outDir, `gen-agent-${args.index}.js`)
    : path.join(ROOT, 'data', 'agent', `gen-agent-${args.index}.js`);

  if (args.dryRun) {
    console.log(JSON.stringify({ index: args.index, part: args.part, span: partCount, rows: rows.length, outFile, dryRun: true }));
    return;
  }
  fs.writeFileSync(outFile, content, 'utf8');
  console.log(JSON.stringify({
    index: args.index,
    part: args.part,
    span: partCount,
    rows: rows.length,
    texts: rows.reduce((sum, row) => sum + row[2].length + row[3].length, 0),
    outFile,
    bytes: Buffer.byteLength(content, 'utf8'),
  }));
}

main();
