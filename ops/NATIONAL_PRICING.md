# 国模动态计费实施与维护

2026-12-02 已按 [Bearlab 当前公开标准数字](https://bearlab.ai/pricing) 核对其国模渠道，修正 4 项现价、补齐 11 项缺价；详见 [本轮价格、例外与验收](pricing/bearlab-national-20261202.md) 和 [模型配置清单](pricing/bearlab-national-20261202.json)。保留本站分组倍率，人民币等值额度不除以汇率；采购成本与本站售价分别记录。未匹配的 `deepseek-v4-flash` 保留生产现价，`minimax-m3.1-flash` 仍未定价；旧参考文件并非整表生产快照。

最初实施采用 XKRelay 2026-11-04 标准数字，部分缺少报价的型号保留当时审阅的零猫参考。后续单独发布的日期和来源优先于旧说明，历史请求不回算。

2026-11-24 起，V4 Pro 改按 [DeepSeek 官方人民币价目](https://api-docs.deepseek.com/zh-cn/quick_start/pricing)：闲时输入/缓存读取/输出为 4.5/0.15/13.5，峰时为 9/0.3/27，单位为每百万 Token 的站内额度数字。覆盖 `deepseek-v4-pro`、`deepseek-v4-pro-0813`、`cn:deepseek-v4-pro`；继续使用原有 `deepseekPeak()` 日历和到达时刻锁价，保持分组倍率。此前复制 XKRelay 自定义 9/0.3/27 闲时价而得到的 18/0.6/54 峰时价不再采用。其他模型的参考来源不变，历史请求不重算。

实施任务：

- [x] 增加 `deepseekPeak()`、版本化法定节假日日历、缺年回退及状态接口。
- [x] 请求到达时冻结计费时间和忙闲判定；预扣、重试、实际用量结算与日志一致。
- [x] 统一缓存创建字段，支持 Kimi OpenAI 兼容接口的 1h 用量，保留 Claude／GPT 既有行为。
- [x] 价格展示与模拟复用同一日历，说明时区、节假日和未知年份回退。
- [x] 回归测试、独立模块构建、候选服务验证、生产发布与配置回读。

日历依据：https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm 。每年更新只录入已公布通知；未覆盖年份禁止推测节假日。周一至周五 09:00–12:00、14:00–18:00（北京时间）且不在假日为峰时；周末即使调休上班也为闲时。保持旧日志和旧快照可读。

代码与发布按功能分支、增量提交及 PR 管理；只发布 New API。门户、CPA、CPAMP 不随本次更新。生产模型覆盖、会话、渠道密钥与原始验证日志保留在受忽略的 maintenance 目录，Git 只保存公开规则与代码。

验证记录：Go 受影响包在 Linux 通过；relaykit 独立测试与构建通过；前端价格逻辑 126 项、模型价格编辑相关 59 项通过。隔离 PostgreSQL 候选服务以 20 个本机模拟上游请求验证 Qwen、Kimi 的 Chat／Responses 与流式／非流式缓存结算，另验证 4 个日历场景。候选凭证和原始记录不进 Git。

生产发布：`shiny-rc47-national-381a62a`，控制台 `web-national-billing-20261104`。实现通过 PR #31 合并，16 项价格与资料回读通过；原始来源和 3 个保留报价列于 national-model-pricing.json。价格公式不再除以汇率，充值与分组配置未改。
