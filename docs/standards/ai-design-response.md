# AI 创建设计响应与本地安全修正

协议 gfc-ai-design-v1，响应Schema ID urn:gfc:ai-design-response:1。静态基准在resources/schemas/ai-design-response-v1.json，由scripts/build-ai-design-schema.mjs从aiDesign.ts同一允许字段与类型集合生成；实际请求按已选来源、秒数和复杂度进一步收紧。此规范属于AI创建设计响应，不替代第三方发布包、自定义控件或默认参考格式。旧项目及未传look/complexity的请求保留原有80层上限。

响应只包含backgroundColor和layers。沿用现有kind/source，禁止程序源码、额外字段或整盘截图。Schema覆盖基础结构/字段类型；唯一ID、圆屏、完整时间模式、数据来源、字体、AOD及资源语义仍由解析器/目标设备校验，不宣称JSON Schema通过即原生通过。模型服务不支持严格Schema协议时，仍在设计上下文携带此Schema，不发送未知API参数。

视觉指导look：free / minimal_clean / sport_data / retro_digital；时间模式DIGITAL/ANALOG/HYBRID优先，不因风格增加未勾选的数据。复杂度1–4分别最多12/24/40/80层，圆环1/2/4/8，图片2/4/8/16，基础图形4/10/18/36；这是创建预算，不是Garmin设备性能保证。

本地修正先展示清单，经用户点击后执行。无损格式修正包括：基础形状缺失无关文字size时补默认值；普通指针handShape:"line"归一为省略；仅删除完全重复的闭合点/相邻重复点及精确共线的中间顶点，并要求清理后的多边形通过完整轮廓校验。字体冲突是显式选择建议：已批准fontId与命名garminFont同时出现时，清单明确保留fontId并删除设备字体，按钮要求确认这项选择，不归类为无损或静默换字。不移动、缩放、改色或猜测数据源；不抹掉其他未知字段。修正后重新完整校验，原始响应保留、修改写入brief并可下载。剩余错误继续拒绝，不自动付费重试。

逐层错误提供layerId/field/code/message并一次展示已识别的问题；无法解析的层不猜测后续渲染。整体时间/预算/数据约束还有后置检查，未承诺一次列出所有可能组合错误。


## 批准的素材库字体（design-15-library-fonts）

文字/时间/日期/数据/图表可选`fontId`，取值为当前请求approvedLibraryFonts中的id；完整列表源自resources/shared/fonts/catalog.json。解析器将其转换为已有garminFont/customFont受管字段，不保存新的图层字段，不接受任意customFont路径或字节。省略时继续使用设备字体。指定fontId时garminFont应省略或auto；图片/图形不能携带fontId。中文日期及常见汉字仅允许chalkHan，其他缺字仍由字体资源准备检查，不能静默回退。

新增Rajdhani Light/Bold保留固定上游版本、字节摘要及完整OFL许可；id为rajdhani_light/rajdhani_bold。实际轻重来自字体轮廓，不以网页合成字重充当原生支持。库字体选择也可在创建后使用字体工作台修改或转换为固定像素排版。旧第三方发布v2仍只允许其冻结的四份字体；该AI响应扩展不改变旧交付契约。


## 批准的素材库图标（design-16-library-icons）

image层可选iconId，只允许请求approvedIcons中列出的Lucide素材。目录直接来自现有授权素材库，提供id/name/provider/license，不向模型传SVG字节。解析后得到已有libraryIcon字段（可改色、原始线宽2），仍为可编辑图片对象，颜色和AODColor由图层管理；iconId不作为新的持久化图层字段。不能与referenceId、外部URL或内嵌图片混用；未指定iconId时仍需显式标为实际素材的上传引用。

这是固定图标外观，不因选择心形就自动读取心率，不自动生成天气类别或阈值状态。联动数据槽、显隐和状态图标继续使用已有显式控件协议。新增AI选择不改变原图标的许可、资源准备、源码归属或旧第三方v2范围。


### 创建专用虚拟字段与对话边界

`fontId`、`iconId` 是 AI 创建响应的受控资源选择字段，解析后转换为注册字体或图标引用，不存入图层。AI 对话的普通 `update.patch` 不接受这些字段（包括数字等错误类型）；更换字体继续使用公开的 `font` 操作。设备范围的字体编辑由字体库完成，当前对话仍限定共享主设计。不能将创建响应字段直接复制为对话修改字段。

工程提示词engineering-17明确SDK ResourceId/字体类型及受管理13参数GfcBitmapText接口；主题和控件设置资源由前端统一合并。源码/资源的局部修复仍最多两轮，同一根不重置；repair-1把请求与服务端返回的usage写入脱敏本地历史，不保存API Key。受管理文件不可由模型修复修改。原生运行成功只证明采集到帧；服务不自动证明该帧使用真实设备数据，dataMode统一unverified，固定夹具另附明确审计。

engineering-18补充Venu4位图变换编码：AI工程包含drawBitmap2时，编译和源码导出共享准备器，将bitmap声明的automaticPalette设为false；确定性生成、其他目标和未使用该接口的AI工程不受影响。显式palette子项会拒绝并提示改用drawBitmap/调整资源，不删除用户调色板。该处理保留所有.mc字节；非索引资源可能增加PRG体积，仍由原文件/字节/原生资源预算约束。此修正源于真实palette运行异常，SDK通过后仍须实际原生复验。


## design-19：生成约束和有界局部修复

Schema与提示词同步约束字体二选一、metric/meter/chart显式source、不同控件的timePart/handType/ringSource/dateLocale及AOD颜色。创建上下文附带以12单位内缩计算的圆屏矩形安全带，供模型布置底部数据行；这属于布局指导，不降低原227半径的验证要求。不向未确认支持的服务发送新的原生结构化输出参数；目前仍用提示词Schema及本地全量校验。

设计校验失败时，仅对有唯一合法定位、可修改字段的错误提供“AI局部修复”，必须用户点击，将调用当前配置模型并可能计费。最多2轮；网络失败、取消或无效补丁也占本轮次数，不自动循环。新建一次设计生成才开启新计数。工程代码修复的计数与入口保持独立。

局部修复协议gfc-design-repair-v1：响应仅含patches，每项含已有报错图层id以及set/unset。限制允许ID/字段，不新增、删除、重排图层，不改id/name/kind或正常图层。禁止以allowClip=true、关闭aod/activeVisible隐藏必需内容。完整设计、代码、未知字段、重复ID补丁或无变化补丁拒绝应用。修复原始结果最多100k字符；仍对合并后的完整设计执行原校验，布局/字体/数据改变只形成待预览方案，不自动保存为项目。无法安全定位的身份/整体结构错误继续要求调整后生成。

参考图不会在局部修复中重新发送：只发送参考元数据、现有设计和错误，图片字节仍保留本地。使用既有请求记录与用量机制，保留原始响应、当前响应、修改字段、原始补丁和轮数；可下载修正记录。结构通过不代表视觉、原生SDK或真机通过。
