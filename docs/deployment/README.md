# 部署与维护

[返回文档目录](../README.md)。

| 文档 | 范围 |
| --- | --- |
| [后端部署](backend-deployment.md) | .NET 10、Connect IQ SDK、签名、挂载及编译 API |
| [原生验证](native-verification.md) | 隔离模拟器 worker、任务凭证与报告 |
| [HTTPS](https-deployment.md) | 域名、DNS 验证、证书与反向代理 |
| [公开体验站防护](public-demo-security.md) | 配额、访问凭证、限流和已知限制 |
| [编译审计日志](build-audit-logging.md) | IP、离线所属地、编译错误与轮转 |
| [运行镜像维护](runtime-image-maintenance.md) | 镜像更新与 SDK 资源维护 |

配置项以仓库中的 `backend/appsettings.json`、worker 配置及所选部署覆盖为准。内网测试配置与公开部署配置分别维护；历史临时配额不能作为新部署默认值，具体实施状态见[当前验收](../development/acceptance-status.md)。
