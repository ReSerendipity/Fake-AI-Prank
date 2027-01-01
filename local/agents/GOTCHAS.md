# GOTCHAS（坑点台账）

> 本文件由自进化协议维护：每次踩坑 / 修 bug 后追加到表尾，不删不改历史行。
> 路径优先 `local/agents/GOTCHAS.md`；存量 `docs/agents/GOTCHAS.md` 视为历史分片。
> 不得写密钥 / token / 口令 / 连接串；限制级内容只写指路，不摘正文。

| # | 坑点标题 | 触发场景 | 现象/报错 | 正确做法 | 首次发现日期 |
|---|---|---|---|---|---|
| 1 | 本地克隆目录名残留小写，与远程大小写不一致 | 2026-12-29 远程改名 Fake-AI-Prank 后，2027-01-01 治理审查复核 §1.4 / §6 | 本地目录仍是 `fake-ai-prank`；Windows 文件系统大小写不敏感，直接 Rename-Item 到同名不同大小写等于没改；进程 cwd 占用时 Rename-Item 报「it is in use / being used by another process」 | 先切出被改目录（PowerShell 进程 cwd 也须离开），再两段式改名 `fake-ai-prank` → `fake-ai-prank.__tmp__` → `Fake-AI-Prank`，改完 `git status` 复核 | 2027-01-01 |
| 2 | 治理审查补齐：公开装修与台账初始化 | 全仓治理审查（public / tool / active） | README 缺治理引用行、English 段、真实运行截图与 badges，Topics 为空；`docs/*.md` 含本机绝对路径与旧仓库名；`.gitignore` 无 local 四段式；`dependabot.yml` 未启用 npm 生态（有 package.json）；ruleset `governance-baseline` 缺 `required_status_checks` | README 补治理引用行 / English / 真实运行截图（docs/assets/readme-*）/ badges，设 GitHub Topics；文档路径改为相对仓库名；`.gitignore` 补四段式并建 local/agents 台账；dependabot 启用 npm；新增 ci.yml（job `smoke`：JS 语法 + frontend-check）后把 `smoke` 绑为 required status check | 2027-01-01 |
| 3 | 工作区 CRLF 假阳性：blobs 实为 LF | 文档健康审查读工作区文件报 CRLF | 本机 `core.autocrlf=true` 让检出的 .md 显示 CRLF，但 `git cat-file -p HEAD:<path>` 回读 blob 全部 LF，符合 §18.2 | 用 blob 字节判定行尾，不按工作区文件判红（ADR-0022 验证可信度） | 2027-01-01 |
