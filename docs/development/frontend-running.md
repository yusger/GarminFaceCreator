# 前端运行与检查

前端使用 React、TypeScript 和 Vite，编译后端使用 .NET 10。以下命令在仓库根目录执行；仅执行命令时才启动本地服务。

## 安装与运行

使用符合 `package.json` 中 Vite 要求的 Node.js 版本；既有验证使用 Node.js 24。安装依赖后启动：

```powershell
npm.cmd ci
npm.cmd run dev
```

开发页面默认为 `http://127.0.0.1:5173`，开发服务默认只监听本机。也可使用根目录 `start-frontend.bat`。编译接口地址按实际环境配置，见[后端部署](../deployment/backend-deployment.md)。

```powershell
npm.cmd run build
npm.cmd run preview
```

`prebuild` / `predev` 会准备资源库、默认参考、来源清单及生成的能力/AI Schema 文档。生产静态文件输出到 `dist/`，依赖目录 `node_modules/` 和构建缓存不提交。用户项目及模型配置保存在浏览器，不随服务重建迁移；导出备份见[编辑器使用](../guides/editor-guide.md)。

## 检查

```powershell
node scripts/check-doc-links.mjs
node scripts/build-ai-design-schema.mjs
node scripts/build-capability-doc.mjs --check
```

AI Schema 命令重新生成契约，应检查 `git diff` 确认没有意外漂移；文档链接检查验证文件目标，不检查远程可达性或页面锚点。

浏览器回归需要 Playwright 浏览器及可访问的测试页面：

```powershell
npx.cmd playwright install chromium
$env:GFC_TEST_URL = '<测试页面地址>'
npm.cmd test
```

使用已有 Edge 时可设置 `$env:PLAYWRIGHT_CHANNEL = 'msedge'`。常规模型回归拦截响应，不发起付费调用；实际模型测试应在获得明确授权后单独运行。检查脚本通过不等于所有模型、模拟器或真机结果都通过。

## 维护入口

- 项目迁移：`frontend/src/migrations.ts`；设备与能力以仓库目录及生成结果为准。
- 默认参考源码和描述：`resources/default-watchfaces/`，生成步骤与旧原生项目同步说明见[默认参考维护](../guides/reference-watchfaces.md)。
- [规范](../standards/README.md)、[当前验收](acceptance-status.md)、[历史实施](../archive/README.md)分别维护契约、证据结论与历史过程。
