# T0 性能基线（可复现）

> 度量时间：2026-12-20。机器：Windows 10.0.26300，Node v24.18.0，18 逻辑核，15.5GiB 物理内存。
> 所有命令在仓库根目录 `C:\Users\HONOR\repo\fake-ai-prank` 下执行。
> 说明：度量时机器存在其他负载（Doubao / 妙手 / Taskmgr），CPU 当前时钟约 1.0GHz（远低于最大 4.5GHz），
> 因此绝对值偏慢；本报告同时给出相对比例，便于后续对照。

## 1. 数据规模基线（与 scale-million.md 第 1.3 章逐项对照）

命令：

```powershell
node scripts/data-check.js
```

实测输出：

```json
chat : {"mode":"chat","scenarios":8141,"texts":57512,"variants":7336,"uniqueTriggers":32800,"containmentPairs":9112}
agent: {"mode":"agent","scenarios":2070,"texts":17219,"variants":1718,"uniqueTriggers":9722,"containmentPairs":1259}
warnings = 10386 | errors = 0
```

| 指标 | 文档基线 | 本次实测 | 偏差 |
|---|---|---|---|
| chat 剧本 | 8,141 | 8,141 | 0% |
| agent 剧本 | 2,070 | 2,070 | 0% |
| chat 文本 | 57,512 | 57,512 | 0% |
| agent 文本 | 17,219 | 17,219 | 0% |
| 唯一触发词 | 32,800 + 9,722 | 32,800 + 9,722 | 0% |
| variants | 7,336 + 1,718 | 7,336 + 1,718 | 0% |
| data-check errors | 0 | 0 | — |

## 2. 缓存与冷启动

命令：

```powershell
node scripts/perf-index.js info
node scripts/perf-index.js cache
```

实测：

- 缓存文件 `.cache/semantic-index.v2` = **59,475,039 字节（56.7MB）**，与文档一致。
- 去重后向量条数（`info().triggers`）= **74,686**。
- 冷启动「读缓存 + 建索引」= **4,155ms**（文档 3.0~3.8s，偏差 +9%~+38%，落在可接受区间上沿）。
- 冷启动后 RSS ≈ **711MB**，其中 arrayBuffers ≈ 438MB（Float32Array 74,686×768 约 229MB，其余为 entries/Map 结构开销）。

## 3. 点积吞吐

命令：

```powershell
node scripts/perf-index.js dot  --n 57506 --dim 768 --q 5
node scripts/perf-index.js int8 --n 57506 --dim 768 --q 5
```

实测（合成单位向量，Q=5 取均值）：

| 实现 | ms/查询 | µs/行 | 文档值 | 偏差 |
|---|---|---|---|---|
| float32 单累加器 | 179.08 | 3.114 | 152.75ms（2.66µs/行） | +17.2% |
| int8 内存态（反量化累加） | 166.26 | 2.891 | 194.51ms | -14.5% |

结论：

- 量级一致；本机当前负载下 float32 比文档值慢约 17%，未超过 20% 阈值。
- 本次 int8 直接 `Int8Array` 相乘（不逐字节反量化），比文档记录的「逐字节反量化」实现更快；
  文档坑 #2 的结论（int8 内存态更慢）依赖于具体实现，**新索引不得凭直觉选择 int8 点积**。

## 4. 真实索引检索延迟

命令：

```powershell
node scripts/perf-index.js query --mode chat  --n 20
node scripts/perf-index.js query --mode agent --n 20
```

实测：

| 模式 | 场景数 | 词法全表扫描 p50 / p95 | 语义精确检索 p50 / p95（含 1 次编码） |
|---|---|---|---|
| chat | 8,141 | **125.93ms / 184.74ms** | 191.59ms / 238.13ms |
| agent | 2,070 | 50.07ms / 61.21ms | 69.06ms / 95.89ms |

> **重要偏差（记录并继续）**：文档第 3.1 章称万级场景下词法「尚可（亚毫秒）」，
> 实际测得 chat 词法全表扫描 p50 ≈ **126ms**，p95 ≈ **185ms**，远超预算。
> 原因是 `scoreScenario()` 对每个 trigger 都做 `normalize()` + `diceCoefficient()`，
> 后者每次新建 Map 并做二元组计数，常数极大。**T1 必须优先拆掉这颗雷。**

## 5. 嵌入吞吐与并行扩展性

命令：

```powershell
node scripts/perf-index.js embed --n 512 --batch 16   # 单进程默认
node scripts/perf-index.js embed --n 512 --batch 32
node scripts/perf-index.js embed --n 512 --batch 64
```

单进程实测（30 字中文压测句）：

| batch | ms/条 | 条/秒 |
|---|---|---|
| 16 | 34.49 | 29.0 |
| 32 | 34.47 | 29.0 |
| 64 | 33.43 | 29.9 |

文档值 26ms/条 → 本次偏慢约 +33%（>20%，记录）。原因：压测句更长、机器当前时钟被限到约 1GHz、
且后台存在其他 CPU 占用。**按 34.5ms/条外推，1,000,000 条约需 9.6 小时（单进程）。**

### 5.1 多进程 / 多线程扩展性（T5 前置实测）

用 `scripts/embed-worker.js`（子进程，256 条/片）做了对照：

| 配置 | 进程数 | 每进程线程 | 文本数 | wall | 聚合吞吐 |
|---|---|---|---|---|---|
| t1 | 1 | 1 | 256 | 22.7s | 11.3 条/秒 |
| t2 | 1 | 2 | 256 | 12.8s | 19.9 条/秒 |
| t4 | 1 | 4 | 256 | 7.7s | 33.4 条/秒 |
| t8 | 1 | 8 | 256 | 9.7s | 26.5 条/秒 |
| t16 | 1 | 16 | 256 | 33.9s | 7.6 条/秒 |
| p2t2 | 2 | 2 | 512 | 13.8s | 37.1 条/秒 |
| p4t1 | 4 | 1 | 1024 | 23.8s | 43.1 条/秒 |
| p4t4 | 4 | 4 | 1024 | 34.9s | 29.3 条/秒 |

结论：

- **最优是 4 线程**（单进程或 4 进程×1 线程），聚合上限约 **40~43 条/秒**。
- 超过 4 线程反而变慢（t8/t16 明显劣化），说明当前瓶颈不是核心数，而是单核性能 /
  内存带宽 / ORT 内部竞争；本机 18 逻辑核对 bge-base int8 推理无额外收益。
- 多进程 4×1 与单进程 4 线程吞吐接近，但内存从约 240MB 涨到约 4×250MB。
- **T5 增量管线采用「单进程 4 线程 + 分片 checkpoint」而非多进程**（省内存、无 IPC 复杂度）；
  若未来换到性能更强的机器，再切 4 进程×1 线程。

外推：1,000,000 条 ÷ 40 条/秒 ≈ **6.9 小时**（连续构建）。

## 6. 质量门禁基线

命令：

```powershell
node scripts/rooms-check.js
node scripts/oplog-check.js
npm run smoke
node scripts/self-hit.js --mode both --sample 400 --draws 6 --seed 7
npm run tune
```

| 门禁 | 基线结果 |
|---|---|
| rooms | 24 checks, 0 failed → PASS |
| oplog | 46 checks, 0 failed → PASS |
| smoke | 见 `_dispatch` 既有记录；本基线复跑结果记入最终报告 |
| self-hit | 见最终报告（seed 7, sample 400, draws 6） |
| tune | chat 69/69 + agent 20/20，误触发 0 → PASS |

## 7. 对后续工单的输入

1. T1 词法索引：目标候选收集 < 10ms，精排保持打分公式不变；用「同 query 候选 id 集合 diff = 0」验收。
2. T3 ANN：至少 20 万条真实文本子集；exact 基线在本机约 179ms/5.75 万行 → 20 万行约 0.62s，
   100 万行约 3.1s，必须上 ANN。
3. T4/T5：嵌入是主要成本（约 7 小时/百万条），构建管线必须支持断点续跑与分片缓存。
4. 内存预算：本机可用物理内存约 3.3GB，索引常驻需控制在 ~1GB 以内（int8 + PQ 码本方案）。

## 8. T1 词法索引实测（2026-12-20）

### 8.1 实现要点

`server/lexical-index.js`：bigram 倒排（postings 按全局场景下标升序的 `Int32Array`），
按批次（segment）增量 `append`；查询侧「稀有桶优先标记 → 命中数排序截断 → 候选精排」。

两个关键正确性细节：

1. **打包键必须用 64 位容器**。`gramKey(a,b)=a*2^21+b`，最大约 2^42；初版用 `Int32Array`
   会截断成大量冲突键（表现为任意查询都退化成全量候选）。改为 `Float64Array` 后消失。
2. **候选输出必须按全局下标升序**。旧全表扫描按场景顺序入列并依赖稳定排序决定同分胜负；
   倒排标记顺序是乱的，必须补一次排序，否则同分场景会被换成高下标那个
   （初版 22/666 查询因此 mismatch）。

### 8.2 与旧全表实现对照（验收 #3）

命令：`node scripts/lexical-check.js`

| 模式 | 查询数 | id/分数不一致 | 旧全表耗时 | 索引路径耗时 | 提速 |
|---|---|---|---|---|---|
| chat | 344 | **0** | 54,940ms | 409ms | 134× |
| agent | 322 | **0** | 16,643ms | 79ms | 211× |

### 8.3 百万场景 fixture 压测（验收 #2）

命令：`node scripts/perf-lexical.js --scenarios 1000000 --queries 300`

fixture 为程序化生成的一百万条唯一触发词（20 主题 × 10 视角 × 前缀/后缀 + 序号），
分 20 片各 5 万条 `append`。两次运行结果：

| 指标 | 运行 1 | 运行 2 |
|---|---|---|
| 构建 | 19,829ms | 18,365ms |
| 候选收集 p50 / p95 / max | 0.53 / 1.15 / 3.23 ms | 0.54 / 1.14 / 17.6 ms |
| 精排 p50 / p95 / max | 4.06 / 5.59 / 18.3 ms | 4.10 / 6.08 / 8.85 ms |
| **词法阶段合计 p50 / p95** | **4.60 / 6.75 ms** | **4.64 / 7.23 ms** |
| 候选数 p50 / p95 | 2,000 / 2,000 | 2,000 / 2,000 |
| RSS | 2,153MB | 2,152MB |

p95 ≤ 10ms 达标。max 偶发 >10ms（本机后台负载 / GC，同一 query 单独复跑仅 4~7ms）。

### 8.4 规模模式与常规模式的边界（偏差记录）

当前线上语料（chat 8,141 + agent 2,070 场景）走**精确并集**，与旧全表扫描逐条一致。
只有当单模式场景数超过 `EXACT_SCENARIO_LIMIT`（默认 20,000）才启用截断：
`CAP=2000`、`BUCKET_BUDGET=4000`、`MAX_BUCKET=6000`（均可用 `NOVA_LEXICAL_*` 覆盖）。

代价量化（`node scripts/scale-check.js`，把真实剧本复制到阈值之上再抽样 trigger/example 查询）：

| 模式 | 场景数 | 查询数 | top-1 完全一致 | 平均分差 |
|---|---|---|---|---|
| chat（×4） | 32,564 | 500 | 500/500 = 100% | 0 |
| agent（×12） | 24,840 | 400 | 400/400 = 100% | 0 |

即在真实文本派生的规模语料上，截断未改变 top-1。若未来出现「只共享超高频 bigram」的长查询，
理论上仍可能漏掉候选——这是 T1 风险条款明确接受的取舍，已用 `scale-check.js` 留作回归工具。

### 8.5 门禁复跑

| 门禁 | 结果 |
|---|---|
| `npm run tune` | PASS |
| `npm run smoke` | 全部通过 |
| `npm run rooms` | 24 checks, 0 failed |
| `node scripts/data-check.js` | errors = 0（行为不变） |
