# Cashera：RU 余额充值候选接入

基于 `commercial/ru-portal` 增量开发，入口为 RU「系统设置 → 计费 → 国际支付 → Cashera」。复用现有 `HostedProviderForm`、钱包、订单恢复和一次入账事务，不新增支付服务器或商品目录，不合并国内 main 或未完成的统一支付设置分支。2026-12-04 已在 RU 部署并完成通知链路测试，公开新充值仍关闭，尚未创建付款订单或验证真实入账；见 [发布验收记录](../ru/releases/2026-12-04-cashera-webhook.md)。

## 商户配置

在完整 RU 环境合并 [cashera.env.example](cashera.env.example) 的部署选择。程序包含全部支付适配器，只有部署清单选择、后台启用和接受新付款均满足时才显示钱包按钮。默认关闭，沙箱/正式实例隔离沿用原规则。

后台填写 API key（`pk_…`）、商户回调 secret（`X-Secret`，通常 `sk_…`）、RUB 收款单价、最低充值额度和已核实的精确收银台域名（通常 `pay.cashera.cash`，支持经商户核实的专属域名）。两个凭据都视为敏感信息，页面只显示是否已保存。API key 并非可放到浏览器的公开凭据。

`unit_price` 是每 1 USD 站内额度应支付多少 RUB。例如填 90，充值 10 USD 额度报价 900 RUB；不是模型计费倍率或平台手续费。支付单保存报价和额度快照，新售价不追溯旧单。商户身份由 API key 确定，有未完成订单时禁止更换 key/回调 secret 或环境；停收款先关 accept_new，保留 enabled 和凭据处理旧单。

支付方式可留空，由托管收银台选择；或按已开通权限填写 `sbp`、`card`、`mastercard`、`crypto`、`cryptobot`。留空时请求完全省略 payment_method。固定 `card` 最低 50 RUB；其他方式和通用选择的实际最低/最高金额以商户协议及平台校验为准。当前 Integration API 即便选择 crypto 也以 RUB 报价，USDT 结算等值不作为充值金额。

商户后台开启通知并配置 secret，最终回调地址：

```text
https://ru.shinyapi.com/api/payments/cashera/webhook/live
```

保持 HTTPS 回调直接可达，不加浏览器挑战/预览验证，不缓存账户与回调。返回钱包页面不表示支付成功。原生已有订单查询、管理员恢复和后台定时核对均可使用此适配器；创建结果未知时先查原订单，避免用户重复付款。

只接收通知时可保持 `enabled=true`、`accept_new=false`，新付款部署允许清单不必选择 Cashera；允许清单只控制新付款，不阻断已有订单回调。开启新付款前确认 RUB/站内 USD 报价，不能把未使用的默认报价当成批准售价。

费用承担方在 Cashera 商户“Методы приёма” → “Кто платит комиссию”配置；“На клиенте”表示用户承担。应按每个已开通方式保存并读回 `fee_payer=customer`、`merchant_fee_share_bps=0`。客户实际应付金额以收银台展示的 `gross_amount` 为准，本站仍按保存的订单 `amount` 核验，仅发放原报价的额度，不因手续费增加额度。

## 协议与实现

- API 固定为 `https://api.cashera.cash/api/v1/integration/transactions`，创建 POST，查单 GET `/{uuid}` 或 `/by-external-id/{external_id}`。只把 X-Api-Key 发给这个 HTTPS origin，拒绝自动重定向；不接受客户端指定网关或金额。
- 金额是整数 копейки（100=1 RUB）；使用现有精确十进制转换，拒绝负数、零和超过两位小数。按本地唯一 trade_no 传 external_id，平台按商户和 external_id 幂等，创建请求不自动重试。
- webhook 用常数时间比较 X-Api-Key 和 X-Secret，**不是 HMAC/签名**，没有自造时间戳协议。鉴权后只处理 `transaction.status_updated` 的 deposit/paid；未知事件和 webhook.test 直接确认，不入账。
- 无论通知内容如何，都再通过商户 API 查当前订单，精确核对 UUID、external_id、type=deposit、RUB 和请求 amount，仅 paid 可入账。不以 net_amount、gross_amount、USDT settlement_amount 代替原报价。
- 已验证结果交给现有 `CompleteHostedPayment` 事务和远端单据唯一 claim。重复通知不重复充值；expired/failed/canceled 不删除订单关联，之后晚到 paid 仍可恢复；refunded/chargeback 不再次加额。本版不自动退款或扣回历史已消费余额，继续使用现有现金来源核查和人工操作流程。
- 对称处理 API 拒绝、网络超时、畸形响应、商户/金额不符和存储错误。回调 2xx 表示结果已处理，查询/入账暂不可确认返回 503 供上游重试；不写原始凭据或支付正文到日志。

## 研究结论和真实验收边界

[官网 AI 业务页](https://cashera.cash/oplata-podpisok-ai) 明确推广额度/Token 充值，俄区 СБП、МИР 和国际 Mastercard 比不受理俄区的平台更贴合用途，但实际开通方式仍由商户审核决定。它是支付中介，商户仍是销售方，并非已确认的 Merchant of Record。

[费用页](https://cashera.cash/tarify-cashera) 宣传 SBP/卡从 4%、crypto 从 1%，[国际卡页面](https://cashera.cash/mezhdunarodnyj-ekvajring) 写 Mastercard 从 6% 和 T+7；主页套餐数字与最低宣传值不同，实际手续费、汇率、hold、提现费及收费方必须以签约条件为准，不写死进本站价格。[公开要约](https://cashera.cash/legal/public-offer) 中服务主体信息需单独合同确认，争议条款包含证据保存和拒付费用；[AUP](https://cashera.cash/legal/acceptable-use) 也保留资料审核要求。

公开要约提及测试接入，但官方 API 文档未给独立 sandbox host、测试参数或测试卡。适配器因此只允许 live 配置，开发验收使用本地模拟供应商和合成数据；未填商户 key、未真实收款，不能把本地通过写成商户上线成功。正式开放前需取得项目审核、实际收款/结算条件、准确域名和凭据，做小额付款、重复/迟到回调、查询恢复与余额入账验收。

官方协议来源（核查于 2026-12-01）：[创建](https://docs.cashera.cash/payments/create)、[通用收银台](https://docs.cashera.cash/payments/common-payform)、[按单号查单](https://docs.cashera.cash/payments/by-external-id)、[鉴权](https://docs.cashera.cash/authentication)、[Webhook 校验](https://docs.cashera.cash/webhooks/verify)、[状态](https://docs.cashera.cash/reference/statuses)、[幂等](https://docs.cashera.cash/idempotency)。旧交易示例的 payment_url 缺 scheme，与通用收银台示例不一致；代码要求绝对 HTTPS，不擅自重写返回 URL，真实商户若出现此情况先核实协议。
