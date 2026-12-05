# RU client guides — 2026-12-05

公开门户 `/docs/` 新增俄语/英语的 Codex、Claude Code、OpenCode、CC Switch、Cherry Studio、Cline 接入步骤，首页工具入口定位对应客户端。页面按操作系统生成本地命令和配置模板，区分 Responses、Chat Completions、Anthropic Messages 端点；用户需自行填写 Key 和实际可用模型 ID。

同一生成器输出无密钥下载包，含 Python 标准库请求脚本、Codex TOML、OpenCode JSON、README。Skills 目录链接原作者仓库，不自动安装。内容保留在本商业分支，详细文档不迁入 New API 控制台。

构建环境为 Node 22+、Bun、Python 3；测试的 TOML 校验使用 Python 3.11+（CI 固定 3.12）。生产仍然只发布静态资源。无需变更 Nginx 路由、New API 版本、模型、数据库或支付配置。回滚时恢复 RU 门户上一 release 链接，并保留 shared 旧资产。

验证包括模板协议/输入校验、Python 三种请求边界、TOML/JSON 语法、浏览器复制/下载/语言/键盘/手机和平板宽度，以及既有模型目录、价格和粒子动画回归。真实 CLI 安装与收费模型调用不属于此次静态文档验收。
