# 研究与验证证据

[返回文档目录](../README.md)。当前结论汇总在[验收状态](../development/acceptance-status.md)；本目录按具体批次保留结果。固定响应、确定性工程、真实付费生成、原生夹具及真机结果分别标识，失败批次不被后续人工修复或其他成功批次覆盖。

## AI 与模型审计

- [AI 创建设计成功率优化：第一阶段](ai-design-success.md)
- [AI创建：从格式通过到布局质量](ai-layout-quality.md)
- [AI素材库图标及原生改色验收](ai-library-icon-validation.md)
- [默认参考表盘：付费工程审计（持续更新）](paid-reference-audit.md)
- [默认参考表盘：付费模型最终审计](paid-reference-audit-final.md)
- [trail 精确字体版本：付费工程与网页对照](paid-trail-final.md)
- [主题AI作用域验证](theme-ai-validation.md)
- [SkyRing 审计工程：手工显示修复](skyring-manual-repair.md)

## trail 主题、设置与生命周期

- [trail三主题浏览器固定基准](trail-browser-matrix.md)
- [trail 双尺寸三主题：固定数据原生绘图对照](trail-native-matrix.md)
- [trail 原生菜单、持久化与实际 Always-On](trail-native-lifecycle.md)
- [Native settings interaction fixture](native-settings-fixture.md)
- [原生数据选项身份验证](native-source-settings-validation.md)
- [trail 原生设置：阶段135验证记录](native-theme-settings-validation.md)
- [原生主题背景设置阶段验证](theme-background-validation.md)

## 数据与绘图验证

- [新增数据来源阶段验证](additional-sources-validation.md)
- [扩展数值与共享天气验证](extended-metrics-validation.md)
- [每日图表阶段验证记录](daily-chart-validation.md)
- [小时心率图表阶段验证](hourly-chart-validation.md)
- [正值图表绘图与AOD夹具验证](chart-drawing-fixture-validation.md)
- [异形面板与原生回归](concave-native-validation.md)
- [独立日出日落阶段验证](solar-readouts-validation.md)
- [月相估算与原生绘图验收](moon-validation.md)
- [息屏像素分析验证](aod-pixel-validation.md)

## 字体、视觉及来源基线

- [固定像素字体导入与原生对照](bitmap-font-validation.md)
- [固定像素字体精细排版验收](bitmap-typography-validation.md)
- [可编辑视觉套件及原生对照](visual-kit-validation.md)
- [固定浏览器盘面基准](capture-baselines.md)
- [Rider 原稿基线与差异（2026-11-27）](rider-source-baseline.md)
- [Rider原稿可编辑还原验证](rider-editable-validation.md)

## 上游资料与证据文件

[BYOD 原始 README](byod/BYOD-README.md)、[原许可](byod/BYOD-LICENSE.txt)与[固定来源清单](byod/source-review.json)保留原始字节。分区引擎仍是[研究方案](../development/byod-modular-layout.md)。其他证据子目录保留各自截图、元数据和测试报告；不清理失败证据或重写其数值。

- [程序排版阶段验证](layout-intent-validation.md)：独立意图协议、24 种固定设计、15 模板及 113 操作回归。

- [待修复草稿验证](design-draft-validation.md)：隔离预览、身份映射、浏览器恢复、缩放/撤销、显式内容损失与存储上限。

- [分组位置修正验证](layout-corrections-validation.md)：完整图标读数组、有界候选、显式差异与多边形等价清理。

- [多状态可读性验证](readability-validation.md)：42项113回归、字形/旋转/遮挡、基线与明确范围。

- [输出、预算和缓存验证](design-quality-validation.md)：113实际复用/恢复、并发预算、固定评测口径；真实付费评测待授权。

- [独立trail手工续修](trail-manual-audit.md)：原失败根的字体/基线和Sleep状态修复，SDK/启动通过，视觉与配置仍待验。

- [默认参考可读性与边界复核](reference-design-validation.md)：52项113回归、13参考/69来源选项、粉笔基线及两尺寸电量框像素保持。
