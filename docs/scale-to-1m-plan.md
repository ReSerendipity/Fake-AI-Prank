# Nova 百万级扩容计划书（新对话提示词）

> 用途：把本文件全文作为新会话的首条提示词。仓库：`C:\Users\HONOR\repo\fake-ai-prank`（公开仓库 https://github.com/ReSerendipity/fake-ai-prank ，Apache-2.0）。
> 目标：在**不破坏匹配决策语义与既有门禁**的前提下，把语义索引从当前 **291,353 条**扩到 **≥1,000,000 条索引文本**，并完成 1M 规模下的延迟/召回/冷启动复测。

---

## 0. 一句话任务

按 `docs/scale-million.md` 的 L1/L2/L3 目标继续推进：生成并回填约 **708,647 条以上**新的索引文本，分批走增量构建，保证字面命中 ≤5ms、语义兜底 @1M p95 ≤100ms（含一次编码）、ANN recall@1 ≥0.99、冷启动 ≤60s、data-check errors=0、匹配决策语义与对外字段不变。

---

## 1. 当前状态（开工前先复核，偏差 >20% 记录并继续）

### 1.1 规模（`node scripts/data-check.js --report`，2026-12-22）

| 口径 | 数值 |
|---|---:|
| chat 剧本 | 40,728 |
| agent 剧本 | 2,070 |
| 剧本合计 | 42,798 |
| 源文本（triggers+examples，未去重） | 291,398 |
| 语义索引文本（去重后） | **291,353** |
| 唯一 trigger | 134,869（chat 125,146 + agent 9,723） |
| data-check | errors=0，warnings=57,327 |

缺口：`1,000,000 − 291,353 = 708,647` 条索引文本。
按当前平均每个剧本约 6.8 条索引文本估算，约需再增加 **10~11 万个剧本**（若提高单剧本文本数可减少场景数）。

### 1.2 代码与缓存现状

- 匹配四层：归一化 → 触发词倒排 + Dice 词法层 → IVF-PQ（m=64/ksub=64）混合候选池 → `weight × score³` 随机池。
- 阈值：`matching.threshold=0.62`；`semantic.threshold=0.72 / ceiling=0.76 / floor=0.62 / minChars=2`；`ann.topK=64`、`globalR=1024`、`clusterC=32`、`nlist/probeRows=auto`。
- 缓存 v3：`.cache/semantic-index.v3/manifest.json` + `shard-<gen>-NNNNNN.{bin,keys}`（每 10 万条一片）+ `ann-<mode>-<gen>.bin`。当前 12 个分片、gen `mxx72ots-17128`、entrySetHash `feee794b41f9a9f8d2e0`，磁盘 251.6MiB。
- 增量构建：`scripts/build-index.js` 支持 `--mode chat|agent|all --workers N`，杀进程后重跑可从 `%TEMP%` pending 文件续跑；服务端检测到 entrySetHash 变化会自动增量重建，旧索引继续服务。
- 现网服务（本次会话已启动）：`http://localhost:3000`，PID 可能已变化，日志 `%TEMP%\nova-run-3000.out.log`。

### 1.3 已有实测基线（对照用）

| 指标 | 实测 |
|---|---|
| 字面命中 p95 | chat 2.32ms / agent 1.18ms |
| 语义兜底端到端 p95（含编码） | chat 36.18ms / agent 30.27ms |
| 冷启动（缓存命中） | 2.686s，RSS 932MB |
| 生产 recall | chat idRecall 0.9961、decision 1.0；agent 均 1.0 |
| tune | chat 254/254、agent 80/80，误触发 0 |
| 自命中（trigger 口径） | chat/agent 各 1000/1000 = 100% |
| 误触发抽检 | 180×2 条，falseFired=0 |
| smoke / rooms / oplog | 全过（rooms 24/0、oplog 46/0） |
| 增量构建吞吐 | 5 worker、55,182 条新文本 196.17s（约 281 条/s，含 ANN 追加 16.5s） |

粗估：仅嵌入+构建 708,647 条约需 2,500s ≈ 42 分钟（不含内容生成、质检与 ANN 参数复测）。

---

## 2. 红线（不得违反）

1. **匹配决策语义不可变**：`literal || mapped <= bestLexical.score ? lexical : semantic`；常量 `LITERAL_HIT=0.72`、`SEMANTIC_CEILING_SCORE=0.92`、`margin=0.05`、`maxCandidates=3` 与随机池逻辑不得修改。
2. **对外契约不变**：ack 字段不变；访客端不得出现 `scenarioId/matchScore`。
3. **data-check errors 必须为 0**；触发词唯一性是硬契约。
4. **服务不中断**：扩容期间旧索引继续服务；禁止在生产目录做破坏性全量删除。
5. **环境纪律**：只用 PowerShell 7；禁止 bash / `&&` / `grep` / `sed` / `cat` / 裸 `$VAR`；CJK 输出先 UTF-8 落盘再读；长任务用 `Start-Process -WindowStyle Hidden -RedirectStandardOutput/-RedirectStandardError` 分离到 `%TEMP%`；中间脚本放 `%TEMP%`，交付后删除。
6. **偏差处理**：实测与本文档偏差 >20% 时不停下确认，查原因并写入最终报告继续推进。
7. **Git**：提交必须带 `-s`；非用户明确要求不得提交/推送。大文件（models/.cache/node_modules）已在 `.gitignore`。
8. **只改被要求范围**：先数据后索引参数，不动前端与四种模式行为。

---

## 3. 目标（验收口径）

### L1 规模
- 语义索引文本 ≥ **1,000,000**（triggers+examples 去重后），chat 与 agent 均实质覆盖，任一模式不得为 0 或象征性几百条。
- 建议预留 3%~5% 缓冲：目标新增约 **730,000 条**源文本，最终索引落在 **1,020,000 左右**。

### L2 延迟与召回（在 1M 真实语料上实测）
- 字面命中 p95 ≤ 5ms；
- 语义兜底 @1M p95 ≤ 100ms（含一次句向量编码）；
- ANN recall@1 ≥ 0.99（同一查询比较 top1 是否一致；同时看 decision recall）；
- 冷启动（读缓存+建索引）≤ 60s；
- 常驻 RSS 上限先定：建议 ≤ 2.5GB（需在计划中明确并实测；机器可用内存有限且常驻 Doubao/CapCut）。

### L3 维护
- 单批 ≤5 万条文本，10 分钟内线上可用，构建期旧索引不中断；
- 不存在「改一行数据全量重建数小时」路径；
- 构建可断点续跑。

---

## 4. 数据生成策略

### 4.1 形态
- 沿用紧凑行格式：`[id, title, triggers, examples, reasoning, answer, variants?, weight?, toolCalls?, files?]`。
- 触发词是具体短语（子话题+意图），不用裸泛词；每条 trigger 唯一；examples 内嵌本条触发短语原文，保证 self-hit 能命中自己。
- 两个模式都要有增量：agent 保持相当比例（当前 17,220/291,353 ≈ 5.9%，可维持或提高到 8%~10%）。

### 4.2 工具与命令
```powershell
node scripts/gen-batch.js --theme <主题> --index <批次号> [--count 3456] [--part N] [--seed 7] [--out-dir <暂存目录>] [--dry-run]
node scripts/data-batch-check.js <批次文件> [--sample 300] [--threshold 0.8]
```
- `gen-batch.js` 头部注释说明：`DOMAINS` 36 领域×6 子话题，`EXTRA_SUBS` 再补 36×6=216 个子话题；原 `216×16×7` 组合已被既有 7 个 `gen-*` 批次耗尽，**新批次必须先扩 `DOMAINS/EXTRA_SUBS` 或新增意图骨架**，否则会大量重复。
- 每次新主题/新句式骨架要有明确清单，避免跨批 trigger 撞车；批次内与既有语料唯一性由 `data-batch-check` 负责。

### 4.3 分批建议
- 单批规模：**约 50,000 条源文本**（接近 L3 验收口径），约 14~15 批达到 73 万缓冲目标。
- 每批固定流程（见第 5 节），禁止一次性全部灌入后再统一构建。
- 建议批次编号连续（如 `scale2-01`…`scale2-15`），并在 `docs/` 记录每批主题、文件、条数、门禁结果。

---

## 5. 每批执行流程（SOP）

1. **生成**：`gen-batch.js --theme ... --index ... --part ... --out-dir $env:TEMP\nova-scale2-staging`，先 `--dry-run` 检查条目数与格式。
2. **批次自检**：`data-batch-check.js <file>`，要求 errors=0、近似重复率 <1%、self-hit ≥95%；不达标就修数据，不带病入库。
3. **备份**：复制 `.cache/semantic-index.v3/manifest.json` 与相关 ann 文件名到 `%TEMP%`，记录当前 gen/total/hash。
4. **增量构建**：把批次文件放入 `data/chat/` 或 `data/agent/` 后执行
   ```powershell
   node scripts/build-index.js --mode chat --workers 5
   ```
   记录 fresh/committed/ann/elapsedMs/total/shards；如失败，重跑验证断点续跑。
5. **命中验证**：对新批次抽样 100~200 条 trigger/example 直接 `engine.matchScenario`，要求自命中（触发词 100% 口径）；抽查旧条目若干不回归。
6. **小门禁**：`tune.js`、`self-hit.js --source trigger`、`false-trigger-check.js`；若某批导致阈值边界退化，先用 `threshold-scan.js` 复校，再决定是否调 `semantic.threshold`（只能调参，不能改决策语义）。
7. **阶段门禁**：每 3~5 批做一次完整 `smoke/rooms/oplog/data-check` 与性能采样；每阶段结束更新 `docs/` 批次台账。

---

## 6. 性能与 ANN 复测（1M 前置条件）

在索引到达约 50 万、80 万、100 万三个节点各做一次性能门径：

```powershell
node scripts/perf-index.js
node scripts/perf-lexical.js
# 端到端延迟需临时脚本：字面/语义各 ≥60 条真实用例，同进程预热后计时，含一次编码
```

关注公式（当前实现）：`nlist=clamp(16, round(√(N/2)), 2048)`；`probeRows=clamp(22000, round(0.29·√(N·218992)), 150000)`。
1M 时预估 `nlist≈707`、`probeRows≈135,7xx`。若语义 p95 逼近/超过 100ms，按以下优先级调参：
1. 降低 `ann.nprobe`/`probeRows`（召回可能下降，需同步复测 recall@1）；
2. 调整 `ann.clusterC`、`globalR`、`topK`；
3. 必要时对 `globalR` 做分辨率/内存权衡；
4. 记录每组参数与 recall/延迟曲线，写入最终报告。

**内存风险先验证**：291k 时 RSS 932MB；1M 原始 int8 向量约 768MB，加上 keys/词法/JS 堆可能接近或超过 2.5GB。在 50 万节点先测 RSS 斜率；若超限，方案候选：
- 延迟反量化 / 流式打分，减少 float32 副本；
- 分模式按需加载或分片懒加载；
- 降低常驻缓存精度冗余；
- 先只保证 chat 达标并明确记录取舍。

---

## 7. 风险与回滚

| 风险 | 应对 |
|---|---|
| 触发词撞车/抢命中 | `data-batch-check` 强制唯一；补数据而非改旧 trigger；必要时给边界正例补精确 trigger（属数据修订，需记录） |
| 模板近重复导致语义竞争 | 近似重复率 <1% 门禁；接受 worst Jaccard ≤0.9 的模板化，但需在报告中披露 |
| ANN 召回跌破 0.99 | 优先调 probeRows/clusterC/globalR；仍不达标则切 `backend:'exact'` 做对照并记录代价 |
| 构建内存/时间失控 | 每批 5 万上限；杀进程续跑；保留上一 gen 缓存直到新 gen 验证通过再清理孤儿 |
| 冷启动超 60s | 检查 manifest/分片加载耗时；必要时减小单分片体积或优化序列化 |
| 服务中断 | 只在后台增量切换；重大变更前告知用户并选低峰期；保留回滚 gen |

回滚方式：用第 5.3 步备份的 manifest/ann 恢复 `.cache/semantic-index.v3`；代码侧 `backend:'exact'`、`enabled:false` 均为既有降级开关。

---

## 8. 建议里程碑

| 里程碑 | 内容 | 出口标准 |
|---|---|---|
| M0 准备 | 复核本文数字；建批次台账；确定新增子话题池与句式骨架 | 数字一致，计划表建立 |
| M1 首批 | 1 批 5 万条入库 | data-check errors=0；增量构建 ≤10 分钟；旧服务不中断；recall/延迟无退化 |
| M2 50 万 | 累计索引 ≥50 万 | 完整门禁 + 性能门径（RSS/延迟/召回） |
| M3 80 万 | 累计索引 ≥80 万 | 同上；ANN 参数复测结论落文档 |
| M4 100 万+ | 索引 ≥1,000,000（建议 1.02M） | L1 达标 |
| M5 收尾 | 全量门禁、冷启动、README/注释、最终报告、清理 | 全绿，报告含取舍与 1M 外推/实测说明 |

---

## 9. 最终交付物

1. 数据：`data/chat/*`、`data/agent/*` 新批次（每批通过 data-batch-check）。
2. 索引：v3 新 generation，manifest/分片/ann 完整；旧 gen 在验证后清理。
3. 文档：更新 `README.md`（规模、缓存格式、增量流程、性能预算、阈值依据）；`docs/scale-million-final-report.md` 补充 1M 实测章节与批次台账。
4. 门禁证据：tune/self-hit/false-trigger/smoke/rooms/oplog/data-check/性能/冷启动逐项结果。
5. 清理：`%TEMP%` 临时脚本与日志、`scripts/_tmp_*.js`、孤儿缓存（保留回滚路径）。

---

## 10. 给新会话 Agent 的执行要求

- 先完整读本文与 `docs/scale-million.md` 第 1、2、3、5 章，再动手；第 6 章工单可作清单。
- 每批结束都给出量化结果（条数、构建耗时、recall、p50/p95、errors），不要只汇报进度。
- 遇到偏差 >20% 不停下确认，写进报告继续推进。
- 任何一次改动后跑最小门禁：`data-check`、`tune`、`self-hit --source trigger`、`false-trigger-check`；阶段末跑 smoke/rooms/oplog。
- 门禁未全绿不得宣布完成；全部完成后停住等待验收。
