# 退役独立 API 域名与 CSP 提示核查

站长决定移除 `api.shinyapi.com`，由其在 Cloudflare 删除 DNS。服务器已移除该域名的 sites-enabled 链接与 sites-available 独立代理配置；HTTPS SNI 现在落到既有的未知主机拒绝入口，不会转到主站或 RU。

OpenAI 兼容客户端统一使用 `https://shinyapi.com/v1`。原 API 域名上的客户端需要自行修改 Base URL；原有 Key、账户和主站模型代理仍使用同一 New API 服务。主站/RU 的应用版本、计费、数据库和九个应用进程 PID 保持原值。

## 证书与配置

原 `/etc/letsencrypt/live/shinyapi.com/` 证书同时包含主站和 API 子域，直接删除 API DNS 会使原续期请求继续验证已删除的域名。现通过已有 Certbot webroot 重新签发同名证书，SAN 和续期 webroot_map 只保留 `shinyapi.com`，证书路径不变。RU 和 www 继续使用各自独立证书。

签发期间禁用目录 hook，先完成证书签发，再移除 API vhost、执行 `nginx -t` 并平滑 reload。未删除共享证书目录。公共安全头 map 更新注释；运维文档和 CPA 升级检查清单不再把已退役 API vhost 当作当前入口。历史发布记录保留原始事实。

本次候选仅监听回环端口，主站/RU/www 九项响应检查与原状态、页面摘要、CSP、缓存和 SEO 一致；API 域名的 TLS 握手按预期被拒绝。生产重复检查通过，应用 PID 保持一致。工具测试五项、CPA 升级助手语法检查与密钥扫描通过。私有回滚配置位于 `/root/shiny-maintenance/retire-api-domain-20261128/`，证书旧版本由 Certbot archive 保留。

## CSP 动态执行提示来源

实际浏览器调用栈已定位至 Zod 4.4.3：`allowsEval` 通过 `Function("")` 检测能力，`$ZodObjectJIT` 再由 `compile()` 动态生成校验函数。登录路由 `new-api/web/src/routes/(auth)/sign-in.tsx` 的 `validateSearch` 使用 Zod 校验 `redirect`；TanStack Router 调用该校验时触发动态执行。这是现有依赖的 JIT 行为，不等同于把用户的 redirect 值当作 JavaScript 执行。

严格 `script-src` 默认禁止字符串动态编译，即使调用它的脚本本身来自同源也会产生 `eval` 提示。当前完整策略是 Report-Only，因此记录违规而不阻断页面。后续可单独评估全局关闭 Zod JIT（`z.config({ jitless: true })`）并验证表单、路由和其他依赖，再讨论升级正式资源 CSP；本次只调查原因，没有修改、构建或发布前端，也未添加 `unsafe-eval`。
