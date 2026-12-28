# S3Browser

[English](README.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | **简体中文** | [繁體中文](README.zh-TW.md) | [Русский](README.ru.md) | [Deutsch](README.de.md)

![Version](https://img.shields.io/github/v/release/TranMinhTruyen/s3-browser?include_prereleases&label=version)
![License](https://img.shields.io/badge/license-MIT-green)
![Platform](https://img.shields.io/badge/platform-Windows-lightgrey)

S3Browser 是一款使用 **Wails v3**（Go 后端，React + TypeScript 前端）构建的桌面应用程序，用于浏览和管理 **AWS S3** 以及 **MinIO** 等兼容 S3 的服务器上的存储桶和对象。

> 本译文尚未经过母语人士审校。

![主窗口](docs/user-guide/zh-CN/images/01-main-window.png)

## 功能

- 保存连接配置文件（密钥加密存储），并可同时连接多个账户，每个连接一个标签页。标签页可通过拖放重新排序，并在下次启动时恢复。
- 可将连接配置文件导出为 JSON 文件，并在另一台计算机上导入。密钥为可选项；包含时会用你选择的密码加密。
- 最多可同时打开 100 个连接标签页。
- 支持 AWS S3 和 MinIO（自定义终端节点、区域、Path style），提供多种身份验证方式：访问密钥、AWS CLI 配置文件、担任角色（支持 MFA）、AWS SSO、默认凭证链、匿名、MinIO STS、LDAP、OpenID Connect (OIDC) 和 TLS 客户端证书。对于使用自签名证书的 MinIO 服务器，可额外指定 CA 证书文件。
- 通过分页、虚拟化的列表浏览存储桶、文件夹和对象；搜索存储桶和对象。
- 查看存储桶（区域、ARN、策略、阻止公有访问、版本控制、加密、对象锁定、标签）和对象的详情。
- 创建存储桶时指定权限（私有、公开只读或自定义 JSON 策略），之后可修改权限，并可删除存储桶（包括其中的对象和版本）。每个存储桶上的徽章显示其策略类型。
- 通过对话框或拖放上传文件和文件夹，有上限限制和实时进度窗口。
- 下载一个或多个对象，支持并行分段下载、进度窗口、取消和持久保存的下载历史。
- 删除对象和文件夹（需确认）。
- **SQL 模式**（标题栏中的 S3 / SQL 切换）：可连接 SQLite、PostgreSQL、MySQL、MariaDB、SQL Server、MongoDB 和 Redis，并保存多个连接配置。对于网络数据库，SSL 模式可选 禁用、允许、优先、必需、验证 CA 或完全验证。在对象树中浏览数据库、表、视图、索引和触发器（MongoDB 为集合），并查看表的结构和数据。
- 在多个标签页中执行查询（可取消正在执行的查询，分页查看大型结果）。编辑器支持 SQL 格式化、查找和替换，会根据所连接的数据库提示表、列和关键字，并支持 mongosh 风格的 MongoDB 命令和 Redis 命令。可打开和保存查询文件（`.sql`、`.js`、`.mongodb`、`.redis`、`.txt`），也可拖放到窗口中打开。
- 在网格中编辑表数据，对 SQL 数据库和 MongoDB 可用提交（或回滚）应用更改；只读选项可保证 SQLite 文件不被改动。通过查看 ERD 在单独窗口中打开结构图（仅限 SQL 数据库，MongoDB 和 Redis 不支持），并可用新建外键直接在图中创建外键（SQLite 不支持）。
- SQL 模式：将数据库配置文件导出为 JSON 文件，并在另一台计算机上导入；已保存的密码为可选项，并用你选择的密码加密。
- SQL 模式：可连接不需要密码的服务器；首次连接成功后不再询问。
- SQL 模式：可调整编辑器字号（工具栏中的框、Ctrl+`+` / Ctrl+`-` / Ctrl+0 或 Ctrl+鼠标滚轮）；Ctrl+Space 显示提示列表。
- SQL 模式：在表格和树视图中全部展开或全部收起 MongoDB 文档。
- 设置对话框：主题（浅色 / 深色 / 跟随系统）、字体、界面大小（小 / 中 / 大）、语言和随 Windows 启动；保存在 `settings.json` 中，并在界面出现前加载。
- 界面支持英语、越南语、日语、简体中文、繁体中文、俄语和德语。
- 通过 GitHub Releases 自动更新（Windows 安装版），可选择接收测试版。
- 无需安装即可运行的便携版。

| 对象 | 上传 |
| --- | --- |
| ![对象列表](docs/user-guide/zh-CN/images/08-object-list.png) | ![上传](docs/user-guide/zh-CN/images/13-upload-modal.png) |

| 创建带权限的存储桶 | 存储桶详情 |
| --- | --- |
| ![创建存储桶](docs/user-guide/zh-CN/images/31-bucket-create.png) | ![存储桶详情](docs/user-guide/zh-CN/images/30-bucket-detail.png) |

| SQL 工作区 | ER 图 |
| --- | --- |
| ![SQL 工作区](docs/user-guide/zh-CN/images/sql-workspace.png) | ![ER 图](docs/user-guide/zh-CN/images/sql-erd.png) |

## 系统要求

- Windows 10/11 (x64)，并安装 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。便携版自带 WebView2。

## 安装

从 [GitHub Releases](https://github.com/TranMinhTruyen/s3-browser/releases) 页面下载安装程序：

- **Latest** 版本：稳定版，从 `master` 构建。
- **Pre-release**：测试版，从 `staging` 构建。

运行 `S3Browser-<version>-windows-amd64-installer.exe` 并按步骤操作。每个发布版本还附带 `checksums.txt` (SHA-256)，用于校验下载。已安装的应用会自行检查更新，并可在设置中切换到测试版通道。

便携版不对外发布：请从源码构建（见[从源码构建](#从源码构建)）。

- **安装程序 (NSIS)**：`go tool wails3 task package` 会创建 `build/bin/S3Browser-amd64-installer.exe`。
- **便携版**：`go tool wails3 task build:portable WEBVIEW2_DIR=<folder>` 会创建文件夹 `build/bin/S3Browser-portable`，其中包含 `S3Browser.exe`、`data/` 和 `webview2/`。将该文件夹复制到任意位置并运行 `S3Browser.exe`。所有数据都保存在 exe 旁边的 `data/` 中，并使用 `webview2/` 中的 WebView2 Fixed Version 运行时。请勿将这些文件夹从 exe 旁移走。便携版不会自动更新。

## 从源码构建

前置条件：

- [Go](https://go.dev/dl/) 1.27 或更高版本（见 `go.mod`）。Wails、sqlc 和 golangci-lint 已在 `go.mod` 中声明为 Go 工具，因此无需另外安装。
- 前端使用 [bun](https://bun.sh/)。
- 带 `x86_64-pc-windows-msvc` 目标的 [Rust](https://rustup.rs/) stable，以及 [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/)（C++ 工作负载），用于构建原生数据库库 `s3b_db.dll`。`setup/setup-project.sh` 会安装它们，以及 Go 和 bun；在新机器上它还会安装 Docker Desktop、Playwright 用的 Chromium 以及 frontend 和 docs 的依赖包，构建应用和 E2E 用的服务器版本，并启动测试环境（`test-env/docker-compose.yml`）。可用 `SETUP_E2E=0`、`SETUP_TEST_ENV=0`、`SETUP_GRAPHIFY=0` 关闭对应步骤。
- 构建安装程序需要 [NSIS](https://nsis.sourceforge.io/) (`makensis`)。
- 构建便携包需要 WebView2 Fixed Version（Microsoft 提供的 CAB 解压后的内容）。
- 仅生成文档时需要 [Node.js](https://nodejs.org/)。

命令（除非另有说明，均在仓库根目录运行）：

```bash
# Install frontend dependencies
bun install --cwd frontend

# Generate the TypeScript bindings (after changing Go handlers or models; the wailsgen tag is required)
go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts

# Run in development mode (also builds s3b_db.dll from rust/ and copies it next to the exe)
go tool wails3 task dev

# Build the Windows installer
go tool wails3 task package

# Build the portable package (WEBVIEW2_DIR contains msedgewebview2.exe)
go tool wails3 task build:portable WEBVIEW2_DIR=C:/path/to/webview2
```

Lint 和测试（在 `frontend/` 中运行；在 Windows 上使用 `.exe`，例如 `node_modules/.bin/biome.exe`）：

```bash
node_modules/.bin/biome check src
npx oxlint src
node_modules/.bin/tsc --noEmit
node_modules/.bin/vitest run
```

后端（在项目根目录）：

```bash
go build ./...
go vet ./...
go tool golangci-lint run ./...
```

原生库（在 `rust/` 中运行）：

```bash
cargo fmt --check
cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings
cargo test
```

端到端测试（Playwright，在 `frontend/` 中运行，仅限本地，不在 CI 中运行）：用 Chromium 操作服务器模式下的真实应用（Go 后端和 `s3b_db.dll`）。每次运行都会把应用复制到 `frontend/e2e/.run/`，因此不会影响你自己的配置文件和设置。SQL 和设置测试无需额外准备；S3 测试需要一个 S3/MinIO 服务器（例如 `test-env/docker-compose.yml`），未设置 `E2E_S3_*` 变量时会跳过。浏览器控制台出现警告或错误时测试失败。HTML 报告和失败时的 trace 位于 `frontend/e2e/.run/`。

```bash
bun run e2e:build
E2E_S3_ENDPOINT=http://localhost:10010 E2E_S3_ACCESS_KEY=<access key> E2E_S3_SECRET_KEY=<secret key> bun run e2e
```

生成用户指南 PDF（每种有 `user-guide.md` 的语言一个）：

```bash
bun install --cwd docs
(cd docs && bunx playwright install chromium)
bun run --cwd docs build:pdf
```

## 项目结构

```
main.go            Wails app entry, registers services
internal/          Go backend: handlers, modules (bucket, db, profile, master, global, setting, update), pkg (db, logger, portable...)
models/            Input/output models shared with the frontend
rust/              Native database library s3b_db.dll (Rust), called by internal/modules/db without cgo
frontend/          React 19 + TypeScript UI (src/pages/s3 holds the S3 views (bucket and object), src/pages/sql the SQL views, bindings generated by Wails)
build/             Wails build assets and platform Taskfiles (windows)
docs/              Architecture notes, user guide, tools to build the PDFs and take the screenshots
test-env/          Docker test servers (MinIO, Keycloak, LDAP, databases) and bench scripts
sprints/           Requirements and plans per sprint
```

- 架构：[docs/ARCHITECTURE.zh-CN.md](docs/ARCHITECTURE.zh-CN.md)（第 2.11 节说明 Go 如何调用 Rust 库）
- 用户指南 (PDF)：[docs/user-guide/zh-CN/S3Browser-user-guide.zh-CN.pdf](docs/user-guide/zh-CN/S3Browser-user-guide.zh-CN.pdf)，源文件 [user-guide.md](docs/user-guide/zh-CN/user-guide.md)
- [变更日志](CHANGELOG.md)（英文）

## 参与贡献

请先开一个 issue 讨论 bug 或想法，然后再提交 pull request。提交前请运行上面的 lint 和测试命令并确保通过。提交信息请使用 [Conventional Commits](https://www.conventionalcommits.org/)（例如 `feat(bucket): add object search`）。代码规范见 [CLAUDE.md](CLAUDE.md)。

## 许可证

[MIT](LICENSE) (c) 2026 minh-truyen
