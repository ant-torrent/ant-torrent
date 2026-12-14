# AGENT.md — AI Agents 项目指南

## 项目与技术栈

AntTorrent 是自托管的多 BT 客户端管理 WebUI，支持 qBittorrent 和 Transmission，并提供 RSS 管理、远程目录浏览、AI 助手与 Telegram Bot 集成。

- 前端：React 19、TypeScript 5.9、Vite 8、Ant Design 6、Ant Design Plots、React Router 7、Zustand 5、i18next、dayjs。
- 后端：Go 1.26、Gin、Gorilla WebSocket、MCP Go SDK；使用标准库 `log/slog` 记录日志。
- 存储：JSON 文件持久化，无数据库。
- 部署：Docker Compose；前端由 Nginx 托管，后端为独立 Go 服务。

依赖版本以 `frontend/package.json`、`frontend/pnpm-lock.yaml` 和 `backend/go.mod` 为准。

## 项目架构

- `frontend/src/pages/`：按功能组织页面；`layouts/` 与 `router/` 管理布局和路由。
- `frontend/src/components/`、`hooks/`、`utils/`：通用组件、Hooks 和工具函数。
- `frontend/src/services/`：API 封装、公共类型与下载器适配；`stores/` 管理共享状态。
- `frontend/src/i18n/`、`theme/`：中英文资源、主题配置；`assistant/` 为 AI 助手界面。
- `backend/main.go`：服务入口；`backend/internal/api/` 注册路由、认证中间件与 HTTP handlers。
- `backend/internal/qbt/`、`transmission/`：下载器客户端；`ai/`、`telegram/`、`agent/`：外部能力集成。
- `backend/internal/auth/`、`config/`、`settings/`、`jsonfile/`：账号、服务器和应用配置及持久化。
- `docs/`：安装说明、API 参考等补充文档。

前端统一请求 `/qbt-api/*`，经 Vite（开发）或 Nginx（生产）转发为后端 `/api/*`；后端连接各下载器，前端不直接访问下载器。下载器差异集中在适配层，UI 能力判断复用 `services/downloaders.ts`。

后端相对启动工作目录读写 `data/servers.json`、`settings.json`、`auth.json`。本地默认位于 `backend/data/`；Compose 挂载仓库根目录的 `data/`。目录浏览客户端 ant-agent 位于独立仓库：<https://github.com/ant-torrent/ant-agent>；本仓库只包含服务端接入。

## 启动方式

环境：Go ≥ 1.26、Node.js ≥ 22.12（建议 Node 24）、pnpm 10；使用更新的 pnpm 时遵循其 Node 版本要求。

在仓库根目录安装依赖并启动前后端：

```bash
npm install
pnpm --dir frontend install
npm run dev
```

前端：<http://localhost:5273>；后端默认 `:8080`。端口冲突时使用 `ANT_TORRENT_PORT=18080 npm run dev`，后端与 Vite 代理会同时调整。首次打开页面需创建管理员账号，再添加可由后端访问的下载器实例。

也可在两个终端分别启动：

```bash
# 终端一：在 backend/ 执行
go run .

# 终端二：在 frontend/ 执行
pnpm dev
```

Docker 启动（仓库根目录）：

```bash
docker compose up -d
# 使用当前源码构建：
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

Compose 默认使用 GHCR 预构建镜像，页面地址为 <http://localhost:8000>；`ANT_TORRENT_TAG` 可指定镜像版本。完整部署说明见 `docs/install.md`。

## 代码规范与检查

- 遵循现有模块边界和命名；组件使用 PascalCase，Hooks 使用 `useXxx`。前端路径别名 `@/` 指向 `frontend/src/`。
- TypeScript 保持严格类型检查，类型导入使用 `import type`；复用公共组件、API 封装和 Zustand store。
- 前端遵循 `frontend/.prettierrc`：不加分号、单引号、尾随逗号、行宽 100；静态检查使用 Oxlint。
- 优先使用已有 Ant Design 组件和主题配置；页面同时考虑桌面与移动端。
- 注释与项目文档使用简体中文；前端用户可见文案使用 i18next，`zh-CN.json` 与 `en-US.json` 必须同时更新并保持键一致。后端用户文案统一维护在 `backend/internal/i18n/`。
- Go 使用 `gofmt`；配置写入复用 `internal/jsonfile`，日志使用 `log/slog`；新增业务接口放入受保护路由组。
- 不提交 `data/`、真实凭据或生成产物；保持根目录与 `frontend/package.json` 的项目版本号一致。前后端 Docker 构建上下文分别为 `frontend/`、`backend/`，不要引入对上下文外文件的依赖。

按改动范围执行检查；前端改动必须通过生产构建中的 TypeScript 检查：

```bash
# 在 frontend/ 执行
pnpm build
pnpm lint
pnpm antd:lint  # 需环境中提供 antd CLI

# 在 backend/ 执行（Go module 位于该目录）
go test ./...
```

GitHub Actions 当前负责构建并发布 Docker 镜像，不代替上述测试和 lint 检查。
