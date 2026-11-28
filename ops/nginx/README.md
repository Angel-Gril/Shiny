# 独立域名入口

`www.shinyapi.com.conf`维护www的HTTP/HTTPS入口，永久以308跳转至`https://shinyapi.com$request_uri`，保留路径、查询与请求方法。它不加载门户或New API的前端include，因此门户/控制台更新无需覆盖此文件。

部署到`/etc/nginx/sites-available/www.shinyapi.com`，从`sites-enabled`链接启用。主域名使用 `/etc/letsencrypt/live/shinyapi.com/` 证书；www使用独立的`/etc/letsencrypt/live/www.shinyapi.com/`证书和续期配置，不提交证书或私钥。

首次部署先只启用文件中的HTTP server块，确认公网`/.well-known/acme-challenge/`可读取`/var/www/certbot`里的随机验证文件，再执行：

```sh
certbot certonly --webroot -w /var/www/certbot -d www.shinyapi.com \
  --cert-name www.shinyapi.com --non-interactive --agree-tos
```

证书成功后启用完整配置，执行`nginx -t`并平滑重载。使用源站SNI及公网入口分别验证证书、308的Location和路径/查询保留。ACME路径在HTTP与HTTPS下均保留，兼容CDN的HTTPS跳转。

`20-shiny-nginx-reload.sh`安装到`/etc/letsencrypt/renewal-hooks/deploy/20-shiny-nginx-reload`，权限0755。Certbot续期成功后先检查Nginx配置再重载；`certbot.timer`负责定期运行。可用以下命令验证www续期及部署钩子：

```sh
certbot renew --cert-name www.shinyapi.com --dry-run --run-deploy-hooks --non-interactive
```

验收期间记录主站/api配置与原证书摘要，以及四个后台服务PID，确认它们不随此入口更新而改变。回滚只停用www的独立vhost并检查/重载Nginx；保留证书以便恢复，不恢复数据库或前端版本。私有部署回执位于`/root/shiny-maintenance/www-https-20261019/`。

## 主站与 RU 响应头

独立的 `api.shinyapi.com` 入口已退役；OpenAI 兼容客户端统一使用 `https://shinyapi.com/v1`。主域名证书与自动续期只覆盖主域名，不再依赖 API 子域 DNS。保留历史发布记录中的域名用于追溯，不据此恢复旧入口。

`shiny-security-headers-map.conf` 安装到 `/etc/nginx/conf.d/`（http 上下文）；`shiny-security-headers.conf` 与 `shiny-security-csp.conf` 安装到 `/etc/nginx/snippets/`。只在需要的虚拟主机和 location 引用，其他后台服务使用原配置。

公共策略包括：HTTPS 的 `Strict-Transport-Security: max-age=86400`、`nosniff`、默认 `strict-origin-when-cross-origin` 和 `Permissions-Policy: geolocation=()`。HSTS 不包含 `includeSubDomains` 或 `preload`，HTTP 不发送 HSTS；提高保留时间前应验证各域名证书和 HTTPS 跳转。`server_tokens off` 隐藏版本和 Ubuntu 标识，响应仍显示 `Server: nginx`；此设置不代替软件安全更新。

门户使用正式 CSP。控制台正式限制 `object-src`、`base-uri` 和 `frame-ancestors`；完整资源 CSP 仅为 **Report-Only**，允许 Cloudflare Turnstile 的 script/frame/connect。当前依赖存在动态执行，浏览器能观察到 `eval` 报告；完成兼容整改前不要直接改成正式阻断。没有部署远程 CSP 报告收集端。主题初始化脚本使用 SHA-256 白名单，未来前端更新后需重新核对该哈希。上游响应自带的 CSP（尤其附件 sandbox）、Referrer-Policy 和 Permissions-Policy 优先保留。摄像头、麦克风、支付、外链和模型接口不额外禁用。

Nginx 1.24 的 `add_header` **只在当前层没有任何 add_header 时继承**；`proxy_hide_header` 也有同层覆盖问题。新增 Cache-Control、SEO 或 Set-Cookie 隐藏配置时，必须一起包含这两个安全 snippet。保留已有独立 CSP 的静态 location 只包含基础 snippet，避免重复策略。

使用转换器生成候选配置，它只写指定输出，不修改输入、不 reload：

```sh
python3 ops/nginx/security-headers.py --input /path/to/current.conf --output /path/to/candidate.conf
```

需要处理主站和 RU 的两个 vhost，以及主站当前引用的门户和控制台 location include。转换器保留缓存、SEO、自定义响应头、代理、限流和历史静态资源回退；遇到不支持的含响应头上下文（例如 `if`）会失败，需人工审查。它不是完整的 Nginx 语法解析器，生成结果仍必须用实际 Nginx 执行 `nginx -t`。不要直接改写历史不可变 release：将新 location include 放入独立配置目录，再修改 vhost 引用。

后续更新门户或控制台时，从当前生效 include 生成候选，并再次运行转换器，避免新发布遗漏这些引用。先以独立的回环监听验证，再切换；执行 `nginx -t` 成功后才 `systemctl reload nginx`。检查 HTTP 跳转、HTTPS 页面、当前/历史脚本和 CSS、401/404/413/5xx、流式响应、附件隔离，以及手机/桌面的登录和 Turnstile。不要通过测试发送真实支付、邮件或付费模型请求。回滚只恢复受影响 vhost 的备份和新增公共配置，检查后 reload，不重启应用或恢复数据库。
