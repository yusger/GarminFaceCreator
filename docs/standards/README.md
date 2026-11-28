# 规范文档

本目录集中维护设计与资源交付规范。操作说明见[使用指南](../guides/README.md)，部署见[部署维护](../deployment/README.md)，当前结论见[验收状态](../development/acceptance-status.md)，测试证据见[研究索引](../research/README.md)。

| 规范 | 版本 | 用途 |
| --- | --- | --- |
| [编辑器能力清单](capability-list.md) | 随能力目录生成 | 从共享目录生成的现有入口/本地生成边界；不代表设备验收 |
| [表盘设计基础规范](watchface-basic-spec.md) | v1.1 | 表盘设计原则、数据与 AI 创建的能力边界 |
| [表盘设计包接入规范](watchface-package-standard.md) | v1.2 | 完整表盘包的结构、资源、配置和转换验收 |
| [自定义控件交付规范](custom-widget-standard.md) | v1.0 | 一个完整复合控件的交付、内部部件和验收 |
| [布局模板交付规范](layout-template-standard.md) | v1.0 | 创建项目使用的布局模板 |
| [指针素材交付规范](hand-resource-standard.md) | v1.0 | 指针图片套装与资源接入 |
| [自动发布参考包规范](reference-release-package-standard.md) | v1.0-draft | 第三方自动发布输入、门禁与版本约束；服务待实现 |
| [内网参考发布 API](reference-publishing-api.md) | v1.0-draft | 发布认证、异步任务、动态库与回滚；接口待实现 |

文档版本与交换格式 formatVersion 分别维护；具体实现范围以各规范中的能力说明为准。Schema 继续保存在 resources/schemas/，示例包与资源库的位置保持不变。

- [自定义控件格式v2](custom-widget-v2.md)：凸几何/曲线文字/连续弧，旧v1继续保持。
- [发布配置deterministic-v2](reference-release-v2.md)：固定schema31及离线语义检查，发布API待实现。
- [本地诊断包](local-diagnostic-export.md)：主动下载与脱敏边界。

- [数据源联动规则](data-source-linkage.md)：格式、静态图标、设计量程及亮屏/AOD一致性。

- [主题预设及设置](theme-presets.md)：主题覆盖、稳定来源码与原生背景属性。
- [日/小时图表](chart-widget-design.md)：窗口、聚合、缺失和AOD缓存。
- [新增数据来源](additional-data-sources.md)：SpO2、连接、久坐、天气与日出日落。
- [AOD像素分析](aod-pixel-analysis.md)：像素分母、已核验设备参照与验证边界。

- [本地位图字体](bitmap-font-import.md)：单页FNT＋灰度PNG、固定像素及授权边界。

- [月相估算](moon-phase.md)：UTC时间、照明与周期区别、示意方向、缓存和许可。

- [主题颜色与字体角色](appearance-roles.md)：Schema49的明确引用、解绑、阈值语义、AI与设备覆盖边界。

- [外部主题项目包](theme-project-package-v1.md)：独立Schema49契约、主题/设备矩阵、字体和资源清单、离线转换边界。

- [组件主样式与实例](component-styles.md)：Schema50显式插槽、版本同步、实例覆盖、脱离和AI边界。

- [精确主题项目包 v2](theme-project-package-v2.md)：Schema50、精确双尺寸字体与组件样式；旧主题v1和发布v2保持冻结。

- [AI工程资源与绘图契约](ai-engineering-resources.md)：目标图片边界、原生字体保留、文本锚点及SDK返回类型。

## 专项契约与校验

- [AI 创建设计响应与本地安全修正](ai-design-response.md)
- [图表绘图固定数据夹具](chart-draw-fixtures.md)
- [设备能力元数据与证据](device-evidence.md)
- [可编辑几何能力（内部项目 v27）](editable-geometry.md)
- [扩展数值来源与缓存](extended-numeric-sources.md)
- [所需字形与字体资源检查](font-preparation.md)
- [基础仪表复合控件](instrument-controls.md)
- [内置单色图标的原生改色](library-icon-native.md)
- [数据格式联动与最大读数检查](metric-formatting.md)
- [确定性工程控件源映射](native-source-map.md)
- [项目资源检查](resource-inspection.md)
- [数据状态映射](state-mapping.md)
- [主题定义升级与自定义值兼容](theme-definition-upgrade.md)
- [简单异形面板与几何预算](vector-panels.md)

旧版自定义控件、发布包及主题包契约继续冻结保留。新增能力只影响声明支持的新格式，不能由内部 Schema 版本推导外部包支持范围。

- [AI 布局意图与程序排版](layout-intent.md)：独立 v1 协议、信息区实例化与旧坐标模式兼容。

- [待修复设计草稿](design-drafts.md)：安全预览、原始索引映射、本地恢复与内容损失确认。

- [分组布局位置建议](layout-corrections.md)：有界候选、圆屏/间距复核、差异确认及原始内容保留。

- [可读性检查与基线对齐](readability.md)：多状态字形、旋转/遮挡范围、问题定位及有界基线编辑。

- [设计输出、任务预算和结果复用](design-quality.md)：原生JSON参数、原子请求预算、缓存与固定评测口径。
