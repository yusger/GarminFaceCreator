# GarminFaceCreator

**简体中文** | [English](README.en.md)

GarminFaceCreator 是面向 Garmin Connect IQ 的可视化表盘设计器。你可以从空白画布、布局模板或内置表盘开始，也可以让 AI 按描述创作，或用 **FaceCopy** 从照片重建可编辑的表盘。调整满意后，使用本地生成器或自选模型生成 Monkey C 工程，再由 .NET 后端编译为 PRG。

> 项目仍在开发中。网页预览采用模拟数据，编译成功不代表已完成真机验证。

## 在线体验

[打开 GarminFaceCreator 公开体验站](https://ddd.yusg.xyz:61888)

体验站支持编辑、预览、AI 创建、FaceCopy 和 PRG 编译。空白设计和使用内置表盘无需模型。AI 功能需自行配置模型，调用可能产生费用。编译配额由部署者配置，当前体验站暂未启用编译配额限制。

任务查询、日志、下载和取消均使用独立访问凭证；凭证保存在当前浏览器会话，不随项目导出。丢失会话或升级前的旧任务需要重新编译。公开站不适合上传敏感项目；生产使用建议自行部署。详见[公开体验站防护与限制](docs/deployment/public-demo-security.md)。

## 页面截图

### 项目与默认参考

![表盘项目首页，第一排提供空白画布、AI 创建表盘和 FaceCopy 三个入口](docs/screenshots/projects-builtins.png)

首次使用可点击任意内置表盘封面创建副本，再到「我的表盘」继续编辑。自主设计排在前面，内置原件不可删除。

宽屏每行最多 5 张卡片，首批显示两排，包含 3 个创建入口。向下滚动会自动追加两排，也可点击「加载更多表盘」。搜索覆盖当前分类的全部项目，无需先翻到底。

首页只加载内置表盘的 WebP 封面，点击使用或导出时才下载对应工程。若下载中断，在该卡片点击重试即可，其他表盘仍可浏览。

内置自主参考 [trail](docs/guides/reference-watchfaces.md) 包含 Apex、Trail、Vital 三套主题，使用标准默认参考标签。整包 SDK、双尺寸固定矩阵、模拟器菜单与 Sleep 已有证据；全部配置组合和真机验收仍待完成，独立 AI 工程另行验收。

### FaceCopy 图片重建

在表盘项目页打开 **FaceCopy**，选择一张主图和最多两张辅助图。拖动选框的四角使其贴合屏幕外接框，核对圆形预览，再选择系列、型号、尺寸和支持图片理解的模型。多款表盘在同一张图中时，请只框选一款。

![FaceCopy 选取盘面、核对选区并指定目标设备](docs/screenshots/facecopy-crop.png)

- 精准还原优先保留布局。全控件使用可编辑图形和库内图标。混合还原还可截取局部静态装饰。风格借鉴允许重新排版。
- 点击「识别并重建」后，浏览器将所有选区发送给所选模型。检查时间、数据绑定、装饰切片和低置信度项。无法识别的项目可重新绑定或跳过。跳过读数时请同时检查相关标签。
- 通过并排、叠加、滑动或差异视图检查效果。「AI 校正一次」会额外发送当前预览，可撤销该轮调整。每次识别或校正会单独调用模型，可能产生费用。
- 在「本地精调」中勾选文字定位、原图取色或时间字体，确认对比时间与原图一致，再点「按原图校准」。字形分数只衡量预览数字的轮廓相似度。可在控件的「微调」里改选字体。检测到整圈刻度后，可单独应用或调整刻度数。局部校准与「本地避让」均不调用模型，可以撤回最近一次校正。

![FaceCopy 并排对比、文字定位、字体候选和刻度识别](docs/screenshots/facecopy-review.png)

*图中使用示例盘面和模拟识别结果演示校准流程。字形相似度仅针对时间数字。*

**在编辑器对照原图**

采用前勾选「保留选区为编辑器参考底图」。编辑时按 **R** 或点击「参考底图」切换显示，可调节透明度、查看差异或移除底图。矫正后的选区仅保存在当前浏览器，不进入项目备份、源码或编译请求。

![编辑器参考底图工具栏与表盘对照](docs/screenshots/facecopy-overlay.png)

- 「采用设计并编辑」创建本地项目。原始照片不随项目保存，保留的装饰切片会在编译时随工程提交。图中数值只用作对比。单张图无法确定隐藏状态、进度目标或原始数据算法，需在编辑器中复核。

### AI 创建表盘

选择时间风格、秒数、日期和所需子数据，配合设备、模型、参考图和提示词生成设计。

![AI创建：时间与数据选择](docs/screenshots/ai-create-options.png)

![AI创建：可编辑设计预览与采用](docs/screenshots/ai-create-45mm.png)

以上AI向导截图使用固定测试响应，展示操作与数据链路，不代表真实模型的设计质量。付费模型的独立实测及失败差异见[工程生成对照记录](docs/archive/paid-model-native454-comparison.md)。另见[设备选择](docs/screenshots/ai-create-device.png)和[混合模式示例](docs/screenshots/ai-create-41mm.png)。

### 可视化编辑器

![SkyRing 分层编辑器](docs/screenshots/skyring-layered.png)

### 动态预览与亮屏／息屏对比

![独立预览窗口](docs/screenshots/preview-studio.png)

### 模型配置

![模型服务商与模型预设](docs/screenshots/model-presets.png)

## 帮助与关于

从侧栏或编辑器工具栏打开“帮助与关于”，搜索快速开始、导出安装、常见问题和设计提醒；关于页提供来源致谢与手动服务状态检查。详见[使用说明](docs/guides/help-about.md)。

![帮助与关于](docs/screenshots/help-about.png)

## 已实现功能

- FaceCopy 将表盘照片拆解为可编辑控件，支持透视矫正、数据绑定核对、字体匹配、刻度识别和本地避让。

- 可选 [SDK 原生验证](docs/deployment/native-verification.md)：新版 Venu 4 本地工程可在独立 Linux worker 中运行，查看与下载受凭证保护的原生截图及报告；默认关闭，与编译结果、网页模拟和真机验收分别记录。

- 素材库内置胶囊数据行、分段电量轨、图标数据列和三色数据层叠；添加为单个复合对象，支持整体操作、右侧部件启用/亮屏/息屏开关、内部编辑及拆解，源码附带许可。

- 内置表盘与我的表盘分类管理、分类搜索、自主参考标签与排序；原子本地保存、冲突恢复、版本迁移及设计 JSON 导入/导出。
- AI 创建设计：选择设备、时间模式、视觉风格、复杂度、秒/日期和子数据，再加入参考图及提示词；共享Schema约束输出，逐层报错，支持可审阅的本地安全格式修正。见[响应契约](docs/standards/ai-design-response.md)。
- 设计、工程和编译分开触发；手动调整不调用模型，支持取消、错误/截断提示、响应下载，以及保存失败后的设计备份和重试。
- 控件可保存原生效果说明，随当前设计传递给后续AI工程生成；网页显示基础布局，本地生成明确提示不支持该说明。
- 圆形画布、四角缩放、多选/框选、吸附、批量操作和对齐、撤销与重做。
- 时间、日期、数据、文字、图片、圆环及基础图形控件。
- 独立预览：当前时间、随机心率、累加步数、场景切换、播放暂停、亮屏与息屏对比。
- 创建项目时选择系列、型号、表壳尺寸，显示实际屏幕分辨率；同一项目可添加多个设备，共享主设计并分别微调、生成代码与编译。
- 可选 AI 辅助设备适配：查看发送内容、对比建议效果后应用到当前设备，自动保留调整前设计快照。
- 自有设计 PulseManiac 四态静态默认参考：按心率切换人物，顶部数据区可配置，完整胸口心形内实时心率、低亮度顶部数据与手写粉笔时间；预备态已统一为黑色头部。
- 图层可按心率、步数或电量条件显示，支持上下限、缺失及息屏回退；静态 PNG 按目标设备尺寸编译。
- 13 个受保护的默认参考：ClownWatch、SkyRing、fine-o-clock、Crystal、TimelyFenix、AboutTime、KISSFace、YetAnother、Celestial、BAWF、PulseManiac、SONAR、trail；使用时创建独立副本。
- 模型服务商预设、自定义兼容接口、连接测试和模型列表获取。
- 独立设计/代码快照及保留策略；代码生成、失败原文恢复、审阅和过期检测。
- 可配置圆环、阈值兜底、文字/数据格式及独立息屏样式；网页边界检查与定位。
- 源码工程 ZIP 导出，附版本信息、完整资源与适用的第三方声明。
- 按目标检查编译就绪，增量日志/断线续看、取消、超时、产物保留与签名 PRG 下载。
- 下载文件名：`型号_尺寸_项目名称.prg`，移除空格并处理非法字符。

已提供用户主动触发、最多两轮的受控 AI 修复与差异审阅，以及目标、格式、许可和来源约束。已提供受审阅的 AI 设备布局建议；无人值守调整/修复和完整原生模拟器预览仍是后续方向。部分参考项目包含近似图层或动画静帧，实际绘制以原生工程为准。

## 布局模板与素材交付

空白创建和 AI 创建均可选择 15 个可编辑布局模板，再选择纯色或本地图片背景。背景图片在浏览器中处理，不会自动作为模型参考图发送；编译时随工程提交。素材库提供 10 套原图指针及 3 种矢量样式，支持整套添加后逐个调整。

新增紧凑仪表、运动多环、极简细线三套可编辑视觉套件，包含授权字体、图标、独立配色和息屏布局，首批支持 Venu 4 两尺寸。选择套件后在浏览器内准备目标像素字体，素材不会因此自动上传；原生显示与实际息屏仍需分别验证。

统一维护目录为 `resources/`，包含默认表盘、布局模板、控件、图片及共享字体。构建过程发布网页资源，已保存项目的旧资源 URL 保持兼容。

![布局模板与图片指针：亮屏／息屏预览](docs/screenshots/templates-hands.png)

![复合控件：单个对象与内部部件配置](docs/screenshots/compound-widget.png)

第三方交付请参阅[自定义控件规范](docs/standards/custom-widget-standard.md)、[布局模板规范](docs/standards/layout-template-standard.md)和[指针素材规范](docs/standards/hand-resource-standard.md)。当前控件规范支持已实现图层的组合；新增运行时效果仍需程序支持。

## 从设计到 PRG

| 步骤 | 操作 | 是否调用模型 |
| --- | --- | --- |
| 1. 创建设计 | 选择空白画布、模板或内置表盘，或使用 AI 创建、FaceCopy | AI 创建和 FaceCopy 识别各请求一次，其他入口不调用 |
| 2. 调整设计 | 检查预览，点击“采用设计并编辑”；移动控件、修改颜色/字号/来源、替换素材并保存 | 不调用 |
| 3. 生成工程 | 满意后点击“AI 生成代码”→“生成完整工程”，审阅并应用结果；支持范围内也可选择“本地生成（试验）” | AI生成调用；本地生成不调用 |
| 4. 编译下载 | 点击“编译”，检查日志并下载PRG | 不调用 |

设计变化后工程会标为过期，旧代码保留历史，不自动重新生成。也可以直接使用内置参考副本或从空白画布手动设计，无需先进行AI创建设计。

AI创建首版提供24小时制和整数秒；12h/AMPM、农历、节气、节假日、通知数及平滑扫秒暂未开放。参考图分为风格参考、布局参考和实际素材；仅实际素材被引用后进入项目。图片输入需要模型支持图片理解，首版不提供自动生图。

特殊原生效果在生成工程时由模型实现，网页仅显示基础或静态近似，实际效果需模拟器/真机核对。详见[AI创建操作说明](docs/guides/ai-workflow.md)及[基础规范v1.1](docs/standards/watchface-basic-spec.md)。

## 支持设备

| 系列 | 型号 | 表壳尺寸 | 屏幕分辨率 |
| --- | --- | --- | --- |
| Venu | Venu 4 | 41 / 45mm | 390 / 454 |
| Venu | Venu 3 / 3S | 45 / 41mm | 454 / 390 |
| Forerunner | Forerunner 570 | 42 / 47mm | 390 / 454 |
| Forerunner | Forerunner 970 | 47mm | 454 |
| fēnix | fēnix 8 AMOLED | 43 / 47 / 51mm | 416 / 454 / 454 |

均为圆形 AMOLED。设计使用统一的 454×454 坐标，生成提示包含目标型号、实际分辨率与缩放要求。内置参考工程当前以 Venu 4 45mm 为目标，可在其独立副本中添加设备适配，但仍需逐设备生成、编译与验证。见[多设备适配说明](docs/guides/multi-device.md)。

## 架构与数据流

```mermaid
flowchart LR
    Browser[React 网页编辑器] <--> Local[浏览器本地存储]
    Browser -->|AI 创建需求与参考图，或 FaceCopy 选区及可选校正预览| AI[用户配置的模型服务]
    AI -->|可编辑设计 JSON| Browser
    Browser -->|手动生成工程：当前设计与资源清单| AI
    AI -->|Monkey C 工程文件| Browser
    Browser -->|手动编译：源码与所需素材| API[ASP.NET Core / .NET 10]
    API --> SDK[Linux Connect IQ SDK]
    SDK -->|日志与签名 PRG| Browser
```

- API Key 保存在浏览器，可选仅会话保存或记住；不进入提示词、普通项目导出或编译后端。
- 参考图由浏览器直接发送给所选模型，设计阶段不发送到编译服务；被采用为运行素材的图片保存在本地项目，后续编译会上传所需素材。
- 模型请求由浏览器直连，服务商需要允许 CORS；后端不提供模型代理。
- 编译服务不执行上传的 Shell 或构建脚本。
- 编译配额、上传超时、存储预算及审计日志上限统一在 [backend/appsettings.json](backend/appsettings.json) 中配置，修改后需重启后端；已用次数单独持久化。
- 支持带限流、每日配额和任务访问凭证的匿名体验；尚未提供账号登录、完整多租户隔离或专业 DDoS 防护。详见[公开部署防护说明](docs/deployment/public-demo-security.md)。

## 开始使用

需要 Node.js 24、.NET 10 SDK。编译表盘还需 Docker、Java 17、Linux Connect IQ SDK、目标设备包、字体和自行保管的签名密钥。

```bash
git clone https://github.com/yusger/GarminFaceCreator.git
cd GarminFaceCreator
npm ci
npm run build
dotnet build backend/GarminFaceCreator.Api.csproj -c Release
```

仅开发前端：`npm run dev`，默认访问 `http://localhost:5173`。未连接编译服务时可以编辑和导出设计，不能生成 PRG。

完整部署、SDK 初始化与目录挂载见 [后端部署说明](docs/deployment/backend-deployment.md)。SDK、设备包、字体和私钥不随仓库分发，需要自行准备。

## 文档与目录

更新内置表盘后，依次运行 `npm run prebuild` 和 `node scripts/render-covers.mjs`，再构建前端。封面脚本需要 Playwright Chromium，已安装 Edge 时也可设置 `PLAYWRIGHT_CHANNEL=msedge`。生成的封面和设备标签位于 `frontend/src/covers/`。

完整分类入口见[文档目录](docs/README.md)，当前结论见[验收状态](docs/development/acceptance-status.md)。

- [AI创建表盘：设计、调整、生成工程与编译](docs/guides/ai-workflow.md)
- [表盘设计基础规范v1.1](docs/standards/watchface-basic-spec.md)
- [设计包接入规范v1.2](docs/standards/watchface-package-standard.md)
- [SONAR样包与历史评审](docs/archive/sonar-package-review.md)
- [页面使用与功能范围](docs/guides/editor-guide.md)
- [后端 API 与容器部署](docs/deployment/backend-deployment.md)
- [初期前端设计（历史）](docs/archive/frontend-design.md)
- [源码工程导出](docs/guides/source-export.md)
- [内容来源与许可分发](docs/guides/attribution.md)
- [内置图标素材库](docs/guides/icon-library.md)
- [本地生成试点](docs/development/local-generator.md)
- [设备与隐私自测](docs/guides/device-self-test.md)
- [预览差异与验证范围](docs/guides/preview-limitations.md)
- [问题反馈与功能建议](https://github.com/yusger/GarminFaceCreator/issues/new/choose)
- [早期阶段验证（历史）](docs/archive/stage-validation.md)

```text
frontend/         React、TypeScript、SVG 编辑器与参考包
backend/          .NET 10 编译 API 与集成测试
deploy/           Dockerfile、初始化与辅助脚本
scripts/          参考包生成工具
docs/             分类文档、规范、研究证据、历史归档与截图
compose.yaml      容器运行配置
```

运行页面测试：`npm test`。可用 `GFC_TEST_URL` 指定已部署的服务，避免启动本地开发服务器。真实模型测试需自行提供环境变量中的 Key，可能产生服务商费用。

## 参考项目与致谢

默认参考表盘中的以下项目来自社区公开仓库，本项目在其基础上进行了适配和编辑器集成：

- **SkyRing**：[daveshap/SkyRingGarmin](https://github.com/daveshap/SkyRingGarmin)，作者 [daveshap](https://github.com/daveshap)。
- **fine-o-clock / Fine’o clock**：[causeri3/fine-o-clock](https://github.com/causeri3/fine-o-clock)，作者 [causeri3](https://github.com/causeri3)。

感谢两位作者公开分享表盘源码与设计，为参考项目的布局、数据展示和动画实现提供了基础，也让可视化编辑与编译流程有了可供学习的实例。原项目及资源的版权和许可仍归各自权利人所有。

## 开源许可与第三方内容

项目按 [GNU GPL v3 或更新版本](LICENSE) 发布。第三方参考工程、字体和图片仍保留各自版权与许可，见 [第三方说明](THIRD_PARTY_NOTICES.md)。项目许可证不会额外授予商标、角色形象或插画的使用权。

许可核对：SkyRing 上游许可尚未核实；fine-o-clock 的 README 与 LICENCE 存在 GPLv3+/LGPLv3 差异，已原样保留并说明。详见第三方说明，不将公开源码等同于授权完备。

素材页现支持 Lucide/Meteocons 静态图标及 Monochrome 缓存天气绑定；网页天气为模拟场景，原生读取 Garmin 缓存。昼夜样式首版手动选择，缺失显示 N/A；不会自动定位或请求外部天气服务。

新增 **Crystal 可编辑参考**：感谢 [warmsound/crystal-face](https://github.com/warmsound/crystal-face)。包含独立小时/分钟、日期、真实基础数据和弧形目标仪表；首版 Venu 4 45mm，固定上游提交、完整 GPLv3 许可与[精简范围](frontend/public/reference-notices/Crystal-ADAPTATION.md)均保留，使用系统字体和已核查 Lucide 图标。

Crystal：[编辑器画面](docs/screenshots/crystal-editor.png) · [原生亮屏](docs/screenshots/crystal-native.png) · [原生息屏](docs/screenshots/crystal-aod.png)。

新增 **TimelyFenix 可编辑参考**：感谢 [KWottrich/TimelyFenix](https://github.com/KWottrich/TimelyFenix)。动态三周日历、周起始日/今日配色和 Garmin 缓存天气均可编辑；固定 GPLv3 来源与[适配范围](frontend/public/reference-notices/TimelyFenix-ADAPTATION.md)保留，不复制原图标字体。

TimelyFenix：[编辑器](docs/screenshots/timelyfenix-editor.png) · [原生亮屏](docs/screenshots/timelyfenix-native.png) · [天气缺失](docs/screenshots/timelyfenix-missing.png) · [息屏](docs/screenshots/timelyfenix-aod.png)。

新增 **AboutTime 文字报时参考**：感谢 [Samuel Rinnetmäki / garmin-abouttime](https://github.com/samuelmr/garmin-abouttime)。三行可分别布局、配色和选择中英文；原译文 MIT 与 Creator 原生模板 GPLv3+ 范围分别保留，见[适配说明](frontend/public/reference-notices/AboutTime-ADAPTATION.md)。

AboutTime：[英文编辑器](docs/screenshots/abouttime-editor.png) · [中文编辑器](docs/screenshots/abouttime-zh-editor.png) · [原生英文](docs/screenshots/abouttime-en-native.png) · [原生中文](docs/screenshots/abouttime-zh-native.png) · [息屏](docs/screenshots/abouttime-aod.png)。

新增 **KISSFace 彩色时间参考**：感谢 [Delfim Machado / KISSFace](https://github.com/dbcm/KISSFace)。四个时间数字独立配色，缓存心率和电量支持阈值，步数/电量使用动态分段目标条。原版液面字形与外圈弧线采用明确降级，详见[适配范围](frontend/public/reference-notices/KISSFace-ADAPTATION.md)。

新增 **YetAnother 综合数据参考**：感谢 [Laverlin / Yet-Another-WatchFace](https://github.com/Laverlin/Yet-Another-WatchFace)。分列 HH/MM、实际活动数据与可选第二时区均可编辑；第二时区采用固定 UTC 偏移，不自动调整目标地区夏令时。见[精简范围](frontend/public/reference-notices/YetAnother-ADAPTATION.md)。

新增 **Celestial 昼夜场景参考**：感谢 [Zachary Smith / Cutwell](https://github.com/Cutwell/garmin-celestial-watchface)。天空、日月标记、地景、时间与电量可独立编辑；原生使用 Garmin 日出/日落和被动缓存位置，无位置时明确回退。网页天文时间是预览样本，见[适配范围](frontend/public/reference-notices/Celestial-ADAPTATION.md)。

BYOD 的六分区/跨区思路已形成[圆屏组合控件研究方案](docs/development/byod-modular-layout.md)，保留固定版本、原 LGPL 许可和来源文件记录；目前是设计草案，不加入默认参考，也未实现分区引擎。

新增 **BAWF 黑白指针参考**：感谢 [Kevin Boone / BAWF](https://github.com/kevinboone/BAWF)。保留原源码明确的 GPLv3 版权头并补齐许可原文；时针、分针、时标、日期与电量均可编辑，支持同一 Jungle 下的黑白设计变体。见[适配范围](frontend/public/reference-notices/BAWF-ADAPTATION.md)，不直接继承原省电结论。

可编辑控件还包括分段目标仪表、三周日历、中英文文字报时、固定 UTC 偏移时间、昼夜场景及可配置转轴的动态指针。范围与验证记录见 [todo](todo.md) 和 [分阶段验收](docs/archive/stage-validation.md)。

PulseManiac 的[创建、配置与素材说明](docs/guides/pulsemaniac.md)包含实际网页/原生截图；人物 PNG 及生成提示词随项目保存，原始草稿仍留在不提交的本地临时目录。

默认参考表盘的独立目录与统一描述格式见 [default-watchfaces](resources/default-watchfaces/README.md)。ClownWatch、PulseManiac 与 SONAR 在内置卡片上标记“自主”；具体素材权利仍以各包 notices 为准。

[SONAR默认参考](docs/guides/sonar.md)：18个独立图层、12项配置、连续进度与包内字体；扫描首版静态。

- [AI 设计助手：对话调整表盘](docs/guides/ai-workflow.md)

- [精细表盘编辑：边界预览、圆周排版与字体素材](docs/guides/editor-quality.md)

- [当前实现与未验收项](docs/development/acceptance-status.md)
- [数据源联动规则](docs/standards/data-source-linkage.md)：自动格式、显式图标隐藏/恢复及设计量程。
