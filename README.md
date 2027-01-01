# Nova · 假 AI 整蛊工具

[![CI](https://github.com/ReSerendipity/Fake-AI-Prank/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ReSerendipity/Fake-AI-Prank/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)

一个跑在局域网里的「假 AI」聊天工具，用来整蛊朋友。所有回答、思维链、工具调用和代码都是预写的；速度可以伪装成真实模型的流式输出。

唯一的真实模型是本地跑的一个 98MB 中文句向量模型（`bge-base-zh-v1.5`，768 维，int8 量化），它不生成任何文字，只负责判断「朋友这句话最像哪条剧本」。模型在你自己电脑上离线运行，断网也能用。

截至 2027-01-01，语料去重后共 **1,143,472 条索引文本**（chat 151,320 个剧本 / 1,029,892 条文本，agent 16,182 个剧本 / 113,625 条文本），单次语义兜底端到端 p95 chat 37.0ms / agent 21.7ms，冷启动约 5.3s。

> 只用于朋友之间、双方知情同意的玩笑。不要用来冒充真人实施诈骗、诱导转账或获取敏感信息。

> 治理规范：[ReSerendipity/.github/governance](https://github.com/ReSerendipity/.github/tree/main/governance)
> 公开契约：[docs/agent-contract.md](docs/agent-contract.md)

## 界面实拍

以下截图均来自 2027-01-01 的真实本地运行：`node server/index.js` 监听 `http://localhost:3000`，本地向量模型 `bge-base-zh-v1.5` 已加载，浏览器为 Edge 无头模式（默认浅色主题）。

**聊天首屏**：欢迎语、四个建议问题与输入框。

![聊天首屏：Nova 欢迎语「有什么可以帮你的？」与四个建议问题](docs/assets/readme-chat-empty-20270101.png)

**固定聊天剧本**：提问「你是谁？」后，先折叠显示「已深度思考」，再给出预写回答。

![聊天页：提问「你是谁？」后收到 Nova 的回答，上方为折叠的「已深度思考」](docs/assets/readme-chat-20270101.png)

**假 AI 编程 Agent**：输入「写一个待办应用」后，依次显示思考耗时、Read / Write / Bash 工具调用与 `src/App.tsx` 代码卡片。

![Agent 页：写一个待办应用的思考耗时、工具调用列表与代码卡片](docs/assets/readme-agent-trace-20270101.png)

## 四个模式

| 模式 | 说明 | 入口 |
|---|---|---|
| 1. 真人躲在后面 | 朋友以为在跟 AI 聊天，实际是你在后台打字回复；可以附带一段假的思维链 | 聊天页 + 后台 |
| 2. 固定聊天剧本 | 根据关键词 + 本地向量语义匹配预写的 `reasoning + answer`，按设定速率逐字输出 | 聊天页 |
| 3. 假 AI 编程 Agent | 同样的匹配逻辑，但输出终端式工具调用、文件列表和内置的成品代码 | `/agent` |
| 4. 固定拒绝词 | 匹配不到任何剧本时，输出统一拒绝语 | 自动兜底 |

模式 2 的「概率」由本地匹配 + 权重随机实现：分数接近的几条剧本会进入候选池，按 `weight × score³` 抽取，所以同一个问题偶尔会得到不同但合理的回答。每条剧本还可以写 `variants`（多组 `reasoning + answer`），命中后从变体里再随机抽一组，思考和答案都能每次不一样。以后想接真实 LLM 做语义判断，只需要替换 `server/engine.js` 里的 `matchScenario()`。

## 匹配是怎么工作的

分四层，从快到慢：

1. **字面倒排**：用户输入里直接出现某个 trigger（忽略空格、标点、大小写）时直接命中，不再跑模型。T1 起走 bigram 倒排候选 + 精排，不再全表扫描，实测 p95 ≤ 5ms。
2. **中文二元组 Dice**：在倒排给出的候选集内做模糊匹配。
3. **本地向量语义（ANN）**：词法最优分低于 `LITERAL_HIT=0.72` 时才启动，把输入编码成 768 维向量，经 IVF-PQ（`m=64/ksub=64`）混合候选池召回 top-k，再把余弦映射成分数与词法结果合并。只有真正的长尾问法才付这一次编码 + 检索。
4. **加权随机**：分数接近的候选按 `weight × score³` 抽一条，避免每次都一模一样。

匹配决策红线（不可改）：`literal || mapped <= bestLexical.score ? lexical : semantic`；`LITERAL_HIT=0.72`、`SEMANTIC_CEILING_SCORE=0.92` 是常量；同分随机池参数 `margin=0.05 / maxCandidates=3` 固定。

性能（1,143,472 条索引文本，CPU 单机，2026-12-22 实测，语义路径含一次编码）：

| 路径 | 规模 | p50 / p95 |
|---|---|---|
| 字面命中（词法层） | 全量 1,143,472 条 | 2.49 / 3.65 ms |
| 语义兜底（端到端，chat） | 抽样 600 条 | 31.6 / 37.0 ms |
| 语义兜底（端到端，agent） | 抽样 200 条 | 17.5 / 21.7 ms |

冷启动（缓存命中）约 5.3s；稳态常驻 RSS 约 2.1GB（长跑进程连续多次 reload 后旧向量缓冲回收滞后、RSS 会单调膨胀，建议批量变更后重启，详见 `docs/scale2-batches.md` 第 6 节）。搜索探测量按 √N 自动推导（1,143,472 条时 `nlist≈756`、`probeRows≈14.5 万行`）；1.11M 时已对 baseline / probeRows×2÷2 / nprobe=64 / globalR=2048 五组参数复测，idRecall 与 decisionRecall 全部为 1.000，维持 auto 参数。

阈值在 `data/config.js`（两个 threshold 含义不同）：

```js
matching: {
  threshold: 0.62,      // 最终合并分门槛；语义映射最低分 floor 也是 0.62
  margin: 0.05,
  maxCandidates: 3,
  semantic: {
    enabled: true,
    backend: 'ann',
    threshold: 0.735,    // 余弦准入门槛（不是最终分数门槛；291k→338k 复校由 0.72 上调）
    ceiling: 0.76,       // 余弦达到这个值即满分语义命中
    floor: 0.62,         // 语义命中映射后的最低分
    minChars: 2,         // 太短的输入不走向量
    topK: 64,
    ann: { nlist: 'auto', m: 64, ksub: 64, nprobe: 0, probeRows: 'auto', globalR: 1024, clusterC: 32 },
  },
}
```

- `semantic.threshold=0.735` 是 338,573 条规模复校值：291k 首校取 0.72（当时非字面正例最低余弦 chat 0.7569 / agent 0.9169，干净负例最高 chat 0.7187 / agent 0.7092）；338k 时垃圾最近邻余弦升到 0.7239 越过 0.72 造成 3 条误触发，故上调 0.735（正例侧余量 0.0105、拒绝侧余量 0.0111）。
- 想更严格就调高 `semantic.threshold`；想更宽松就调低（放宽会明显增加垃圾提问误触发的概率）。改完重启生效。
- 朋友问得「怪」但意思对（「今天风大不大」→ 天气）能命中，问得完全不相关（「珠穆朗玛峰多高」）仍然走拒绝词。
- 想完全关掉语义层，把 `enabled` 设为 `false`，降级成纯关键词 + 二元组匹配，其它功能不受影响；也可用 `backend: 'exact'` 回滚到全量精确比较。

## 快速开始

要求 Node.js 18+。

```bash
cd Fake-AI-Prank
npm install
npm start
```

`npm install` 会装 `onnxruntime-node`（约 100MB，含各平台二进制），模型权重已经放在 `models/` 里，不需要另外下载。

Windows 也可以直接双击 `start.bat`。

启动后：

- 聊天页：`http://localhost:3000/`
- Agent：`http://localhost:3000/agent`
- 后台：`http://localhost:3000/admin`
- 后台默认密码：`prank123`
- 启动日志不再回显密码；同一来源连续 5 次登录失败会锁定 30 秒。
- 页面入口 `/`、`/agent`、`/admin` 按来源 IP 限流（每分钟 120 次，超出返回 429）；`/health` 与 `/api/info` 不限流。
- 后台密码只保留在当前页面内存中（用于 socket 断线重连后的静默重认证），不写入 `sessionStorage` / `localStorage`；刷新或关闭后台页面后需要重新输入。

终端里会打印局域网地址，例如：

```
聊天页 : http://localhost:3000/
局域网 : http://192.168.1.23:3000
```

把局域网地址发给朋友（同一 WiFi 下），或者在后台点「复制聊天链接 / 复制 Agent 链接」。

> 第一次启动 Windows 可能弹出防火墙提示，需要允许 Node.js 访问专用网络，否则手机打不开。

## 怎么整蛊

### 模式 1：真人躲在后面

1. 打开 `/admin`，登录。
2. 让朋友打开聊天链接，或者自己先打开聊天页。
3. 在后台左侧选中朋友的会话，把「会话模式」改成 **真人躲在后面**。
4. 朋友发消息后，后台会收到提醒；在底部输入框以 Nova 的身份回复。
5. 可选：展开「附带思维链」，填几行假的内心独白，朋友那边会先逐字显示思考过程，再显示答案。
6. 「延迟」控制朋友看到「正在思考」的时长。

> 底部的回复框**只在真人模式下可用**。其它模式下它会变灰并提示「Nova 会自动回复」，避免把它误当成聊天输入框——在这里打的字会作为 Nova 的回复直接发出去，不会得到回答。

### 模式 2：固定聊天剧本

1. 后台把会话模式设为 **普通聊天（剧本）**。
2. 朋友问「你是谁」「今天天气怎么样」「我失恋了」之类，会自动匹配剧本；内置 **151,320 个**聊天剧本（1,029,892 条触发词/示例文本），覆盖网络梗、校园、职场、生活、美食健康、游戏、数码、情感、文娱、旅行运动、理财法律、笑话、知识、节日宠物等方向。
3. 匹配不到就输出固定拒绝词。
4. 后台右侧可以实时调整「回答速度」和「思维链速度」，单位是字/秒（近似 token 速率）。
5. 也可以在后台直接「注入并播放」某条剧本，用来测试。

### 模式 3：假 AI 编程 Agent

1. 把 Agent 链接发给朋友：`http://你的IP:3000/agent`。
2. 朋友说「写一个待办应用」「写个 Python 爬虫」「做个贪吃蛇」。
3. 界面是常见的 Agent 对话形式（类似 Claude Code / Codex）：朋友的话是一轮，Nova 先折叠显示「已思考 N 秒」，再逐条列出 `Read` / `Write` / `Bash` 工具调用和输出，最后给结论。
4. 生成的代码以文件卡片的形式直接出现在对话里，带文件名、语言标记和「复制 / 下载」。
5. 后台同样可以调整输出速度、注入剧本。

目前内置 **16,182 个** Agent 剧本（113,625 条触发词/示例文本），覆盖前端网页、后端接口、脚本工具、数据分析、小游戏/H5、文档设计、运维移动端、杂项任务八个方向（详见 `data/agent/` 下的分类模块）。

### 模式 4：固定拒绝词

在 `data/config.js` 里改：

```js
fallback: {
  refusal: '抱歉，我无法协助这个请求。',
  reasoning: ['...'],
  delayMs: 900,
}
```

## 明暗主题

三个页面右上角都有一个 ☀ / ☾ 按钮，点一下切换深色/浅色。

- 第一次打开时跟随系统设置（`prefers-color-scheme`）。
- 手动切换后会记在 `localStorage`，三个页面共用，刷新不丢。
- 系统设置变化时，如果没手动选过，会自动跟随。
- 深色主题的样式在 `app.css` / `agent.css` / `admin.css`，浅色覆盖全在 `css/theme.css`，改主题只需要动这一个文件。
- 手机浏览器地址栏颜色也会跟着变（`<meta name="theme-color">`）。

## 目录结构

```
Fake-AI-Prank/
  server/
    index.js       Express + Socket.IO，会话、流式输出、后台事件
    engine.js      匹配调度 + 合并决策 + 加权随机 + 加载剧本
    lexical-index.js 触发词倒排（bigram 候选 + Dice 精排）
    embedder.js    本地向量模型：BERT 分词 + ONNX 推理
    semantic.js    语义索引总控：manifest/分片/ANN 加载、增量重建
    ann-backend.js ANN 后端选择/参数推导/文件读写/混合检索
    ann-ivfpq.js   IVF-PQ 训练与 ADC 检索（纯 JS）
    oplog.js       后台操作日志（data/operations.json）+ 撤销（P5）
    store.js       分片持久化：原子写、索引对账、损坏隔离、LRU 缓存
    pacing.js      打字机节奏：起手停顿 / 标点停顿 / burst / 卡顿
  models/
    bge-base-zh-v1.5/
      onnx/model_quantized.onnx   int8 量化权重，约 98MB（768 维）
      vocab.txt                   分词词表
    bge-small-zh-v1.5/            保留的旧模型（回退用）
  data/
    config.js       品牌、密码、速度、匹配阈值、拒绝词
    load-dir.js     分类数据加载器（读 data/<name>/*.js 并拼接）
    chat.js         模式 2 聚合入口 -> data/chat/*.js
    agent.js        模式 3 聚合入口 -> data/agent/*.js
    chat/           聊天剧本分类模块（meme / greet / campus-* / work / life / food / game / tech / emo / social / ent / trip-sport / money-law / joke / know / fest-pet …）
    agent/          Agent 剧本分类模块（frontend / backend / script / data / miniapp / docs / devops / misc）
  public/
    index.html      聊天页
    agent.html      Agent 页
    admin.html      后台
    js/             三个页面的前端逻辑
    css/            样式（theme.css 是浅色主题，blocks.css 是工具/文件卡片）
    js/theme.js     明暗主题切换
  scripts/
    smoke.js        端到端冒烟测试（自起临时服务 + 临时存储）
    rooms-check.js  多房间门禁（自起临时服务 + 临时存储）
    tune.js         匹配调参：334 条真实用例（chat 254 + agent 80）
    threshold-scan.js 阈值扫描：正例最低余弦 / 负例最高余弦 / 安全边际
    false-trigger-check.js 误触发抽检：锚点命中与纯语义误触发分开统计
    oplog-check.js  操作日志 + 撤销门禁
    data-check.js   数据体检：id/字段/变体/触发词重复
    data-batch-check.js 批次规范：唯一性/近重复/自命中预检
    self-hit.js     抽样自命中：默认触发词口径，可选 examples 观察
    build-index.js  语义索引构建/增量重建（支持断点续跑）
    gen-batch.js    数据生成批次工具；embed-worker.js 嵌入 worker
    perf-index.js   索引延迟基准；lexical-check.js 词法层自检
    fix-duplicates.js 重复触发词去重工具
  .cache/           语义索引缓存 v3（manifest + int8 分片 + ANN），自动生成，可删但会全量重建
```

## 添加剧本

### 聊天剧本

新内容请写到 `data/chat/<分类>.js`（文件名按字母序拼接，`load-dir.js` 自动加载）；`data/chat.js` 只是聚合入口，不要往里塞条目。支持两种写法：完整对象，或一行一条的紧凑数组行。

完整对象写法：

```js
{
  id: 'my-scenario',
  title: '我的剧本',
  triggers: ['触发词1', '触发词2', '一段完整问法'],
  examples: [
    '这是一种问法',
    '这是另一种意思相同但字面上完全不同的问法',
  ],
  weight: 1,
  reasoning: [
    '先判断用户在问什么。',
    '确认信息是否足够。',
    '给出简洁回答。',
  ],
  answer: '这里是最终答案。',
  // 可选：同一问题的多组思考与回答，命中后随机抽一组
  variants: [
    { reasoning: ['换一种思考路径。'], answer: '变体答案一。' },
    { reasoning: ['再换一种。'], answer: '变体答案二。' },
  ],
}
```

`variants` 只需要写要变化的字段（`reasoning` / `answer` / `delayMs`），没写的回落到顶层；旧格式（只有顶层 `reasoning`/`answer`）继续可用。

紧凑行写法（推荐批量添加时使用，加载时自动展开）：

```js
module.exports = [
  ['my-scenario', '我的剧本', ['触发词1', '触发词2'], ['一种问法', '另一种问法'],
   ['先判断用户在问什么。'], '这里是最终答案。',
   [['换一种思考路径。', '变体答案一。'], ['再换一种。', '变体答案二。']]],
];
```

行格式：`[id, title, triggers, examples, reasoning, answer, variants?, weight?, toolCalls?, files?]`。其中 `variants` 元素可以是 `[reasoning, answer]`，也可以只写答案字符串（reasoning 回落顶层）；Agent 模块用第 9/10 个字段写 `toolCalls` / `files`，元素形如 `[tool, arg, output]`、`[path, language, code]`。

匹配规则：

- 用户输入包含某个 trigger（忽略空格、标点、大小写）时得分较高。
- 否则用中文字符二元组 Dice 相似度做模糊匹配。
- 还没有强信号时，用本地向量模型把输入和所有 trigger / example 做语义相似度比较。
- 分数低于 `threshold` 就走拒绝词。
- 分数在 `margin` 范围内的候选项按权重随机。

`triggers` 和 `examples` 的区别：

| | `triggers` | `examples` |
|---|---|---|
| 参与字面包含匹配 | 是 | 否 |
| 参与二元组 Dice | 是 | 否 |
| 参与向量语义匹配 | 是 | 是 |

所以 `triggers` 放短词和常见说法，`examples` 放「意思一样但字面完全不同」的完整句子。想让某个剧本更能听懂人话，加 `examples` 比堆短词更有效——Agent 剧本就是靠这个把「我想记一下每天要做的事情」识别成待办清单的。

提高命中率的办法：多加 trigger、多加 example、多加剧本。改完在后台点「重载剧本」即可，不用重启；服务端检测到 `entrySetHash` 变化后会在后台**增量构建**，只嵌入新增/变更文本，旧索引继续服务，构建完成后原子切换。命令行批量构建/重建用：

```powershell
node scripts/build-index.js --mode all --workers 5   # 支持断点续跑：杀进程后重跑会从 pending 临时文件继续
```

当前 1,143,472 条规模下，单批新增约 47,221 条文本的增量构建实测约 6~7 分钟（以 embedding 为主，ANN 仅追加不重训码本），不存在「改一行数据全量重建数小时」的路径。完整命令与参数说明见 `scripts/build-index.js` 头部注释。

### Agent 剧本

新内容请写到 `data/agent/<分类>.js`，`data/agent.js` 只是聚合入口。完整对象写法：

```js
{
  id: 'my-agent-task',
  title: '我的任务',
  triggers: ['关键词'],
  weight: 1,
  reasoning: ['...'],
  toolCalls: [
    { tool: 'Write', arg: 'index.html', output: '写入 120 行' },
    { tool: 'Bash', arg: 'npm run build', output: '✓ built in 1.2s' },
  ],
  files: [
    { path: 'index.html', language: 'html', code: '<!doctype html>...' },
  ],
  answer: '已经写好，运行 `npm start` 即可。',
}
```

`files` 里的代码会显示在右侧工作区，可以复制或下载。代码字符串建议用模板字符串写，注意转义反引号和 `${`。

**Delete / Rename 工具调用**：`toolCalls` 里除了 Read / Write / Bash / Grep，还支持两类文件操作，它们会真实反映到最终展示的文件列表：

```js
toolCalls: [
  { tool: 'Write', arg: 'index.html', output: '写入 120 行' },
  { tool: 'Rename', arg: 'index.html -> game/index.html', output: '已重命名' },
  { tool: 'Delete', arg: 'temp.txt', output: '已删除' },
],
```

- `Delete` 的 `arg` 为路径，播放后会从右侧工作区移除同名文件卡片；
- `Rename`（或 `Move`）的 `arg` 支持 `old -> new`（也认 `→` / `=>`）或 `old new` 两种写法，会把对应文件的路径改成新名字；
- 路径比较会归一化反斜杠与 `./` 前缀。

## 改品牌和默认参数

`data/config.js`：

```js
brand: { name: 'Nova', model: 'Nova 4.0' },
admin: { password: 'prank123' },
streaming: {
  tokensPerSecond: 28,
  reasoningTokensPerSecond: 70,
  thinkingDelayMs: 900,
},
embedding: {
  modelDir: 'models/bge-base-zh-v1.5',
  fallbackModelDir: 'models/bge-small-zh-v1.5',
},
matching: {
  threshold: 0.62,   // 最终合并分门槛（T6 复校）
  margin: 0.05,
  maxCandidates: 3,
  semantic: {
    enabled: true,
    backend: 'ann',   // ann=IVF-PQ 混合池；exact=全量精确（回滚）
    threshold: 0.735, // 余弦准入门槛（T6 首校 0.72，338k 复校上调）
    ceiling: 0.76,
    floor: 0.62,
    minChars: 2,
    topK: 64,
    ann: { nlist: 'auto', m: 64, ksub: 64, nprobe: 0, probeRows: 'auto', globalR: 1024, clusterC: 32 },
  },
},
```

也可以用环境变量覆盖后台密码：

```powershell
$env:ADMIN_PASSWORD="换成你的密码"; npm start
```

换端口：

```powershell
$env:PORT="3001"; npm start
```

## 测试

```bash
npm run smoke
```

会依次测试：普通聊天、语义匹配、固定拒绝、Agent 文件输出、真人后台回复、持久化恢复。冒烟脚本自己拉起临时服务并使用临时存储目录（`SESSIONS_DIR` / `NOVA_OPLOG_FILE` 均指向临时目录），不写真实 `data/sessions`、`data/operations.json`，结束后自动清理。

```bash
npm run tune
```

不启动服务，直接跑一组「这句话应该命中哪个剧本」的样例，打印每一句在关键词层和语义层的得分。改 trigger / example / 阈值之后跑一下，能看到命中率和误触发数，比瞎调靠谱。

```bash
npm run rooms
```

多房间门禁：同样自己拉起临时服务（临时 PORT / SESSIONS_DIR / NOVA_OPLOG_FILE），验证不同 `sid` 互不串扰、同一 `sid` 共享会话、在线人数与 join ack 一致；末尾打印 `ROOMS_CHECK PASS/FAIL`。

```bash
node scripts/oplog-check.js
```

后台操作日志与撤销的门禁：自起服务（临时 PORT/SESSIONS_DIR），覆盖登录日志、set_mode/settings/inject 撤销、覆盖冲突、reset 不可撤销、重启后日志保留与 undo 不可用、600 条裁剪；末尾打印 `OPLOG_CHECK PASS/FAIL`。

```bash
node scripts/data-check.js --report
```

数据体检（不启动服务）：校验 id 唯一、字段完整、variants/toolCalls/files 结构，并检查跨剧本触发词重复与「包含式抢命中」；退出码非 0 表示有 error。

```powershell
node scripts/self-hit.js --mode both --sample 1000
```

抽样自命中。默认只抽 `triggers`（触发词是唯一性硬契约，要求 100% 自召回）；`examples` 只是语义变体，允许近义条目竞争，可用 `--source both --draws 12` 观察。

```powershell
node scripts/false-trigger-check.js
```

误触发抽检：固定垃圾/越界用例 + 伪随机中文串，每模式 180 条。判定口径：`anchorFired` 指查询真实包含某条 trigger 的字面命中（产品预期，单独统计）；`falseFired` 指词法分低于 0.72 仍被召回的纯语义/模糊词法过线，门禁要求两个模式都为 0。

```powershell
node scripts/threshold-scan.js
```

阈值扫描：在全部 tune 用例上给出非字面正例最低余弦、干净负例最高余弦与安全边际，用于复校 `semantic.threshold`。

## 数据布局

```text
data/
├─ sessions/
│  ├─ <session-id>.json          每个会话一个分片（version / savedAt / session）
│  └─ index.json                 轻量索引（id → mode / updatedAt / count / preview …）
└─ sessions.migrated-<ISO>.json  旧版全量 sessions.json 迁移后的存档
```

- 分片是唯一数据源，索引只是后台列表用的缓存：索引丢失或写坏会自动扫描分片重建，启动时也会对账（补齐缺失、清理多余、校验分片能否解析），不会因为索引坏了起不来。
- 单个分片损坏 → 原文件改名 `<id>.corrupt-<ISO>.json` 后跳过该会话，其他会话照常恢复。
- 从 P1 升级：启动时若发现旧的 `data/sessions.json` 非空，会逐条迁入分片，然后把旧文件改名为 `data/sessions.migrated-<ISO>.json` 保留（不删除）。旧变量 `SESSIONS_FILE` 仍可用来指定迁移源。
- 生产/测试目录可用 `SESSIONS_DIR` 覆盖；内存缓存上限用 `NOVA_SESSION_CACHE_MAX` 覆盖（默认 100）。
- 操作日志路径可用 `NOVA_OPLOG_FILE` 覆盖（默认 `data/operations.json`）；冒烟与门禁脚本一律使用临时路径，不会写进真实日志。

## 后台操作日志与撤销

- 所有后台管理动作（登录、切模式、改设置、注入剧本、真人代答、清空会话、删除会话、重载剧本）会写入 `data/operations.json`（结构 `{version:1, savedAt, ops:[...]}`），上限 500 条，超出丢最旧（写一行 `[oplog] pruned N`）。文件损坏时备份为 `operations.corrupt-<ISO>.json` 并降级为空，不阻塞启动。
- 日志只含元数据：不记录密码、不记录访客消息全文、不记录 assistant 完整答案；文本型 detail 截断到 40 字。
- 可撤销的操作：`set_mode` / `settings` / `inject` / `reply`。reset / delete / login / reload 不可撤销；进程重启后 undo 一律不可用（快照不落盘，返回 `已过期` 类错误）。
- 前端后台页新增「操作日志」面板（`#opsList`）：进入后台即拉取（`admin:ops:list`），收到 `admin:ops_changed` 重拉；[撤销] 按钮仅在 `undoable && !undone` 时显示。

## 已知限制

- ~~会话存在内存里，没有数据库~~ **已解决**：会话按「每会话一个分片」落盘到 `data/sessions/<id>.json`，另有一份轻量索引 `data/sessions/index.json` 供后台列表使用；服务端重启后按需懒加载，不再启动即载入全部历史。写入是原子的（临时文件 + `rename`），每次只重写被修改的那个分片，200ms 防抖，进程退出前同步 flush；单个分片损坏只备份成 `<id>.corrupt-*.json` 并跳过该会话，不影响其他会话；索引损坏会按分片扫描重建，不阻塞启动。内存里默认最多保留 100 个会话对象，空闲会话超出上限会先写盘再卸载。上限 500 个会话、单会话 300 条消息。
- 没有数据库，没有多用户权限系统，默认密码请务必改掉。
- 语义层是「句向量相似度」，不是真正的意图理解。问法特别绕、或者剧本本身没覆盖的话题，仍然会落到拒绝词——这通常说明该加剧本了，不是模型不行。
- 向量模型只认它见过的东西：中文很稳，夹太多英文缩写或网络黑话会掉分。
- 免安装分词器是自己实现的 BERT WordPiece，够用但没做全角/异体字归一化。
- 首次启动/改动数据后会重建语义索引，缓存为 `.cache/semantic-index.v3`：`manifest.json` + int8 分片（当前 1,143,472 条共 153 片）+ 每模式一份 IVF-PQ ANN 二进制。manifest 命中且模型/`entrySetHash` 一致时直接加载（冷启动约 5.3s）；数据变化走增量构建，构建期间旧索引继续服务，完成后原子切换。删掉 `.cache/` 会触发全量重建（embedding 吞吐随 worker 数变化，8 个 embed worker 处理约 47,221 条新文本耗时 6~7 分钟，可据此估算）。旧版 `.cache/semantic-index.v2` 与扩容前的 v3 备份保留在临时目录作为回滚路径。
- 局域网 HTTP 下浏览器可能不提供 `crypto.randomUUID`，此时改用 `crypto.getRandomValues` 生成同等强度的随机会话 ID（不退回 `Math.random`）。
- 后台页面在窄屏（<900px）会隐藏右侧控制栏，回复框仍然可用。
- 「token 速率」实际按字符数近似，不是真实 tokenizer。
- 公开到公网前请自己做鉴权、HTTPS 和访问控制；这个项目只适合局域网玩笑。

## 多房间与邀请

- **链接格式**：`/?sid=<房间ID>`。同一链接多人围观同一个 AI，即相同 `sid` 的多个浏览器窗口/标签页会进入同一个会话房间。
- **在线人数口径**：`session.online`（socket 连接数，含自己，**不含**后台管理员）。受害者端顶栏在线人数标签页来源于服务端 `session:state` 负载，不得本地累加。
- **后台房间概览**：后台会话列表上方显示「房间 N · 在线 M 人 · 空房间 K」（空房间指 online 为 0），随 `admin:sessions` 刷新。

## 后续可以加

- 向量检索已完成 IVF-PQ + 混合候选池落地并扩容到 1,143,472 条：`m=64/ksub=64`、`nlist/probeRows` 按 √N 自动推导、`globalR=1024/clusterC=32`、`topK=64`；终态复测 idRecall/decisionRecall 均为 1.000，端到端语义 p95 chat 37.0ms / agent 21.7ms（见 `docs/scale-million-final-report.md` 与 `docs/scale2-batches.md`）。
- 语音输入、更逼真的打字节奏（TTS 已有朗读按钮）。

## 语义模型与切换

当前默认模型：`bge-base-zh-v1.5`（Xenova int8 ONNX，768 维，约 98MB），向量条数 **1,143,472**（chat+agent 触发词/示例去重后；chat 1,029,854 + agent 113,618 条文本）。缓存为 `.cache/semantic-index.v3`：`manifest.json`（generation、entrySetHash、分片清单）+ 153 个 int8 量化向量分片（每维 1 字节，cosine 误差 ~1e-3）+ 每模式 IVF-PQ ANN 二进制，实测约占 990MB 磁盘。

- 切换模型：修改 `data/config.js` 的 `embedding.modelDir`，或启动时设置环境变量 `NOVA_EMBED_MODEL_DIR`（优先级更高）。模型或 `entrySetHash` 变化会触发重建/增量构建。
- 回退：`embedding.fallbackModelDir` 默认指向 `models/bge-small-zh-v1.5`；主模型缺失/加载失败时自动尝试回退，仍失败则降级为纯关键词+二元组匹配（服务不崩）。
- 检索后端：`backend: 'ann'`（默认，IVF-PQ 混合候选池）或 `backend: 'exact'`（全量精确，回滚/对照用），也可用 `NOVA_SEMANTIC_BACKEND` 覆盖。
- 阈值校准：291k 首校（T6）取 `semantic.threshold=0.72`；338,573 条（第 101 批入库后）复扫发现垃圾最近邻余弦升到 0.7239 越过门槛造成 3 条误触发，遂上调为 **0.735**（正例侧留 0.0105、拒绝侧留 0.0111），此后 M2/M3 复扫保持；`matching.threshold=0.62`、`ceiling=0.76`、`floor=0.62`。命中 254/254 + 80/80，误触发 0。详见 `docs/scale-million-final-report.md`。

## 许可证

本项目采用 [Apache License 2.0](LICENSE)（Copyright 2026 ReSerendipity）开源。

## 更多文档

- [docs/data-batches.md](docs/data-batches.md)：T2 数据批次与自检记录
- [docs/perf-baseline.md](docs/perf-baseline.md)：T0 性能基线与复现口径
- [docs/ann-benchmark.md](docs/ann-benchmark.md)：T3 ANN 选型实验报告
- [docs/scale-million.md](docs/scale-million.md)：百万级语料扩展任务书
- [docs/scale-to-1m-plan.md](docs/scale-to-1m-plan.md)：百万级扩容计划书
- [docs/scale2-batches.md](docs/scale2-batches.md)：scale2 扩容批次台账
- [docs/scale-million-final-report.md](docs/scale-million-final-report.md)：规模化最终量化报告
- [docs/agent-contract.md](docs/agent-contract.md)：公开 Agent 契约（v2，与治理模板逐字节一致）

## English

**Nova (Fake-AI-Prank)** is a LAN-only "fake AI" chat prank tool: every reply, chain-of-thought text, tool call and code snippet is pre-written and streamed at a configurable typing speed. It has four modes — a human operator replying from the admin console, a fixed scripted chat responder, a fake coding-agent page (`/agent`) and a fixed refusal fallback. The only real model is a local 98 MB Chinese sentence-embedding model (`bge-base-zh-v1.5`, 768-dim, int8 ONNX) that never generates text; it only picks the closest scripted scenario from 1,143,472 indexed texts, fully offline. Run it with Node.js 18+: `npm install && npm start`, then open `http://localhost:3000/` (chat), `/agent` or `/admin` (default admin password `prank123`). It is meant only for consensual jokes among friends; licensed under Apache-2.0.
