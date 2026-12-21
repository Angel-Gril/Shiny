# RU 首页复用主站视觉与俄语本地化

2026-12-04 北京时间 03:39，`https://ru.shinyapi.com/` 静态门户切换为 `/srv/shiny/ru-portal/releases/ru-home-dfcb72af50fbef88`。页面实现来源 `40a13222ae9bda26876ce1b764e17fd462359dda`，后续 `bbf644449` 只修正低配置 CI 的显式播放测试，不改变发布资源；PR #72 在全部六项检查成功后合入 `commercial/ru-portal`。

## 用户可见变化

- 首页采用主站的暖白/暖黑配色、蓝色品牌图形、纸面布局、首屏粒子交互、接入示例、快捷流程、教程/资源和 FAQ 区块。保留 RU 模型价格、完整缓存/条件说明及状态广场；不从国内内容库读取文章或文件。
- 默认俄语，英语可切换；标题、菜单、付款说明、FAQ、动画分类/造型/播放提示均本地化。深浅色偏好独立保存；桌面低配置、手机、省流量及减少动态设置保留静态图或显式播放。
- 登录、注册、控制台、钱包、Key 和模型 API 使用 RU 同源入口，原生同标签页跳转。保留用户协议和隐私政策链接，没有合并两站账户、渠道或余额。
- 新增 `/downloads/`，默认提供无个人密钥的 RU 连接信息 JSON。其他安装包、教程附件和稳定 R2 URL 后续单独配置在 `portal-ru/site.config.mjs` 的 `resources`；俄英文字在 `src/home-content.mjs` / `src/i18n.mjs`。配置方法见 [门户维护说明](../../../portal-ru/README.md)。本轮没有新增内容管理服务或文件上传后台。
- 构建时复用主站源码素材，在 RU 自己的不可变目录部署；运行时无国内主域名资源请求。LMM API、LIghtJUNction、QuantumNous、字体及品牌轮廓归属和许可继续保留，并在 `/legal/` 提供链接。

## 验证与发布边界

本机 `node --test portal-ru/tests/*.test.mjs` 16/16；RU 浏览器回归通过，覆盖 RU/EN、代码复制、资源下载、主题记忆、320/390/768/1440 宽度、价格/健康失败恢复、恶意元数据、真实粒子暂停和低配置显式播放。主站 `node portal/test-particles.mjs` 15 项兼容回归通过。最初 RU CI 因低核心机器等待显式播放而超时，修正测试后两次 RU CI 均成功；主站粒子默认行为没有改变。

服务器候选监听 `127.0.0.1:19764`，使用同一份 RU 价格与健康只读接口验证六条静态页面和 32 个资源文件摘要、JavaScript MIME、俄语文本与站内链接。生产在 1440px/390px 真实渲染 `/`、`/catalog/`、`/docs/`、`/downloads/`、`/legal/`、`/status/`：每页一个 h1、无中文正文残留、无横向溢出、无脚本错误；RU/EN、深浅色、手机菜单、真实粒子播放/暂停通过，没有请求 shinyapi.com 静态资源。

生产仅原子切换 `/srv/shiny/ru-portal/current` 并新增 downloads 精确 Nginx 路由，保留旧 `/ru-assets/` 摘要目录和新页安全头。一次切换校验碰到 Nginx reload 新旧工作进程短暂交接，已自动回退；增加路由读回等待后重试成功，静态摘要和保护项全部通过。New API、CPA、CPAMP、门户内容服务及 WorkBuddy 九个进程 PID 均保持原值；主站首页/配置、RU 登录页/法律正文和两库全部 options 摘要不变。没有发送模型或付款请求。

候选 Nginx 配置、本机预览与 SSH 隧道已移除或停止，临时上传包已清理。当前 New API 仍为 `shiny-ru-cashera-fe772254`；首页更新不涉及数据库迁移、支付开关或计费变更。

## 回滚与后续维护

上一静态版本为 `/srv/shiny/ru-portal/releases/ru-c0eae777`。私有部署清单、Nginx 原配置、保护摘要与回执在 `/root/shiny-maintenance/ru-portal-redesign-20261204/`。回滚时只将 `current` 切回该版本，并恢复这一轮新增 downloads 路由，执行 `nginx -t` 后 reload；不要恢复整库、覆盖控制台或删除共享旧资源。

后续发布运行 `cd portal-ru && node build.mjs`，先合并新的摘要资源到独立 shared，再切换静态 HTML release。文件内容仅存公开配置和稳定链接；生产密钥、用户文件、会话和支付订单不得加入源码。
