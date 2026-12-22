# 随记开发约定

## 项目边界

- 用中文沟通；新增代码注释使用中文。
- 任何时候都不向远端仓库提交或推送代码，不创建远端 Issue、PR 或发布。任务单中的“发布”仅指写入本地文件。
- 未经用户明确要求，不创建本地 Git 提交；技能中的自动提交步骤不适用于本项目。
- 保留用户及前序任务的未提交改动，不重置、覆盖或清理工作区。
- 默认在当前对话顺序实现，不自行创建后台任务、定时迭代或并行 Agent。
- 保持 Tot 式菜单栏小窗、七页便签与轻量书写体验；现有范围是本机自动保存和 Markdown 导出。
- 正式便签不用于测试；不自动强退正在运行的应用，不以扩大系统权限解决测试目录问题。

## 开始工作

先读 [工作流](docs/agents/workflow.md) 和 [领域文档规则](docs/agents/domain.md)，再按任务读取现有规格和相关代码。检查当前分支及未提交改动，明确本次范围与验收方式。已在当前对话确认的要求不重复询问。

## Agent skills

### Issue tracker

任务、问题和后续规格使用本地 Markdown，位于 `.scratch/<feature>/`。详见 [任务跟踪](docs/agents/issue-tracker.md)。

### Triage labels

使用五个默认分诊标签，标签与实现进度分开记录。详见 [标签映射](docs/agents/triage-labels.md)。

### Domain docs

采用 single-context；保留现有产品、设计与验收文档，领域词汇和 ADR 按需补充。详见 [领域文档规则](docs/agents/domain.md)。

## 双端构建和发布

- [Mac 发起双端预览构建](docs/preview-automation.md) 记录了成功信号、历史下载保护与回退。先运行 workflow-check 核对版本、分支和未提交改动。
- 已获得本轮构建分支推送许可并具备 gh 登录时，可运行 `workflow-check --run node scripts/preview.mjs --start`。已有可信构建附件时改用 `--zip 路径 --sha256 Actions摘要`，不推送。核对 result.json、两端签名及候选站。
- `scripts/preview-pages.mjs --result 路径` 默认只做本地演练。保留 0.3.1 的 windows.json 和固定 MSI 原件，旧用户手动安装一次新版。后续使用 Mac 签署的 windows-v2.json 与版本目录，不需要 Windows 签名账号。未单独获准公开发布时，不加 --publish、不推送标签或 gh-pages。
- 失败时核对远端已完成阶段并保留 rollback.tar。安装包先预置再回读，更新源最后切换。不要覆盖已分发的版本目录，不要导出或上传私钥。
