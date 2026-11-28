# 主站、API 与 RU 安全响应头

Nginx 1.24 的局部 `add_header` 会覆盖父级继承，导致 RU 首页虽设置了缓存和 noindex，却没有继承 nosniff；主站控制台与 API 也缺少统一策略。此次为 `shinyapi.com`、`api.shinyapi.com` 和 `ru.shinyapi.com` 增加公共 snippet，并在独立声明响应头或 proxy_hide_header 的 location 显式引用。

线上已平滑 reload Nginx；没有重启应用、重新构建前端或修改数据库、审计、计费、密钥。主站版本 `shiny-turnstile-062d5e12`、RU 版本 `shiny-ru-turnstile-6334c0cc` 保持原值；New API、CPA、CPAMP、门户和三个 WorkBuddy 后端及管理端的九个进程 PID 与部署前一致。

## 生效策略

- `server_tokens off` 隐藏版本、Ubuntu 标识及 Nginx 错误页中的版本；`Server: nginx` 仍保留，不安装额外模块伪装服务软件。
- HTTPS 发送 `Strict-Transport-Security: max-age=86400`，无 includeSubDomains/preload；HTTP 跳转不发送 HSTS。
- 所有相关响应（包括错误）发送 `X-Content-Type-Options: nosniff`、默认 `Referrer-Policy: strict-origin-when-cross-origin`、`Permissions-Policy: geolocation=()`。
- 主站门户保留原有正式 CSP，RU 静态门户增加同源资源正式 CSP。控制台正式限制 object/base/frame-ancestors；完整资源 CSP 为 Report-Only，允许 Cloudflare Turnstile，未部署远程报告收集端。
- 上游自带的附件 sandbox CSP 和 no-referrer 保留，不用普通页面策略覆盖。现有缓存、RU noindex、门户路由、历史静态资源和代理规则保留。

控制台既有依赖触发 `eval` 的 Report-Only 提示；本次没有放开 `unsafe-eval`，也没有把完整资源策略直接升级为正式阻断。未来需要先处理依赖兼容性、核对主题初始化脚本哈希，再逐步收紧。浏览器验证仅确认页面和真实挑战资源正常加载；没有发送账号密码、实际邮件、支付或付费模型请求，也没有重新测试真实 CAPTCHA token 的后端接受流程。

## 验证与回滚

- 本地 Nginx 工具测试 5 项通过，包含重复运行、保留 SEO/缓存/CSP/历史资源、proxy_hide_header 覆盖、非法配置和不支持上下文拒绝。
- 服务器原生 Nginx 候选仅监听回环地址；候选和生产各完成 44 项响应检查，核对状态码、缓存、SEO、MIME、正常 HTML/资源摘要、单份响应头和 HTTP 跳转。
- 候选额外验证上游 sandbox/no-referrer、SSE、503 和 413，不向生产制造付费请求或大文件上传。
- 候选和公网分别检查主站/RU 的桌面 1440px 与手机 390px：首页、登录、注册、定价，以及桌面文档和找回密码，共 20 个页面；没有脚本异常或正式 CSP 拦截。公网两站真实 Turnstile frames 均加载。

线上公共 map 位于 `/etc/nginx/conf.d/shiny-security-headers-map.conf`，两个 snippet 位于 `/etc/nginx/snippets/`。主站 location include 的新副本位于 `/etc/nginx/shiny-security-headers-20261128/`，不改写历史 release。私有原配置和部署验收记录保存在 `/root/shiny-maintenance/headers-20261128/`，不提交配置快照或原始日志。

回滚时恢复该私有目录中三个 vhost 的原文件，再移除新增公共 map/snippet，执行 `nginx -t` 成功后 reload。历史 release 未改动，可直接恢复原 include 引用；HSTS 已被浏览器缓存时最多保留一天。后续独立门户/控制台发布须再次运行 `ops/nginx/security-headers.py`，详见该目录 README。
