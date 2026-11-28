# 文档目录

从使用、开发、部署或第三方交付入口进入。当前功能与验证边界见[验收状态](development/acceptance-status.md)，规范版本及允许字段见[规范目录](standards/README.md)。历史记录保留原结论，不代表当前功能全部通过。

| 目录 | 内容 | 建议起点 |
| --- | --- | --- |
| [guides](guides/README.md) | 编辑器操作、素材、预览、参考表盘与导出 | [编辑器使用](guides/editor-guide.md)、[AI 工作流](guides/ai-workflow.md) |
| [development](development/README.md) | 本地开发、生成器、图形能力及当前验收 | [前端运行](development/frontend-running.md)、[验收状态](development/acceptance-status.md) |
| [deployment](deployment/README.md) | 后端、HTTPS、防护、日志与原生 worker | [后端部署](deployment/backend-deployment.md) |
| [standards](standards/README.md) | 设计、控件、资源、主题和发布契约 | [能力清单](standards/capability-list.md)、[设计包规范](standards/watchface-package-standard.md) |
| [research](research/README.md) | 固定夹具、原生对照、模型审计与原始证据 | [证据索引](research/README.md) |
| [archive](archive/README.md) | 早期设计、阶段实施及历史评审 | [归档说明](archive/README.md) |

`screenshots/` 保存操作与验证截图，`images/` 保存文档插图，`mockups/` 保存早期页面设计示意。示意图、网页预览、SDK 截图和真机结果不可互相替代。

## 维护规则

- 每个主题保留一个现行说明入口；AI 操作步骤维护在使用指南，字段及补丁约束维护在规范，测试结果维护在研究记录。
- 改变契约时分别维护文档版本、交换格式和内部项目迁移。冻结的 v1/v2 规范继续保留，不用新能力改写旧协议。
- 测试记录注明来源和覆盖范围。保留失败及修复前后证据；新增通过结果不覆盖独立失败批次。
- 旧规划移入 archive 并标注历史身份；待办与未验收项以当前验收状态为准。本地 `Temp/` 不进入版本库。
- 移动文档后更新 Markdown、代码帮助链接、资源描述和生成脚本；运行 `node scripts/check-doc-links.mjs` 检查本地链接。
