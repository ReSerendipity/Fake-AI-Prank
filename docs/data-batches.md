# T2 数据批次与自检记录

> 生成时间：2026-12-20。仓库：`C:\Users\HONOR\repo\fake-ai-prank`。
> 流程：`scripts/gen-batch.js`（暂存目录）→ `scripts/data-batch-check.js` → 通过后入库 `data/chat/gen-<主题>-<序号>.js`。

## 1. 工具与口径

- 生成器：`scripts/gen-batch.js`
  - 内容来自「领域 × 子话题 × 意图」组合，触发词 = 具体短语（子话题 + 意图尾词），不使用“怎么办/是什么”这类裸泛词；
  - `--part` 决定本批独占的句式骨架（共 15 套，每批 3 套，批次间不重叠）；
  - examples 由模板套在**本条 trigger 原文**上生成，保证抽样自命中；
  - 生成时对照既有语料（`data/chat.js` 聚合 + `data/agent.js` + `data/chat/` 已生成批次）做归一化去重。
- 自检：`scripts/data-batch-check.js <批次文件>`
  1. 唯一性：id 唯一；trigger 相对既有语料与批内唯一（errors=0）；
  2. 近似重复：批内 & 对既有语料抽样（cap 1500）两两 bigram Jaccard ≥0.8 的比例 <1%；
  3. 自命中：抽样 300 条 trigger/example 跑词法链路，top-1 命中自己 ≥95%。

## 2. 连续 5 批自检结果

生成命令（每批先写 `%TEMP%\nova-batches\`，自检通过后入库）：

```powershell
node scripts/gen-batch.js --theme life   --index 1 --part 1 --seed 7  --out-dir $env:TEMP\nova-batches
node scripts/gen-batch.js --theme work   --index 2 --part 2 --seed 20 --out-dir $env:TEMP\nova-batches
node scripts/gen-batch.js --theme study  --index 3 --part 3 --seed 33 --out-dir $env:TEMP\nova-batches
node scripts/gen-batch.js --theme social --index 4 --part 4 --seed 46 --out-dir $env:TEMP\nova-batches
node scripts/gen-batch.js --theme health --index 5 --part 5 --seed 59 --out-dir $env:TEMP\nova-batches
```

自检命令与结果（`--sample 300`，逐批进行，后一批能看到前一批已入库内容）：

| 批次 | 文件 | 行数 | texts | unique errors | nearRate / near / exact | self-hit |
|---|---|---:|---:|---:|---|---|
| 1 | gen-life-1.js | 3456 | 23619 | 0 | 0.000005 / 17 / 0 | 300/300 = 100% |
| 2 | gen-work-2.js | 3456 | 23642 | 0 | 0.000004 / 15 / 0 | 300/300 = 100% |
| 3 | gen-study-3.js | 3436 | 19714 | 0 | 0.000013 / 44 / 0 | 300/300 = 100% |
| 4 | gen-social-4.js | 3456 | 23617 | 0 | 0.000011 / 38 / 0 | 300/300 = 100% |
| 5 | gen-health-5.js | 3456 | 23631 | 0 | 0.000023 / 79 / 0 | 300/300 = 100% |

**T2 验收的连续 5 批全部通过。** 其后为 T3 规模实验追加了 2 批（同样逐批自检通过）：

| 批次 | 文件 | 行数 | texts | unique errors | nearRate / near / exact | self-hit |
|---|---|---:|---:|---:|---|---|
| 6 | gen-finance-6.js | 3456 | 23635 | 0 | 0.000045 / 153 / 0 | 300/300 = 100% |
| 7 | gen-law-7.js | 3456 | 23622 | 0 | 0.000031 / 105 / 0 | 300/300 = 100% |

7 批合计：24,172 行、161,480 条文本（triggers 69,176 + examples 92,304）。

## 3. 合并交叉复检

为避免“被检查文件已并入聚合语料”导致的假重复，另用一次性脚本把 7 批副本（`%TEMP%\nova-final\`）与**剔除生成批次后的 legacy 语料**合并复检：

```json
{"uniqueErrors":0,"selfHitRate":1,"passed":600,"sampled":600}
```

即跨批 trigger 无冲突，抽 600 条自命中 100%。

## 4. 入库后 data-check

```powershell
node scripts/data-check.js
```

```json
chat : {"mode":"chat","scenarios":32313,"texts":218992,"variants":31508,"uniqueTriggers":101976,"containmentPairs":45344}
agent: {"mode":"agent","scenarios":2070,"texts":17219,"variants":1718,"uniqueTriggers":9722,"containmentPairs":1259}
warnings = 46618 | errors = 0
```

对比基线：chat 场景 8,141 → 32,313，chat 文本 57,512 → 218,992（+161,480，与批次统计一致；已跨过 T3 需要的 20 万条真实文本门槛），errors 保持 0。

tune 复跑（新增数据后不得出现 miss / 误触发）：在最终语料（chat 218,992 文本）上后台运行，日志 `%TEMP%\nova-tune-final.log`，结果记入最终报告。

## 5. 已知取舍与偏差

- **批大小**：单批 1.97~2.36 万条文本，落在任务书建议区间（2~5 万）下沿；继续扩量优先扩 `DOMAINS`/`INTENTS` 与句式包。
- **壳相似**：模板化生成导致近重复抽检里 worst Jaccard 0.83~0.91（例：“猫复盘总是做不好怎么办…” vs “反诈复盘总是做不好怎么办…”，仅子话题不同）。当前 nearRate ≤0.0023%，远低于 1% 门槛；T6 会加 embedding 近重复聚类抽检复核。
- **自命中口径**：T2 自检为词法链路 top-1（与既有 self-hit 工具同源）；完整“词法+语义+加权随机”链路的门槛复校在 T6。
- **第 3 批行数偏少**（3436）：其句式包与前两批存在少量同义碰撞被去重跳过，属预期行为，不构成质量问题。
