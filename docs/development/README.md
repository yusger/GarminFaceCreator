# 开发与架构

[返回文档目录](../README.md)。

- [前端运行与检查](frontend-running.md)：依赖、开发与构建命令。
- [当前验收状态](acceptance-status.md)：已经取得的证据、独立失败和未覆盖范围。
- [工程生成要求](generation-requirements.md)：设备、资源与输出约束。
- [本地生成器](local-generator.md)：确定性生成开放范围、拒绝规则与 AI 的区别。
- [图形能力](graphics-capabilities.md)：网页与原生 API 映射及设备差异。
- [BYOD 分区研究](byod-modular-layout.md)：未实现的分区引擎方案，保留来源与许可。

浏览器负责设计存储、模型请求、工程审阅与准备；.NET 10 后端负责验证、编译和产物，原生模拟器由隔离 worker 执行。可交换字段和资源契约统一查阅[规范目录](../standards/README.md)，不要把研究草案当成已开放能力。
