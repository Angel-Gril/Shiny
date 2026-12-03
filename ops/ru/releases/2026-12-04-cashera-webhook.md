# RU Cashera 通知接入与商户配置

2026-12-04 北京时间约 00:46，RU New API 独立更新为 `shiny-ru-cashera-fe772254`，构建源码 `fe772254ca6cb63ad676346c9503f2f32fe8cc90`。功能经 PR #68 合入 `commercial/ru-portal`；同时构建 Go 与对应控制台，没有覆盖国内主站。RU 静态门户、法律正文、原有账号和 Key、其他服务均保留。

## 本轮范围

- 商户 API Key 经只读查单验证；商户已允许收款。商户后台原本把 `/wallet` 填作回调，改为 `https://ru.shinyapi.com/api/payments/cashera/webhook/live`。付款成功/失败的浏览器返回仍指向钱包。
- 由于原回调 Secret 只能看到遮盖值，且该商户没有交易，本次只重新生成 Secret；原 API Key 不变。两项秘密只存入 RU 后台配置和服务器 root 受限目录，不进入 Git。
- 商户“Методы приёма”中已开通的 `sbp`、`card`、`crypto` 设置为 `fee_payer=customer`、`merchant_fee_share_bps=0`；未启用的 Mastercard、CryptoBot、自动扣款不变。收费比例由商户合同和平台决定，未把它们写成本站模型价格或增加充值额度。
- 按站长最后选择，本轮只配置、测试 webhook，不创建付款订单，不进行实际扣款。Cashera `enabled=true` 仅用于接收和校验回调，`accept_new=false`；部署的新付款允许清单仍为 `none`。其他支付商保持原值。
- RUB/站内 USD 充值报价尚未确认。当前默认报价不参与任何订单；之后须先设置真实 `unit_price`、核实商户实际收银台域名与可见支付方式，再选择部署模块并打开新充值。

## 验收

- 当前功能提交的 11 项 CI 检查全部通过；本机支付前端 25 项测试、Linux `go test ./service ./controller -run '^TestHosted' -count=1`、前端和 Linux Go 构建通过。相关三数据库支付账本检查由 CI 运行。
- 隔离 PostgreSQL 候选验证默认不收款、管理 API 隐藏已存凭据、测试回调鉴权；1440px/390px 浏览器检查俄语配置、凭据不回显、无脚本错误或横向溢出。
- 生产公网回调：无凭据和错误 Secret 均返回 401；正确凭据及重复 `webhook.test` 均返回 200。测试前后用户余额相同、Cashera 订单数为 0。
- 在 Cashera 商户后台发出真实 `webhook.test`，平台投递日志显示 `success`、HTTP 200、第一次投递成功。这验证了平台到 RU 的通知链路；不代表真实支付与余额入账已验收。
- 更新只重启 RU；旧请求先转移并排空，保留 1,845 个旧静态文件。主站及其他组件 PID、两站首页和 RU 法律正文摘要保持原值。

后台入口：RU `/system-settings/billing/international-payments` → Cashera；商户 `/dashboard/settings` → “Интеграция” → “Вебхук”。费用承担方在商户 `/dashboard/methods` → “Кто платит комиссию” → “На клиенте”。

生产前备份、部署清单及验证记录保存在 root 私有目录 `/root/shiny-maintenance/cashera-live-20261204/`；仅恢复目标 release 或支付配置，不能用整库覆盖后续业务。后续开始真实收款后，回滚须继续处理已存在订单的通知和查单，不能直接停用凭据。
