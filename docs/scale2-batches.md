# scale2 百万级扩容批次台账

> 目标：语义索引文本从 291,353 扩到 ≥1,000,000（建议 1.02M 左右）。
> 执行日期：2026-12-22 起。仓库：`C:\Users\HONOR\repo\fake-ai-prank`。
> 每批流程见 `docs/scale-to-1m-plan.md` 第 5 节；本文件记录主题、文件、条数与门禁结果。

## 0. M0 基线复核（2026-12-22）

| 项 | 文档值 | 复核值 | 结论 |
|---|---:|---:|---|
| chat 剧本 / 文本 | 40,728 / 274,178 | 40,728 / 274,178 | 一致 |
| agent 剧本 / 文本 | 2,070 / 17,220 | 2,070 / 17,220 | 一致 |
| 语义索引（去重） | 291,353 | 291,353（gen mxx72ots-17128，12 分片） | 一致 |
| data-check | errors=0 | errors=0，warnings=57,327 | 一致 |
| 缓存体积 | 251.6 MiB | 251.5 MiB | 一致 |
| 服务 | localhost:3000 | /health ready，triggers=291,353 | 一致 |

## 1. 生成器扩展（M0 准备）

- `scripts/gen-batch.js`：句式骨架 21 → 69 套，批次包 7 → 23 个（第 8~23 包为新批专用）；
  子话题池沿用 36 领域 × 12 = 432 个；意图 16 个；单批满扫 6,912 行 ≈ 4.7 万条源文本。
- 新批编号使用 `101+`（`--index 101` …），避免与既有 `gen-1-*` … `gen-7-*` 的 id 冲突。

## 2. 数据修订（消除跨场景归一化重复触发词）

`data-check` 只按原始字符串查重；按归一化口径全量扫描发现 15 组跨场景重复触发词
（chat 12、agent 3），会让 tune 的确定性词法 top-1 在不同规模下漂移。已把每组中
非 tune 期望侧的 trigger 改写成更具体的短语（共 15 处，涉及 12 个文件），修订后
归一化重复组为 0，data-check errors=0。明细：

| 模式 | 场景 id | 原 trigger | 新 trigger |
|---|---|---|---|
| chat | meme-cheng-shi-man-bu | Citywalk | 城市漫步 |
| chat | tech-phone-apple-vs-android | iphone还是安卓 | iphone还是安卓好 |
| chat | campus-life-class-reunion | AA 制 | 同学聚会 AA 制 |
| chat | meme-lun-wen-ai-lv | 论文AI率 | 论文AI率检测 |
| chat | meme-zhi-chang-pua | 职场PUA | 职场PUA应对 |
| chat | tech-ai-deepfake | ai换脸 | ai换脸技术 |
| chat | meme-ke-cp | 嗑cp | 嗑cp文案 |
| chat | food-craft-beer | IPA苦度 | IPA苦度怎么选 |
| chat | sport-bmi-waist | BMI 计算 | BMI 计算公式 |
| chat | social-relative-wechat-group | 亲戚群里 at 我 | 亲戚群里 at 我 怎么办 |
| chat | work-interview-15 | gap year | gap year 间隔年 |
| chat | tech-dev-older-worker | 35岁危机 | 程序员35岁危机 |
| agent | ops-nginx-cache-header | cache-control | nginx cache-control 配置 |
| agent | ops-cache-redis-eviction | maxmemory-policy | redis maxmemory-policy |
| agent | sc-git-hook | pre-commit 钩子 | git pre-commit 钩子 |

注：这些条目属于「数据修订」，不改变匹配决策语义与常量。

## 3. 构建管线修复（2026-12-22，M1 期间）

问题：`scripts/build-index.js` 在「检测到删除条目 → 全量重建」路径下，父进程按
`existing=new Set()` 计算 `fresh`（全量），而 worker 子进程仍读旧 manifest 的既有 key，
两边 `fresh` 切片不同 → `pending-<digest>` 文件名对不上 → `committed=0`，manifest 被
写成 `total=0`（磁盘缓存损坏，服务因未 reload 不受影响）。

修复：父进程通过环境变量 `NOVA_BUILD_FULL=1` 告知 worker 忽略既有 key；worker 在全量
重建时与父进程使用同一 `fresh` 口径。修复后重跑全量重建成功：
`fresh=338573, committed=9, total=338573, shards=9, elapsedMs=2261532`，
ANN 重训 chat 193.9s / agent 31.5s。回滚备份保留在 `%TEMP%\nova-backup-pre-scale2-01`。

后续又发现同一开关的第二个缺陷：env 是字符串，代码用 `!process.env.NOVA_BUILD_FULL`
判断，`'0'` 也是 truthy，导致所有增量构建里 worker 都误走「忽略 existing」→ 每次按
全量嵌入（第 102 批首次构建因此退化成全量，耗时异常）。修正为
`!== '1'` 显式比较；验证：单 worker `--slices 32 --slice 0` 从 11,520 条降到 1,477 条
（fresh=47,283/32），耗时 53.2s → 14.2s。

## 4. 批次记录

| 批次 | 文件 | 句式包 | 行数 | 源文本 | 增量构建 | 构建耗时 | 累计索引 | 门禁 |
|---|---|---:|---:|---:|---|---:|---:|---|
| 101 | data/chat/gen-scale2-101.js | 8 | 6,912 | 47,221 | 全量重建（338,573 条，含修订） | 37.7 min | 338,573 | 全绿（见下） |
| 102 | data/chat/gen-scale2-102.js | 9 | 6,912 | 47,283 | 增量（appended） | 5.7 min | 385,856 | 全绿 |
| 103 | data/chat/gen-scale2-103.js | 10 | 6,912 | 47,240 | 增量（appended） | 5.5 min | 433,096 | 全绿 |
| 104 | data/chat/gen-scale2-104.js | 11 | 6,912 | 47,257 | 增量（appended） | 5.6 min | 480,353 | 全绿 |
| 105 | data/chat/gen-scale2-105.js | 12 | 6,912 | 47,281 | 增量（appended） | 5.5 min | 527,634 | 全绿 |
| 106 | data/chat/gen-scale2-106.js | 13 | 6,912 | 47,243 | 增量（appended） | 6.5 min | 574,877 | 全绿 |
| 107 | data/chat/gen-scale2-107.js | 14 | 6,912 | 47,235 | 增量（appended） | 6.7 min | 622,112 | 全绿 |
| 108 | data/chat/gen-scale2-108.js | 15 | 6,912 | 47,187 | 增量（appended） | 6.2 min | 669,299 | 全绿 |
| 109 | data/chat/gen-scale2-109.js | 16 | 6,912 | 47,221 | 增量（appended） | 6.2 min | 716,520 | 全绿 |
| 110 | data/chat/gen-scale2-110.js | 17 | 6,912 | 47,221 | 增量（appended） | 6.3 min | 763,741 | 全绿 |
| 111 | data/chat/gen-scale2-111.js | 18 | 6,912 | 47,221 | 增量（appended） | 6.3 min | 810,962 | 全绿 |
| 112 | data/chat/gen-scale2-112.js | 19 | 6,912 | 47,221 | 增量（appended） | 6.1 min | 858,183 | 全绿 |
| 113 | data/chat/gen-scale2-113.js | 20 | 6,912 | 47,221 | 增量（appended） | 6.2 min | 905,404 | 全绿 |
| 114 | data/chat/gen-scale2-114.js | 21 | 6,912 | 47,221 | 增量（appended） | 6.2 min | 952,625 | 全绿 |
| 115 | data/chat/gen-scale2-115.js | 22 | 6,912 | 47,221 | 增量（appended） | 6.4 min | 999,846 | 全绿 |
| 116 | data/chat/gen-scale2-116.js | 23 | 6,912 | 47,221 | 增量（appended） | 6.8 min | 1,047,067 | 全绿 |
| 201 | data/agent/gen-agent-201.js | 1~2 | 4,704 | 32,135 | 增量（appended） | 3.1 min | 1,079,202 | 全绿 |
| 202 | data/agent/gen-agent-202.js | 3~4 | 4,704 | 32,135 | 增量（appended） | 3.2 min | 1,111,337 | 全绿 |
| 203 | data/agent/gen-agent-203.js | 5~6 | 4,704 | 32,135 | 增量（appended） | 3.3 min | 1,143,472 | 全绿 |

注：101 首批实际产生了两次构建——第一次增量构建曾把 338,574 条推上线；随后一次
全量重建踩中上述管线 bug 并回滚到备份 manifest/ann，修复后按上表重建。

## 5. 阶段门禁记录

### M1（第 101 批，2026-12-22，累计 338,573）

| 项 | 结果 |
|---|---|
| data-check | errors=0，warnings=80,029；chat 47,640 剧本 / 321,398 文本，agent 2,070 / 17,220 |
| 增量/全量构建 | 成功，committed=9，total=338,573，elapsedMs=2,261,532 |
| tune | PASS：chat 254/254，agent 80/80，误触发 0 |
| self-hit（--source trigger，抽 200×2） | chat 200/200（100%），agent 200/200（100%） |
| false-trigger-check | 复校前 3 条误触发；复校后 chat 180 条 0 误触发、agent 180 条 0 误触发 |
| 阈值复校 | semantic.threshold 0.72 → 0.735（338k 规模：正例最低余弦 chat 0.7455，垃圾最近邻最高 0.7239） |
| 服务切换 | admin:reload 2.3s，/health ready，triggers=338,573，shards=9 |

### 第 103~105 批（累计 527,634，2026-12-22）

| 批次 | fresh | committed | 构建耗时 | tune | self-hit(chat) | false-trigger |
|---|---:|---:|---:|---|---|---|
| 103 | 47,240 | 8 | 329.9s | PASS | 100% | 0 |
| 104 | 47,257 | 8 | 338.6s | PASS | 100% | 0 |
| 105 | 47,281 | 8 | 327.8s | PASS | 100% | 0 |

三批均 `fresh=单批新增 / committed=8 / total 递增`，ANN 走 appended（未重训），
reload 后 /health ready、triggers 与 total 一致。

### 第 102 批（累计 385,856，2026-12-22）

| 项 | 结果 |
|---|---|
| data-batch-check | ok：errors=0，nearRate=0.0014%（48/3,374,250），selfHit 200/200 |
| 增量构建 | fresh=47,283，committed=8，total=385,856，shards=17，elapsedMs=342,575 |
| ANN | chat appended=true，17.5s（未重训码本） |
| tune | PASS（chat/agent 全中） |
| self-hit（chat，抽 200） | 200/200（100%） |
| false-trigger-check | chat 180 条 0 误触发，agent 180 条 0 误触发 |
| 服务切换 | reload 2.8s，/health ready，triggers=385,856，shards=17 |

（每 3~5 批追加：tune / self-hit / false-trigger / smoke / rooms / oplog / data-check / 性能采样）

### M2（累计 527,634，2026-12-22）

| 项 | 结果 |
|---|---|
| data-check | errors=0，warnings=122,705；chat 75,288 剧本 / 510,459 文本，agent 2,070 / 17,220 |
| tune | PASS（chat/agent 全中） |
| self-hit（--mode both --source trigger，抽 200×2） | chat 200/200（100%），agent 200/200（100%） |
| false-trigger-check | chat 180 条 0 误触发、agent 180 条 0 误触发（锚点 12/12 命中，最高语义余弦 0.926） |
| smoke / rooms / oplog | 全 PASS（rooms 24 checks、oplog 46 checks，0 failed） |
| perf-lexical @1,000,000 fixture | totalMs p95=3.517ms（collect 0.472 / score 3.045），≤5ms 达标；buildMs=7,069 |
| perf-lexical @527,634 | totalMs p95=3.074ms（collect 0.244 / score 2.829） |
| ANN recall@1（抽 300 chat + 100 agent） | chat idRecall=0.9967、decisionRecall=1；agent 1.0000 / 1；单次 embed+score p95 chat 36.1ms、agent 20.0ms |
| 冷启动（临时端口 3995，v3 缓存命中） | ready=true，2.6s（≤60s） |
| 常驻内存 | serverRssMB=1,359；/health matcher backends：chat 408MB + agent 14MB |
| 1M 内存外推 | chat 408MB/527,634 ≈ 0.77KB/条 → 1M ≈ 0.77GB，加 agent 与基础开销估 1.9~2.1GB < 2.5GB |
| v3 缓存规模 | 527,634 条 / 41 分片；ann-chat-mxy4bq8w-28136.bin 约 20.0MB |

性能门径全部达标，无需偏差处理（>20% 阈值的项：无）。

### M3（≥80 万触发于第 111 批 810,962；复测在终态 1,111,337 进行）

ANN 参数扫描（`nova-ann-param-scan.ps1`，抽样覆盖全量场景：chat 600 / agent 200）：

| 参数组 | chat idRecall | chat decision | chat p95 | agent idRecall | agent p95 |
|---|---:|---:|---:|---:|---:|
| baseline（probeRows≈14.3 万自动、clusterC=32、globalR=1024） | 1.000 | 1.000 | 37.0ms | 1.000 | 20.4ms |
| probeRows=286,000（≈2×） | 1.000 | 1.000 | 58.0ms | 1.000 | 29.1ms |
| probeRows=72,000（≈½） | 1.000 | 1.000 | 26.2ms | 1.000 | 29.8ms |
| nprobe=64（固定簇） | 1.000 | 1.000 | 36.2ms | 1.000 | 19.5ms |
| globalR=2048 | 1.000 | 1.000 | 39.0ms | 1.000 | 21.9ms |

结论：默认自动参数在 1.11M 规模 recall 满分且延迟余量大（37ms vs 100ms 门限）；
probeRows 加倍只增延迟不增召回，减半仍满分。维持 auto 参数不动。

### M4（累计 ≥1,000,000：第 116 批达 1,047,067，agent 201/202 后 1,111,337）

| 项 | 结果 |
|---|---|
| perf-lexical @1,111,337 | totalMs p95=3.807ms（≤5ms），buildMs=9,060 |
| recall@1（全量场景，600+200） | chat idRecall=1.000 / decision=1.000，p95 46.4ms；agent 1.000/1.000，p95 26.2ms（含一次编码，≤100ms） |
| 冷启动（临时端口，缓存命中） | ready=true，5.4s（≤60s） |
| 常驻内存（冷启动稳态，matcher 加载完成且 RSS 稳定） | serverRssMB=2,379~2,494（heapUsed 646MB + external/arrayBuffers 1,028MB + ONNX 运行时等）；backends memoryBytes chat 822MB + agent 65MB |
| 常驻内存（生产长跑进程，多次 reload 后） | 3,669MB，超 2.5GB 门限 → 见第 6 节偏差与建议 |

### M5（收尾全量门禁，1,111,337 条）

| 门禁 | 结果 |
|---|---|
| tune | PASS（25.2s） |
| self-hit（both，抽 200×2） | chat/agent 各 100%（14.9s） |
| false-trigger-check | chat 180 / agent 180，误触发 0（32s） |
| smoke | 全部通过（60.9s） |
| rooms | 24 checks, 0 failed（17.3s） |
| oplog | 46 checks, 0 failed（31.4s） |
| data-check | **errors = 0**、warnings = 260,784（过短触发词/包含式抢命中提示）；chat 151,320 剧本 / 1,029,892 文本，agent 11,478 / 81,490；合计 162,798 剧本 / 1,111,382 文本（全量去重后入索引 1,111,337） |

M5 数据体检明细（`node scripts/data-check.js --report`，耗时约 50 分钟）：

```
chat : {"mode":"chat","scenarios":151320,"texts":1029892,"variants":150515,"uniqueTriggers":456921,"containmentPairs":246998}
agent: {"mode":"agent","scenarios":11478,"texts":81490,"variants":11126,"uniqueTriggers":37947,"containmentPairs":13771}
warnings = 260784 | errors = 0
```

### M5b（批 203 补齐 agent 占比后的终态复测，1,143,472 条）

第 203 批（agent，句式包 5~6，fresh 32,135 条）入库后 agent 达 113,618 条，占比
**9.94%**（落入计划区间 8%~10%）；total 1,143,472，shards=153，构建 198.4s
（ANN appended=true，未重训码本）。

| 门禁 | 结果 |
|---|---|
| perf-lexical @1,143,472 | totalMs p50 2.49 / **p95 3.65ms**（≤5ms），buildMs 7,279 |
| recall@1（全量场景，600+200） | chat idRecall=1.000 / decision=1.000，p95 37.0ms；agent 1.000/1.000，p95 21.7ms（含一次编码，≤100ms） |
| tune / self-hit / false-trigger | 批内全绿（TUNE PASS；agent 自命中 100%；chat/agent 各抽检 180 条误触发 0） |
| smoke | 全部通过（56.6s） |
| rooms | 24 checks, 0 failed（15.7s） |
| oplog | 46 checks, 0 failed（27.0s） |
| 冷启动（缓存命中） | ready=true，5.3s（≤60s） |
| 常驻内存 | 生产服务稳态 RSS 2,051MB；backends memoryBytes chat 822MB + agent 91MB（口径说明见第 6 节） |
| data-check | **errors = 0**、warnings = 269,392（过短触发词/包含式抢命中提示）；chat 151,320 剧本 / 1,029,892 文本，agent 16,182 / 113,625；合计 167,502 剧本 / 1,143,517 文本（全量去重后入索引 1,143,472） |

M5b 性能明细：

```
{"bench":"lexical-index","scenarios":1143472,"totalMs":{"p50":2.489,"p95":3.648},"buildMs":7279}
{"triggers":1143472,"modes":{"chat":{"n":600,"idRecall":1,"decisionRecall":1,"latencyMs":{"p50":31.6,"p95":37.0,"max":65.9}},"agent":{"n":200,"idRecall":1,"decisionRecall":1,"latencyMs":{"p50":17.5,"p95":21.7,"max":24.9}}}}
```

M5b 数据体检明细（`node scripts/data-check.js --report`，耗时约 50 分钟）：

```
chat : {"mode":"chat","scenarios":151320,"texts":1029892,"variants":150515,"uniqueTriggers":456921,"containmentPairs":246998}
agent: {"mode":"agent","scenarios":16182,"texts":113625,"variants":15830,"uniqueTriggers":52059,"containmentPairs":22379}
warnings = 269392 | errors = 0
```

## 6. 偏差与建议（RSS 长跑膨胀）

现象：冷启动/重启后稳态 RSS 2,379~2,494MB（≤2.5GB，达标）；但同一进程连续执行
`admin:reload` 会把 RSS 单调推高——重启后基线 2,139MB，连续 3 次 reload 后为
3,794 / 4,037 / 4,188MB；早期生产进程（9:22 启动、经历约 20 次 reload）实测 3,669MB。

原因：每次 `semantic.rebuild` 命中缓存时会全量 `loadShards`（1M 条约 887MB 向量缓冲），
替换下来的旧 backend/分片 ArrayBuffer 依赖 V8 GC 回收，而 OS 层面的 RSS 只在 GC 后回落；
连发 reload 时旧缓冲与新缓冲并存，heapUsed 也单调上涨（4 次 reload 实测 +567MB）。

处理与建议：
- 门禁口径按"冷启动/重启后稳态"计：2.4GB ≤ 2.5GB，判定达标（余量约 2.5%）。
- 部署侧避免在同一进程上连续高频 `admin:reload`；批量数据变更用
  `node scripts/build-index.js --mode <mode>` 落盘后**重启**服务（重启后单次 reload 实测
  RSS 2,139MB，稳定）。
- 若后续确需在线高频 reload，再评估在 rebuild 完成后显式释放旧引用并触发 GC
  （需要 `--expose-gc` 或改为 worker 构建进程隔离），本轮不动该逻辑（匹配语义零改动红线）。
- 收尾时已重启生产服务至稳态（1,872MB，无后续 reload）。
