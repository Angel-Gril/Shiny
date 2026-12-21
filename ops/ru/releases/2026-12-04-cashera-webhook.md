# RU Cashera 通知接入与商户配置

2026-12-04 北京时间约 00:46，RU New API 独立更新为 `shiny-ru-cashera-fe772254`，构建源码 `fe772254ca6cb63ad676346c9503f2f32fe8cc90`。功能经 PR #68 合入 `commercial/ru-portal`；同时构建 Go 与对应控制台，没有覆盖国内主站。RU 静态门户、法律正文、原有账号和 Key、其他服务均保留。

## 本轮范围

- 商户 API Key 经只读查单验证；商户已允许收款。商户后台原本把 `/wallet` 填作回调，改为 `https://ru.shinyapi.com/api/payments/cashera/webhook/live`。付款成功/失败的浏览器返回仍指向钱包。
- 由于原回调 Secret 只能看到遮盖值，且该商户没有交易，本次只重新生成 Secret；原 API Key 不变。两项秘密只存入 RU 后台配置和服务器 root 受限目录，不进入 Git。
- 商户“Методы приёма”中已开通的 `sbp`、`card`、`crypto` 设置为 `fee_payer=customer`、`merchant_fee_share_bps=0`；未启用的 Mastercard、CryptoBot、自动扣款不变。收费比例由商户合同和平台决定，未把它们写成本站模型价格或增加充值额度。
- 第一轮按站长选择只配置、测试 webhook，不创建付款订单，不进行实际扣款。Cashera `enabled=true` 用于接收和校验回调；是否开放新付款以后台开关和部署允许清单为准，其他支付商保持原值。

## USD 余额与 RUB 报价

同日站长确认采用当前 USD/RUB 参考汇率，已将 Cashera `unit_price` 从未使用的默认值改为 `82.8380` RUB / USD，最低 1 USD，快捷档位为 1、5、10、20、50、100 USD，无充值折扣。参考俄罗斯央行 [XML 日报](https://www.cbr.ru/scripts/XML_daily.asp)，生效日 2026-12-04、USD Nominal=1、Value=82.8380。

这是保存时的固定汇率快照，不是自动刷新任务。余额、模型价格及消费日志继续显示 USD；该付款方式的报价使用 RUB，不修改全站显示汇率、国内主站或模型定价。

| 到账 USD | 基础支付 RUB |
| ---: | ---: |
| 1 | 82.84 |
| 5 | 414.19 |
| 10 | 828.38 |
| 20 | 1656.76 |
| 50 | 4141.90 |
| 100 | 8283.80 |

平台手续费由用户承担，由收银台按选择的付款方式另算，以上金额不含该费用。已将三种开通方式的 `checkout_enabled` 设为 true，解决通用收银台未展示 СБП、银行卡和加密货币的问题；未开通其他方式。允许跳转的精确收银台域名包括商户声明的 `cashera.cash`、官方文档中的 `pay.cashera.cash`，以及真实商户 API 返回并现场验证的 `payform.cashera.cash`。

价格和档位保存、读回通过，其他 RU 配置和主站配置保持原值。实际付款必须从 RU 钱包创建订单后进入 Cashera 收银台，保留本站订单与 USD 入账快照；不能把商户后台直接创建的孤立收款单当作本站钱包充值。真实支付和入账仍需付款人完成小额支付后验证。

## 钱包启用与首笔待支付订单

随后站长明确授权启用钱包入口并生成测试链接。RU 增加独立受限配置文件 `/etc/shiny-ru/cashera-pricing.env`，选择 `PAYMENTS_PROVIDERS=cashera`、`PAYMENTS_ENVIRONMENT=live`；后台 `accept_new=true`。先用临时 RU 进程承接新请求，排空原进程后重启 RU，使部署选择生效，主站及其他服务未重启。六个金额报价接口均与上表一致；公开钱包显示 Cashera 入口、USD 余额和 RUB 付款报价。

通过正常 RU 钱包付款 API 为管理员账户创建一笔 1 USD / 82.84 RUB 订单，冻结 500,000 内部 quota。首次实际商户响应使用 `payform.cashera.cash`，因初始允许名单缺少该域名而标记创建结果未知。按本地 external_id 查回唯一远端 pending 订单后，补充精确域名并使用管理员 reconcile API 绑定原订单，未重复创建交易。该链接已实际打开，确认三种付款方式均显示。

目前这笔订单仍待付款，没有预先增加用户余额；付款完成后由真实通知或查单确认入账，不手动伪造 paid。订单号、用户信息、远端 UUID 和可支付链接只保留在服务器私有记录，不进入 Git。后续创建或排查时应先查看原订单，避免误把“创建结果未知”当作需要重复付款。

## 验收

- 当前功能提交的 11 项 CI 检查全部通过；本机支付前端 25 项测试、Linux `go test ./service ./controller -run '^TestHosted' -count=1`、前端和 Linux Go 构建通过。相关三数据库支付账本检查由 CI 运行。
- 隔离 PostgreSQL 候选验证默认不收款、管理 API 隐藏已存凭据、测试回调鉴权；1440px/390px 浏览器检查俄语配置、凭据不回显、无脚本错误或横向溢出。
- 生产公网回调：无凭据和错误 Secret 均返回 401；正确凭据及重复 `webhook.test` 均返回 200。测试前后用户余额相同、Cashera 订单数为 0。
- 在 Cashera 商户后台发出真实 `webhook.test`，平台投递日志显示 `success`、HTTP 200、第一次投递成功。这验证了平台到 RU 的通知链路；不代表真实支付与余额入账已验收。
- 更新只重启 RU；旧请求先转移并排空，保留 1,845 个旧静态文件。主站及其他组件 PID、两站首页和 RU 法律正文摘要保持原值。

后台入口：RU `/system-settings/billing/international-payments` → Cashera；商户 `/dashboard/settings` → “Интеграция” → “Вебхук”。费用承担方在商户 `/dashboard/methods` → “Кто платит комиссию” → “На клиенте”。

生产前备份、部署清单及验证记录保存在 root 私有目录 `/root/shiny-maintenance/cashera-live-20261204/`；仅恢复目标 release 或支付配置，不能用整库覆盖后续业务。后续开始真实收款后，回滚须继续处理已存在订单的通知和查单，不能直接停用凭据。
