# Nova 百万级语料扩展任务书（Agent 交接）

> 基线时间：2026-12-20。万级扩展已完成：10,211 条剧本 / 74,686 条索引文本，全部门禁绿灯。
> 本文档用于把 `C:\Users\HONOR\repo\fake-ai-prank` 继续扩展到 **≥1,000,000 条索引文本**，并要求匹配质量门禁不退化、单次查询延迟可控、后续加数据不再需要小时级全量重建。
> 读者是下一个接手的 Agent：请先完整读第 1、2、3、5 章再动手，第 6 章的工单可以直接当任务清单用。

---

## 1. 项目背景

### 1.1 项目是什么

Nova（仓库名 `fake-ai-prank`）是一个**假 AI 整蛊应用**：朋友以为在跟真 AI 聊天，实际所有回答都来自预写的剧本库；另有一个「假编程 Agent」模式会表演写代码。技术栈与运行方式：

| 项 | 值 |
|---|---|
| 运行时 | Node.js（当前 v24.18.0），Express + Socket.IO |
| 向量模型 | 本地 `bge-base-zh-v1.5`（768 维，int8 量化 ONNX，约 98MB），onnxruntime-node 纯 CPU 推理 |
| 默认端口 | 3000（聊天页 `/`、Agent `/agent`、后台 `/admin`） |
| 启动 | `npm start` / `start.ps1` / `start.bat`；开发用 `npm run dev` |
| 数据 | `data/config.js`（阈值/流式/密码等）+ `data/chat/*`、`data/agent/*`（紧凑行格式的剧本文本） |
| 版本控制 | **当前目录不是 git 仓库**（只有 `.gitignore`）。未经用户明确同意不得执行 git 提交 |

### 1.2 四种模式

1. 真人代答（后台接管，`human`）
2. 固定聊天剧本（关键词 + 二元组 + 本地向量语义，`chat`）
3. 假编程 Agent（`agent`，带工具调用与文件输出表演）
4. 固定拒绝词（匹配失败时输出 `fallback.refusal`）

本任务只涉及模式 2/3 的**数据规模与检索实现**，不得改变模式 1/4 的行为，也不得改变访客端可见的字段。

### 1.3 当前状态基线（开工前必须逐项复现，偏差 >20% 要先查原因）

| 指标 | 实测值 | 来源 |
|---|---|---|
| 聊天剧本 | 8,141 条 | `data-check.js` |
| Agent 剧本 | 2,070 条 | `data-check.js` |
| 剧本合计 | 10,211 条 | — |
| 索引文本（triggers + examples） | chat 57,512 + agent 17,219 = 74,731 行 | `data-check.js` |
| 去重后向量 | **74,686 条** | 语义索引 `info().triggers` |
| 唯一触发词 | 32,800 + 9,722 = 42,522 个 | `data-check.js` |
| 变体（variants） | 7,336 + 1,718 = 9,054 组 | `data-check.js` |
| 索引缓存 | `.cache/semantic-index.v2`，59,475,039 字节（约 56.7MB） | int8 对称量化二进制 |
| 冷启动读缓存 | 约 3.0~3.8 秒（`initMatcher`） | 实测 |
| 全量重建耗时 | 1,954,867ms ≈ 32.6 分钟（74,686 条文本） | 实测日志 |
| 折合单条文本嵌入成本 | 约 26ms/条（batch=32，含内部 16/批的 ONNX 推理） | 计算值 |
| 语义单次检索 | chat（57,506 行）150~200ms；agent（17,219 行）约 50ms | 实测 |
| 点积吞吐基准 | Float32Array 单累加器：57,506×768 用时 152.75ms（约 2.66µs/行） | 点积基准实测 |
| 匹配阈值 | `threshold 0.70 / ceiling 0.76 / floor 0.62` | `data/config.js`，由 `threshold-scan.js` 在 89 用例上校准 |
| 阈值校准数据 | minHitCosine=0.7145，maxRejectCosine=0.6858，safetyMargin=0.0142 | `threshold-scan.js` 输出 |
| 质量门禁 | tune 69/69 + 20/20、误触发 0；smoke 全过；rooms 24/0；oplog 46/0；data-check errors=0 | 见第 7 章命令 |
| 自命中抽样 | chat 360/400 = 90.0%，agent 375/400 = 93.8%（seed 7，最多 6 次抽样） | `scripts/self-hit.js` |

### 1.4 匹配链路（代码级事实，改造时必须保持语义）

入口：`server/engine.js` 的 `matchScenario(query, mode, options)`。

1. **归一化** `normalize()`：转小写、删除所有非字母数字字符（中文保留）。
2. **词法打分** `scoreScenario()`：对该场景的每个 trigger 取
   `max(substringScore, diceCoefficient × 0.92)`。
   - `substringScore`：仅允许「用户输入包含 trigger」（不允许反向包含）；中文 trigger ≥2 字，拉丁 trigger ≥4 字且需词边界；得分 `0.72 + 0.25 × (trigger长度/query长度)`。
   - 常量 `LITERAL_HIT = 0.72`：词法最高分 ≥0.72 即视为字面命中。
3. **语义兜底**：仅当 `bestLexical < 0.72`、`q.length ≥ minChars(2)`、索引 ready 时，才调用 `embedder.embed([query])` 得到 768 维向量，交给 `semantic.score(mode, vector)`，把每个场景的最高余弦经 `mapCosine()` 线性映射到 `[floor, 0.92]`（`SEMANTIC_CEILING_SCORE = 0.92`）。
4. **合并决策（不可漂移的红线）**：`literal || mapped <= bestLexical.score ? lexical : semantic`，即语义分数只有严格高于词法最高分时才能翻盘。
5. **随机池**：分数 ≥ `max(matching.threshold=0.5, top.score - margin=0.05)` 的候选截断到 `maxCandidates=3`，按 `weight × score³` 加权随机；连续两次同一条目会被乘以 0.75 降权。

其他关键实现事实：

- `server/semantic.js`：当前是**全量精确比较**（逐行点积 + Map 聚合），返回**每个场景 id 的 Map**；顶部注释记录了早期 IVF 实验（1,351 条时 IVF 反而慢 30%~300%），并明确「候选池变大后必须重新测量」。
- `server/embedder.js`：BERT WordPiece 分词（自实现）、均值池化 + L2 归一化；`BATCH_SIZE = 16`，`intraOpNumThreads = min(4, CPU核数-1)`；首次 `init()` 会预热一次。
- `data/load-dir.js`：按文件名排序读取 `data/<name>/*.js` 并拼接；支持紧凑行格式 `[id, title, triggers, examples, reasoning, answer, variants?, weight?, toolCalls?, files?]`；每次调用清 require 缓存。
- `engine.reloadData()`（后台 `admin:reload`）：重载 config 与数据后**后台异步重建索引，重建完成前继续用旧索引**。
- 语义缓存 `hashEntries()`：只哈希 `modelTag + 每条 entry 的 (mode,id,text)`。**改 config 阈值不会失效；改任何一条数据都会导致缓存失配 → 全量重建。**

### 1.5 关键文件地图

| 文件 | 作用 |
|---|---|
| `server/engine.js` | 匹配主链路、配置读取、数据加载与热重载 |
| `server/semantic.js` | 向量索引构建/缓存/全量打分（本次要动的主文件） |
| `server/embedder.js` | 分词 + ONNX 句向量推理 |
| `server/index.js` | HTTP/Socket.IO 服务、启动流程、`/health` |
| `data/config.js` | 品牌、密码、流式节奏、embedding、matching、fallback |
| `data/load-dir.js` | 分类模块加载与紧凑行展开 |
| `data/chat/*.js`（38 个）、`data/agent/*.js`（17 个） | 剧本数据模块 |
| `scripts/tune.js` | 89 条回归用例（chat 69 + agent 20） |
| `scripts/threshold-scan.js` | 阈值网格扫描与推荐 |
| `scripts/data-check.js` | 数据体检（重复 trigger、errors/warnings） |
| `scripts/self-hit.js` | 抽样自命中检查 |
| `scripts/smoke.js` | 端到端冒烟（自建临时服务与临时存储） |
| `scripts/rooms-check.js` / `scripts/oplog-check.js` | 房间隔离、后台操作日志门禁 |
| `README.md` | 已有完整的架构与调参说明，改造后必须同步更新 |

---

## 2. 目标定义（什么叫“达到百万级别”）

### 2.1 规模目标（L1）

- **主指标**：语义索引中的文本条数 ≥ **1,000,000**（triggers + examples 去重后）。
- 换算关系：当前平均每个剧本对应 74,731 / 10,211 ≈ 7.3 个文本，即约 **13~15 万条剧本**。若数据形态改为每条约 5 个文本，则约 20 万条剧本。**先定数据形态再定场景数**。
- 两个模式都要覆盖：chat 与 agent 分别统计，任一模式不得为 0 或象征性几百条。

### 2.2 延迟目标（L2）

在 18 逻辑核 CPU、单机、索引常驻内存的前提下：

| 路径 | 目标 |
|---|---|
| 字面命中（现 0ms 量级） | ≤ 5ms |
| 语义兜底 @1M 条 | p95 ≤ 100ms（含一次句向量编码） |
| ANN 相对暴力检索的召回 | recall@1 ≥ 0.99（对同一查询比较 top1 是否一致） |
| 冷启动（读缓存 + 建索引） | ≤ 60 秒 |
| 端到端首字延迟 | 不劣于当前（当前由流式 pacing 主导，见 `config.streaming`） |

### 2.3 构建与维护目标（L3）

- 新增一批数据（≤5 万条文本）后，**10 分钟内**线上可用新数据，且期间旧索引继续服务、请求不被阻塞。
- 不存在“改一行数据就要 7 小时重建”的路径（现状外推：1,000,000 ÷ 74,686 × 32.6 分钟 ≈ **7.3 小时**）。
- 索引构建可断点续跑、失败可重试，日志里能看到进度。

### 2.4 非目标（不要顺手做）

- 不接入任何外部大模型 API，不上传数据，不引入联网依赖。
- 不改流式节奏、后台权限、房间隔离、操作日志（现有门禁脚本会兜底）。
- 不追求“每条剧本都独一无二语义”，允许同分随机；但要用第 7 章的门槛量化。
- 不把当前 0.70 阈值直接沿用（它是 74k 候选下的校准值，见第 8 章坑 #6）。

---

## 3. 瓶颈分析（基于实测，不是猜测）

### 3.1 词法层：全表扫描，必然先挂

`matchScenario()` 目前对**所有场景**逐个 `scoreScenario()`，即单次查询的词法成本 ≈ `场景数 × 平均每条 trigger 数`。10,211 条场景时尚可（亚毫秒），但按 L1 目标约 13~20 万条场景，即使每条 trigger 只做一次 `indexOf`，也是 **10^6~10^7 次级操作**，必然突破 100ms 预算。**这是第一优先级改造点，早于向量索引。**

### 3.2 语义层：O(N×D) 全量点积

实测 57,506 行 × 768 维 = 152.75ms ⇒ 每万行约 26.6ms ⇒ 1,000,000 行约 **2.7 秒/次**。另外 `semantic.score()` 返回全量 Map，`mergeSemantic()` 再遍历一遍，内存与 GC 压力随 N 放大。

内存：float32 全精度 1M × 768 × 4B ≈ **2.9GiB**（还没算分片/拷贝峰值），必须量化或压缩。

### 3.3 构建层：嵌入成本线性放大

74,686 条 ≈ 32.6 分钟 ⇒ 1,000,000 条 ≈ 7.3 小时（单进程、batch=32）。其中 `BATCH_SIZE=16`、`intraOpNumThreads=4`，机器有 18 逻辑核，**理论上有并行空间，但必须先实测再设计**（见 T0/T5）。

### 3.4 数据层：冲突与模糊随规模恶化

- `data-check.js` 的重复 trigger 检查在大数据量下会更重；生成侧必须自带唯一性约束。
- 万级时自命中已是 90.0%/93.8%（同义近邻互相抢答）。规模 ×10 后若不干预，模糊会显著加剧。

---

## 4. 目标架构（建议方案，允许被实测推翻）

### 4.1 词法索引：候选收集与精排分离

- **候选收集**：把 trigger 建立多级索引，避免全表扫描。可选：
  - 字符 bigram 倒排（中文友好，直接复用现有 `bigrams()`）：查询 bigram → 候选 trigger 集合，再做包含判断；
  - Aho-Corasick 多模式自动机（若节点数可控，匹配速度最快，但需评估 42k→数百万模式的内存）；
  - 前缀 trie（仅加速“包含”方向，对 Dice 无帮助）。
- **精排**：只在候选集（预计 < 数百条）上跑现有 `substringScore` / `diceCoefficient`，保持打分公式完全不变。
- **兼容性要求**：新增索引不得改变任何得分；用「同 query 下新旧实现的候选 id 集合 diff = 0」作为验收（见 T1）。

### 4.2 向量索引：先测量，再选型

候选方案与适用条件（**禁止凭旧结论拍板**，`server/semantic.js` 注释里的 IVF 结论只在 1,351 条时成立）：

| 方案 | 1M 条内存 | 预期延迟 | 备注 |
|---|---|---|---|
| 全量 float32 | ≈2.9GiB | ≈2.7s | 不可接受 |
| 全量 int8 标量量化 | ≈768MB | 仍 ≈秒级 | 省内存不省时间；且实测内存态 int8 点积**比 float32 更慢**（见第 8 章坑 #2） |
| IVF-PQ（倒排 + 乘积量化） | 数十~数百 MB | 个位数~几十 ms | 需要训练码本（用真实数据子集），调 nprobe 平衡召回/延迟 |
| HNSW（float32/int8） | 1~3GB | 个位数 ms | 构建慢、内存大，但召回好 |
| HNSW + PQ 重排 | 百 MB 级 | 十 ms 级 | 常见生产组合 |

建议实现形态：

- 在 `server/semantic.js` 内增加**后端抽象**（如 `backendExact` / `backendAnn`），`score(mode, vector)` 改为返回 **top-k + 分数**（k 取 16~64），上层 `mergeSemantic()` 逻辑尽量不动；保留 `NOVA_SEMANTIC_BACKEND=exact` 开关用于对照测试与灰度回滚。
- **优先纯 JS 实现**（项目现有依赖全是纯 JS/预编译二进制）。原生 ANN 库（如 hnswlib-node）需要 node-gyp/MSVC 构建链，在 Windows 上风险高，除非用户明确同意否则不引入。
- 量化细节参考现有经验：int8 对称量化步长 1/127；`readCache()` 中 `if (q > 127) q -= 256` 的补码还原逻辑是已修复的 bug，**任何新缓存格式都必须保留该语义**。

### 4.3 缓存格式 v3

v2 是「4 字节头长 + JSON 头 + int8 载荷」，全量单文件。v3 至少需要：

- 支持**分片**（每片独立可加载、可校验）；
- 头部记录：格式版本、模型 tag、条目 hash、量化方式、维度、条数、模式分布、分片清单；
- 支持**追加（append）新分片**而不重写旧数据（配合 T5 增量路径）；
- 保留 v2 读取能力一个版本周期，便于回滚。

### 4.4 数据生产管线

- 生成侧统一走紧凑行格式（`load-dir.js` 的 `expandEntry`），模块按主题切分，单文件建议 ≤ 2 万行；
- 每批出厂前强制三项检查：① `data-check` errors=0（trigger 跨条目唯一）；② 与既有语料的近似重复率低于阈值；③ `self-hit` 抽样通过率 ≥95%；
- 触发词优先“具体短语”，避免大量泛词（“怎么办”“是什么”这类会让候选池爆炸、自命中崩盘）。

### 4.5 索引热更新流程（目标态）

```
新数据文件落盘
  → 后台 worker：本批文本 embed（可并行分片）
  → 生成新分片 + 更新 ANN 索引
  → 原子切换签名（旧索引继续服务直到切换完成）
  → 管理端可见进度与结果
```

---

## 5. 硬约束与红线（违反任意一条即视为任务失败）

1. **匹配决策语义不可变**：`literal || mapped <= bestLexical.score ? lexical : semantic`，以及 `LITERAL_HIT=0.72`、`SEMANTIC_CEILING_SCORE=0.92`、`matching.margin/maxCandidates` 的随机池行为。
2. **对外契约不可变**：`user:message` 的 ack 字段（`matched/source/score/...`）不变；访客端不得出现 `scenarioId/matchScore`（`smoke.js` 有断言）。
3. **数据质量门禁**：`data-check.js` errors 必须为 0（重复 trigger 是 error）；新增数据不得让 tune 出现 miss 或误触发。
4. **服务不中断**：索引构建/切换期间请求必须继续被服务（旧索引兜底），不得出现“重建开始就不响应”。
5. **环境纪律**：只用 PowerShell 7；禁止 bash / `&&` / `grep` / `sed`；CJK 输出先以 UTF-8 落盘再读；长任务用 `Start-Process -WindowStyle Hidden -RedirectStandardOutput/-RedirectStandardError` 分离（前台命令有约 10 分钟上限）；中间文件放 `%TEMP%`，交付后删除临时脚本。
6. **依赖纪律**：优先纯 JS；不引入需要联网下载或上传数据的能力；不擅自加原生模块。
7. **汇报纪律**：遇到基线/数据偏差**不停下确认**，按工单推进并把偏差写进最终报告；门禁未全绿不得宣布完成；只改被要求的范围。

---

## 6. 任务分解（可直接执行的工单）

> 建议顺序：T0 → T1 → T2 → T3 → T4 → T5 → T6 → T7。T0/T1 是所有后续工作的地基；T3 必须在 T4 之前用真实数据子集完成，不得先写代码后补实验。

### T0 基线度量与工具补齐（不改产品代码）

- 目标：把第 1.3 章的实测数字固化成可重复运行的脚本，并补 ANN 对照测量能力。
- 产出：
  - `scripts/perf-index.js`：支持指定文本量 N（10k / 50k / 200k / 1M 抽样），测量点积吞吐、内存占用、不同量化方式的耗时；
  - `scripts/data-batch-check.js`：单批数据的 trigger 唯一性、近似重复率、自命中通过率；
  - `docs/perf-baseline.md`：复现当前 74,686 基线，误差 <20%。
- 验收：报告中每个数字都能用一条命令复现；明确写出测量时的机器负载状态。
- 预估：0.5~1 天。

### T1 词法索引改造（最高优先级）

- 目标：`matchScenario` 不再全表扫描，词法候选收集 < 10ms @13~20 万场景。
- 要点：见 4.1；索引结构本身也要能增量更新（新批次 trigger 只需更新倒排，不重建全表）。
- 验收：
  1. `npm run tune`、`npm run smoke`、`npm run rooms` 全绿；
  2. 构造 1M 场景 fixture（可程序化生成、无需入库），单次查询词法阶段 ≤ 10ms；
  3. 与旧全表实现做候选 id 集合 diff，差异为 0；
  4. `data-check` 行为不变。
- 风险：倒排候选集过大导致精排变慢 → 用候选数直方图监控，必要时加二级过滤（如先按 bigram 命中率截断）。

### T2 数据生产线与批次规范

- 目标：形成可重复的“批量生成 → 自检 → 入库”流程。
- 要点：见 4.4；单批建议 2~5 万条文本；每批必须通过 T0 的自检脚本；模块命名沿用 `data/chat/<主题>-<序号>.js`。
- 验收：连续 5 批数据全部通过自检（errors=0、近似重复率达标、self-hit ≥95%）；有一批不达标时能定位到具体 trigger。
- 风险：模板化生成导致“壳相似”内容 → 在生成器层面做槽位多样性约束（句式/长度/口吻），并在自检里加入 embedding 近重复聚类抽检。

### T3 ANN 选型实验（先实验后编码）

- 目标：在 **≥200,000 条真实文本**子集上，用同一套评测代码对比候选方案。
- 产出：`docs/ann-benchmark.md`，必须包含：recall@1（对比暴力检索）、p50/p95 查询延迟、索引内存、构建耗时、参数敏感性（nprobe/ef/M）。
- 禁止事项：直接引用 1,351 条时代的 IVF 结论；直接上生产代码。
- 验收：给出明确选型与参数区间，以及“什么规模下该换方案”的临界点判断。
- 预估：1~2 天。

### T4 ANN 落地 + 缓存 v3

- 目标：`semantic.js` 具备后端抽象（exact/ann），默认 ann，可回滚 exact；缓存升级为 v3 分片格式。
- 验收：
  1. tune/smoke/rooms/oplog 全绿；
  2. recall@1 ≥ 0.99（同 query 对比 exact 后端）；
  3. @1M 语义检索 p95 ≤ 100ms；冷启动 ≤ 60s；
  4. 内存占用不超过方案预算（在 T3 报告中定义）；
  5. `enabled:false` 时仍优雅降级为纯关键词。
- 风险：ANN 参数在 20 万子集上调好，到 100 万可能漂移 → 用同一 benchmark 脚本回归。

### T5 增量构建管线

- 目标：新批次上线 ≤10 分钟，旧索引全程可服务，支持断点续跑。
- 要点：见 4.5；embed 阶段并行化前先实测多进程/worker_threads 收益（`BATCH_SIZE` 与 `intraOpNumThreads` 已有余量，18 逻辑核）。
- 验收：造一批 5 万条新数据，走完整流程，计时 ≤10 分钟；故意杀掉构建进程后重启能续跑；构建期间 `smoke` 的关键用例仍通过。
- 风险：并行导致内存峰值 → 限制并发 embed 进程数并监控 RSS。

### T6 门禁扩容与阈值复校

- 目标：质量体系适配百万级，而不是只在小样本上好看。
- 要点：
  - `tune.js` 用例扩到 ≥300 条（覆盖新增主题与易混对）；
  - `threshold-scan.js` 在采样候选集上重跑，重新确定 `threshold/ceiling/floor`（当前 0.70/0.76/0.62 仅适用于 74k 候选）；
  - `self-hit.js` 抽样提到每种模式 ≥1000 条，门槛 ≥95%；
  - 新增误触发抽检集（垃圾提问），误触发必须为 0。
- 验收：以上全部通过，并把最终参数写回 `data/config.js` 注释与 README。
- 风险：用例集本身写出偏向 → 保留原始 89 条用例不动，只增不删。

### T7 收尾与交付

- 更新 `README.md`：规模、架构、缓存格式、重建/增量流程、性能预算；
- 删除所有临时脚本与日志（临时报告归档到 `docs/`）；
- 输出最终量化报告：规模、文件数、门禁结果、性能（p50/p95/recall）、已知取舍；
- **停在门禁全绿处等待验收**，不自行扩大改动范围。

---

## 7. 验证与门禁（每个阶段收口时至少跑这些）

```powershell
# 数据体检（errors 必须为 0）
node scripts/data-check.js

# 89 条回归用例（当前基线：chat 69/69 + agent 20/20，误触发 0）
node scripts/tune.js

# 阈值网格复校（改数据或改阈值后必跑）
node scripts/threshold-scan.js

# 自命中抽样（seed 固定，保证可比）
node scripts/self-hit.js --mode both --sample 1000 --draws 6 --seed 7

# 端到端冒烟（自建临时服务/临时存储，不污染 data/sessions）
npm run smoke

# 房间隔离与后台操作日志
npm run rooms
node scripts/oplog-check.js

# 服务健康（应看到 matcher.ready=true 与新 triggers 数）
Invoke-WebRequest http://127.0.0.1:3000/health
```

性能与回归补充（T0 之后）：

- ANN vs exact 的 recall@1 对照（每次改索引参数都跑）；
- 1M 场景词法 fixture 的候选收集耗时；
- 增量批次端到端计时（数据落盘 → 线上生效）；
- 内存占用（RSS）与缓存文件大小。

---

## 8. 已知坑与操作纪律（都是踩过的，别再踩一遍）

1. **缓存补码 bug（已修复，勿回退）**：int8 载荷中负数量化值在 `readCache()` 里必须 `if (q > 127) q -= 256` 还原，否则余弦虚高（曾测出 1.4173 的非法值）。任何新量化格式都要覆盖负数的单元测试。
2. **不要凭直觉上“内存态 int8 点积”**：实测 float32 单累加器 152.75ms，int8 单累加器 194.51ms、4 路展开 190.78ms、8 路 244.69ms（57,506×768）。**int8 内存索引更慢**，省内存不等于省时间。
3. **IVF 结论有时效性**：1,351 条时 IVF 比全量慢 30%~300%，原因是候选簇结构不足；语料变大后必须重新测量（T3 的意义）。
4. **缓存 hash 只含 entries + 模型 tag**：改 config 阈值不会触发重建；**改任何一条数据都会全量重建**（当前 32.6 分钟，1M 时约 7.3 小时）。这就是 T5 必须做增量 append 的原因。
5. **`admin:reload` 语义**：后台重建期间继续用旧索引，这是特性不是 bug；增量管线要保持同样的“不中断”性质。
6. **阈值必须随规模复校**：0.70 是在 74,686 候选 + 89 用例下校准的；候选池放大后垃圾提问的最大余弦整体抬升，沿用旧阈值会误触发。
7. **自命中 90.0%/93.8% 不是 bug**：万级模板语料存在大量语义近邻，同分候选本来就有意加权随机；但必须设 ≥95% 的抽样门槛防止规模放大后崩坏（T2/T6）。
8. **中文输出乱码**：控制台直接打印中文会乱码，结果先以 UTF-8 写入文件再读取（`*> log` 或 `Out-File -Encoding utf8`）。
9. **长任务防超时**：前台命令约 10 分钟上限会被杀（exit 143）；重建/批量嵌入一律 `Start-Process` 分离并重定向日志到 `%TEMP%`。
10. **没有 git**：当前目录不是 git 仓库，不得擅自 `git init`/提交；需要版本留痕就先问用户。

---

## 9. 交付物清单

| 交付物 | 说明 |
|---|---|
| 词法索引实现 + 对照报告 | T1 |
| ANN 后端 + 缓存 v3 | T4 |
| 增量构建管线 | T5 |
| `docs/ann-benchmark.md`、`docs/perf-baseline.md` | T0/T3 |
| 数据批次与自检记录 | T2 |
| 更新后的 `README.md`、`data/config.js` 注释 | T7 |
| 最终量化报告 | T7 |

最终报告建议包含：各模式剧本数与文本数、索引内存/缓存大小、字面与语义路径的 p50/p95、recall@1、门禁逐项结果（tune/smoke/rooms/oplog/data-check/self-hit）、增量批次耗时、阈值与依据、以及已知取舍（例如为了延迟放弃 100% 精确检索、某些近义条目归属随机化）。

---

## 附：一句话交接

先用 T0 的数字证明你理解了现状，再用 T1 拆掉词法全表扫描这颗雷，然后**用真实数据子集做 ANN 选型（T3）再写生产代码（T4）**，最后把所有质量门禁按新规模重跑一遍；任何一步发现与本文档数字偏差超过 20%，写进报告继续推进，不要停下来问“是不是做错了”。
