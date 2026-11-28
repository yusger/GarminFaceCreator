# 默认参考表盘与维护

“内置表盘”提供不可删除的默认参考；点击使用会生成独立的本地可编辑副本，使用新的项目及应用身份。“自主”标签标识自主设计来源，按统一卡片样式展示。副本不会随参考库升级自动被覆盖。

## 源码、描述与生成

默认参考的维护源位于 `resources/default-watchfaces/<参考目录>/`，使用统一描述和项目/资源文件。具体文件由各参考的描述声明，不应假定所有表盘均使用相同的内部工程目录。构建步骤 `scripts/build-default-watchfaces.mjs` 生成供页面使用的 `frontend/public/default-watchfaces/`，并通过来源脚本维护许可及字节摘要。

新增或维护参考请从[设计包接入规范](../standards/watchface-package-standard.md)、[交付规范目录](../standards/README.md)选择相应契约。将文件放入服务器目录并不等于完成注册、校验和发布；第三方自动发布 API 仍按草案状态管理，不能当成已上线接口。

从旧 WatchFace 原生项目重新同步 ClownWatch、SkyRing 或 fine-o-clock 的脚本需要外部源码目录，是开发维护工具；日常构建和部署使用仓库内已整理的资源。参考源码及图片的归属、许可不由编辑器统一改写，见[内容来源](attribution.md)。

## trail 三主题

原 Native454 合并表盘现名为 **trail**，维护源为 `resources/default-watchfaces/trail/`，包含 Apex、Trail、Vital 三套整盘预设。它们共享一个项目及框架，导出单个应用；保留主题身份，可切换整套预设，也可独立配置登记的数据、颜色与装饰。

主题默认值、当前主题覆盖及公共项分别解析，详见[主题预设及设置](../standards/theme-presets.md)。确定性整包 SDK、双尺寸模拟器矩阵、设置菜单与 Sleep 已有证据；完整硬件表现、全部配置组合和独立 AI 工程仍分别验收。早期内存故障已完成软件修复，不能把旧故障描述当成现状，也不能用确定性通过覆盖独立 AI 批次的失败。

## 其他参考的预览边界

ClownWatch 的分层预览与原生符文、渐变和字体可能不同；SkyRing 的天文及历史装饰不全是实时来源；fine-o-clock 的网页静帧不会执行 Monkey C 动画。PulseManiac、SONAR 的细节见各自[使用指南](README.md)。

修改画布后原工程会过期，需要重新生成。每款参考的模拟器、真实数据、AOD 与真机覆盖以[验收状态](../development/acceptance-status.md)及其证据为准。
