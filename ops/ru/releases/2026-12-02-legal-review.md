# RU 收款审核所需协议更新

按站长提供的 [用户协议范本](https://telegra.ph/Polzovatelskoe-soglashenie-10-28-41) 和 [隐私政策范本](https://telegra.ph/Politika-konfidencialnosti-10-28-65)，结合实际 Shiny RU 的 API 预付额度业务修订，不直接照抄模板。源文件在 [ops/legal/ru](../../legal/ru/README.md)，后台发布到独立 `shiny_ru` 的 `legal.user_agreement` 和 `legal.privacy_policy`。

## 正文变化

- 两份文件更新为 2026-12-02；保留此前已公布运营主体，联系方式统一为 `Ru_ShinyAPI@gmail.com`，官方 Telegram 公告频道为 `https://t.me/shinyapi`，不将频道当作客服机器人。
- 用户协议补齐公开要约、具体服务与订单、USD 内部余额和实际收款币种、电子交付、付款确认、一次性充值而非自动续费、故障/未使用余额退款和投诉入口。按范本将退款处理口径由“核实后10工作日”调整为“收到要求起10日历日”，保留依法所需的核验和银行入账差异。封禁不当然取消依法应退的未使用预付费。
- 保留已公开条件才适用的备用线路费率规则，不创建隐含加价。模型用量、赠额和可证明真实付款分别处理，协议更新不执行自动退款或余额调整。
- 隐私政策补齐当前邮箱注册、Cloudflare Turnstile、必要付款/上游/邮箱处理、数据请求时限和撤回同意流程。RU 自身外部审计当前关闭，仍说明上游的独立检查边界。
- 范本中的“数据库在俄罗斯”、从不处理敏感内容、5年/3年统一删除、Telegram机器人和自动续费并不对应当前部署，没有照抄。真实基础设施在美国；未编造主体注册号、地址、支付商已批准状态或数据本地化合规结论。支付平台如继续要求主体和数据处理资料，需按事实提供；发布本文件不保证商户审核通过。

## 发布和验证

2026-12-02 北京时间约 05:06，经 RU 现有后台 options API 发布；无应用或前端更新、无服务重启。只修改两项法律正文，主站协议、RU 其余配置、两站静态首页和九个应用 PID 摘要核对保持原值。

上线正文 SHA-256：

```text
user-agreement.md  7fdf102f60418bf29eec282e6dd84b714dc56f9339cc3944404cdaa2b9c547a8
privacy-policy.md  08cbeedd51314a9c53c486460a3bb4fee183cc9bfa9635ca4bfdbf3d78d21ff4
```

两条公开内容 API `/api/user-agreement`、`/api/privacy-policy` 与 Git 文本逐字相同，状态接口两项 enabled 均为 true。条款编号、链接格式、旧邮箱/模板占位检查通过；1440px/390px 候选及生产检查文档标题、版本日期、邮箱与 Telegram 链接、互链、首页和注册页入口、未预勾选的同意框，无页面脚本错误或横向溢出。没有发送注册、邮件或付款请求。

公开地址：

- https://ru.shinyapi.com/user-agreement
- https://ru.shinyapi.com/privacy-policy

私有旧正文及发布回执在 `/root/shiny-maintenance/ru-legal-20261202/`，不含导出的凭据。若需回滚，仅通过 RU 后台恢复两项旧正文；不恢复整库，不改主站、支付设置或运行版本。此版本记录提交到 RU 商业分支，不合并国内主站功能。
