# 独立失败trail根：手工续修

2026-11-29；脚本提交2e1ecb3。沿用独立13款批次原项目、应用身份及repairRoot，原失败输入和原计数未覆盖；不是另一成功根，不重新统计为AI成功。额外模型调用0，原AI已应用修复计数1保留，手工步骤另记。

## 修复与实际验证

原源码14组Rez.Fonts引用遗漏受管理GfcBitmap_前缀；其中bitmap_ca17a1fbe681eef4b8435810000000000还多一个结尾字符。严格核对原源码SHA256后做明确映射，不使用“随便找相似资源”或非唯一文本补丁。普通文字改用已有GfcBitmapText.drawDetailed的目标像素字距/基线；日期使用已有字库支持的大写星期；修正onUpdate覆盖Sleep标志的问题，数据读取在同帧共享、息屏使用亮屏快照。

70份准备文件的字体资源完整性通过；原121图层、主题、数据配置、位图图集、项目及应用身份逐项相同。113 SDK编译通过，原生启动通过且cleanup completed。PRG下载字节摘要与worker报告一致：`a4e04e535226e0f5a8c49ae101ff4cfb572bf0c9d2395da8ee26d165f49ee1d1`。

[实际原生帧](trail-manual-audit/native.png)与[网页参考](trail-manual-audit/browser.png)、[结构化结果](trail-manual-audit/result.json)、[手工修复摘要](trail-manual-audit/repair.json)独立保留。网页使用12:34/HR80/4500步的参考数据，原生使用模拟器当时读数，时间/数据未同步，不计算像素还原分数。

## 尚未通过

文字已经可读，但原AI工程仍漏画若干背景/图标/静态装饰，改来源后的标签/单位、全部阈值、三主题设置和AOD组合仍未完整验收。不能称为视觉完全还原，也不能用SDK/启动通过替代这些检查。实际Sleep状态修复只是代码路径，尚未对此独立根追加真实生命周期回调实测；真机仍待验，dataMode保持unverified。

本地release/plan-carryover/trail-manual保存完整可编辑续修项目、Venu4_45mm_trail.prg、准备源码ZIP与字体许可、原始编译/运行记录；该交付目录继续Git忽略。默认参考库没有替换，展示环境未动。
