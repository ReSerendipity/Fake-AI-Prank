# REVISION_LOG（自进化修订记录）

> 本文件由自进化协议维护：每次更新根 `AGENTS.md` 后追加一行，不删不改历史行。
> 路径优先 `local/agents/REVISION_LOG.md`；存量 `docs/agents/REVISION_LOG.md` 视为历史分片。
> 顶部「自进化版本」必须与最后一行版本对应；有 `scripts/check_revision_log.py` 的仓继续用机械闸。

| 自进化版本 | 日期 | 触发原因 | 更新内容摘要 | 对应项目版本 | 已校验 |
| :---: | ---------- | --- | --- | :---: | :-: |
| v1.0 | 2027-01-01 | 治理审查补齐：台账初始化 | 建立 GOTCHAS / REVISION_LOG 标准表头；补齐根 AGENTS.md（契约 v2 内联 + 本仓红线）与 README 公开装修（治理引用 / English / 真实运行截图 / badges / 文档索引）；`.gitignore` 补 local 四段式；dependabot 启用 npm；新增 ci.yml（job smoke）；docs 本机路径与旧仓库名清零 | 0.1.0 | — |
| v1.1 | 2027-01-02 | express 5 major 升级评审合并 + README §8 历史沿革清理 | 评审 Dependabot PR #3（express 4.22.3 → 5.3.0）：同版本基线复现 ack 超时抖动（express 4 同样复现），分支实测 frontend-check / rooms-check / oplog-check / smoke 与路由级 200/404/429 通过后 squash 合并（`a32d29f`，CI 53164504381 success）；README 去掉「已解决 / T6 复校 / P1 升级 / 已完成扩容」等历史叙事改写为现态，外迁沿革到 `local/README.internal.md`；GOTCHAS 追加 #4 | 0.1.0 | ✅ |
