# 默认参考可读性、数据选项与边界复核

2026-11-29；实现91224b9，描述换行整理6b86d7c；仅113部署。首页资源 `/assets/index-Ba3e9yx4.js` 与本地dist逐字节一致，SHA256 `f240e8f0e8a03ac932105823d2a9321cabf44feda89c436806e814cba9077dab`。展示环境、原生日账本/资源限制和付费配置未修改；实际模型调用0。

## 结果与范围

113的创建、意图、草稿、位置修正、字形检查、缓存预算和参考回归 **52/52通过**，包括原有两尺寸实际SDK编译。随后13款默认参考全部通过当前六组读数样例的网页字形检查；69个已登记来源选项解析后指向预期来源，全部保留原绑定。13款都有声明AOD时间，已生成固定网页亮屏/AOD帧。完整[结构化报告](reference-design-validation/summary.json)保留风险及检查范围，不删警告后宣布成功。

这不是13款新的原生/付费审计。图像透明度、弧形、专用日历/天文和图表外部遮挡仍需人工核对。多数老参考尚未登记统一数据配置；有getSettingsView只表示原生代码含手表设置入口，不证明所有平台配置选项可用，缺少该函数也不代表手机设置无效。来源/历史的真实性、全部原生设置与真机没有由网页结果推导为通过。

## 本轮修复

- 粉笔字体：SVG字符起点对应dominant-baseline，不等同Canvas的字母基线。改为用同节点central与alphabetic的实际平移合成字形，未降低碰撞阈值。PulseManiac日期与下方时间的误报消失；新增回归证明分离。检查器更新readability-2，旧草稿问题清单失效须重查。
- SkyRing 1.0.1：调整12个读数/图标/标签的区域、字号及间距，保留所有图层、来源与静态示例；当前、缺失、长值、负值不再发生原有风速、温度、压力、楼层/海拔溢出和相邻字形重叠。既有上游原生程序独立，画布变更标记工程过期，不用旧源码冒充新画布。
- trail 1.2.1：三主题电量文字的墨迹高于旧22单位框；扩大至34，保持45mm中心，并为41mm补目标像素位置。6个主题/设备组合的前后PNG字节完全相同，字形区域检查通过。第一次41mm对照发现1像素取整偏移，显式补variant定位后复测，不把偏移当作相同。
- PulseManiac：null/0/99/100/119/120/140/141/160分别只启用一个人物；100和120进入新态，140保留扭动、141疯狂；AOD始终静息人物。属于网页条件与固定值回归，不是这次新增实际SensorHistory或真机证据。

[SkyRing亮屏](reference-design-validation/skyring-active.png) · [息屏](reference-design-validation/skyring-aod.png)；[PulseManiac亮屏](reference-design-validation/pulsemaniac-active.png) · [息屏](reference-design-validation/pulsemaniac-aod.png)；[trail亮屏](reference-design-validation/trail-active.png) · [息屏](reference-design-validation/trail-aod.png)。

原独立AI-trail的[手工字体续修](trail-manual-audit.md)仍单列，不能用本次默认确定性参考替代其遗漏图标/装饰、全部配置与视觉验收。30任务真实付费评测、实际历史/生命周期和真机仍按计划待验。已有本地副本不会随参考升级被覆盖。
