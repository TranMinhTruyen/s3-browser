# S3Browser

**English** | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Русский](README.ru.md) | [Deutsch](README.de.md)

![Version](https://img.shields.io/github/v/release/TranMinhTruyen/s3-browser?include_prereleases&label=version)
![License](https://img.shields.io/badge/license-MIT-green)
![Platform](https://img.shields.io/badge/platform-Windows-lightgrey)

S3Browser is a desktop application built with **Wails v3** (Go backend, React + TypeScript frontend) to browse and manage buckets and objects on **AWS S3** and S3-compatible servers such as **MinIO**.

![Main window](docs/user-guide/en/images/01-main-window.png)

## Features

- Save connection profiles (secrets are stored encrypted) and connect to several accounts at once, one tab per connection. Tabs can be reordered by drag and drop and are remembered between sessions.
- Export a connection profile to a JSON file and import it on another computer. Secrets are optional; when included, they are encrypted with a password you choose.
- Up to 100 connection tabs can be open at once.
- AWS S3 and MinIO (custom endpoint, region, path style), with many authentication methods: access key, AWS CLI profile, assume role (with MFA), AWS SSO, default credential chain, anonymous, MinIO STS, LDAP, OpenID Connect (OIDC) and TLS client certificate. An extra CA certificate file can be set for MinIO servers with a self-signed certificate.
- Browse buckets, folders and objects with paginated, virtualized lists; search buckets and objects.
- View the details of a bucket (region, ARN, policy, Block Public Access, versioning, encryption, Object Lock, tags) and of an object.
- Create buckets with a permission (private, public read-only or a custom JSON policy), edit the permission later, and delete buckets (including their objects and versions). A badge on each bucket shows its policy type.
- Upload files and folders from a dialog or by drag and drop, with limits and a live progress window.
- Download one or several objects with parallel ranged downloads, a progress window, cancel, and a persistent download history.
- Delete objects and folders (with confirmation).
- **SQL mode** (S3 / SQL switch in the title bar): connect to SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB and Redis, and keep several connection profiles. For network databases, the SSL mode can be Disable, Allow, Prefer, Require, Verify CA or Verify full. Browse databases, tables, views, indexes and triggers (MongoDB collections) in an object tree, and view the structure and data of a table.
- Run queries in several tabs (cancel a running query, page through large results). The editor formats SQL, has Find and replace, suggests tables, columns and keywords from the connected database, and accepts mongosh-style MongoDB commands and Redis commands. Open and save query files (`.sql`, `.js`, `.mongodb`, `.redis`, `.txt`), also by dropping them on the window.
- Edit table data in the grid and apply it with Commit (or Rollback) for SQL databases and MongoDB; the read-only option keeps a SQLite file untouched. Open a schema diagram with View ERD in its own window (SQL databases only, not MongoDB or Redis) and create foreign keys from it with New Foreign Key (not for SQLite).
- SQL mode: export a database profile to a JSON file and import it on another computer; the saved password is optional and encrypted with a password you choose.
- SQL mode: connect to servers that need no password; after the first successful connection you are not asked again.
- SQL mode: change the editor font size (toolbar box, Ctrl+`+` / Ctrl+`-` / Ctrl+0 or Ctrl+mouse wheel); Ctrl+Space shows the hint list.
- SQL mode: Expand all and Collapse all MongoDB documents in the Grid and Tree views.
- Settings dialog: theme (light / dark / follow system), font, interface size (small / medium / large), language and launch on Windows startup; saved in `settings.json` and loaded before the UI appears.
- Interface in English, Vietnamese, Japanese, Simplified Chinese, Traditional Chinese, Russian and German.
- Automatic updates from GitHub Releases (installed Windows build), with an optional beta channel.
- Portable build that runs without installation.

| Objects | Upload |
| --- | --- |
| ![Object list](docs/user-guide/en/images/08-object-list.png) | ![Upload](docs/user-guide/en/images/13-upload-modal.png) |

| Create a bucket with a permission | Bucket details |
| --- | --- |
| ![Create bucket](docs/user-guide/en/images/31-bucket-create.png) | ![Bucket details](docs/user-guide/en/images/30-bucket-detail.png) |

| SQL workspace | ER diagram |
| --- | --- |
| ![SQL workspace](docs/user-guide/en/images/sql-workspace.png) | ![ER diagram](docs/user-guide/en/images/sql-erd.png) |

## System requirements

- Windows 10/11 (x64) with the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). The portable build ships its own WebView2.

## Installation

Download the installer from the [GitHub Releases](https://github.com/TranMinhTruyen/s3-browser/releases) page:

- **Latest** release: the stable version, built from `master`.
- **Pre-release**: the beta version, built from `staging`.

Run `S3Browser-<version>-windows-amd64-installer.exe` and follow the steps. The release also has `checksums.txt` (SHA-256) to verify the download. The installed application checks for updates by itself and can be switched to the beta channel in Settings.

The portable build is not published: build it from source (see [Build from source](#build-from-source)).

- **Installer (NSIS)**: `go tool wails3 task package` creates `build/bin/S3Browser-amd64-installer.exe`.
- **Portable**: `go tool wails3 task build:portable WEBVIEW2_DIR=<folder>` creates the folder `build/bin/S3Browser-portable` containing `S3Browser.exe`, `data/` and `webview2/`. Copy the folder anywhere and run `S3Browser.exe`. All data stays in `data/` next to the exe, and the WebView2 Fixed Version runtime in `webview2/` is used. Do not move these folders away from the exe. The portable build does not update itself.

## Build from source

Prerequisites:

- [Go](https://go.dev/dl/) 1.27 or later (see `go.mod`). Wails, sqlc and golangci-lint are declared as Go tools in `go.mod`, so there is nothing else to install for them.
- [bun](https://bun.sh/) for the frontend.
- [Rust](https://rustup.rs/) stable with the `x86_64-pc-windows-msvc` target, and the [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (C++ workload) to build the native database library `s3b_db.dll`. `setup/setup-project.sh` installs them, together with Go and bun; on a new machine it also installs Docker Desktop, Chromium for Playwright and the frontend and docs packages, builds the app and the E2E server build, and starts the test environment (`test-env/docker-compose.yml`). Turn steps off with `SETUP_E2E=0`, `SETUP_TEST_ENV=0`, `SETUP_GRAPHIFY=0`.
- [NSIS](https://nsis.sourceforge.io/) (`makensis`) to build the installer.
- The WebView2 Fixed Version (extracted CAB from Microsoft) to build the portable package.
- [Node.js](https://nodejs.org/) only to generate the docs.

Commands, run at the repo root unless noted:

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

Lint and test (run in `frontend/`; on Windows use `.exe`, for example `node_modules/.bin/biome.exe`):

```bash
node_modules/.bin/biome check src
npx oxlint src
node_modules/.bin/tsc --noEmit
node_modules/.bin/vitest run
```

Backend (in the project root):

```bash
go build ./...
go vet ./...
go tool golangci-lint run ./...
```

Native library (in `rust/`):

```bash
cargo fmt --check
cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings
cargo test
```

End-to-end tests (Playwright, in `frontend/`, local only, not in CI): they drive the real app in server mode (Go backend and `s3b_db.dll`) in Chromium. Each run copies the app into `frontend/e2e/.run/`, so your own profiles and settings are never touched. The SQL and Settings tests need nothing else; the S3 tests need an S3/MinIO server (for example `test-env/docker-compose.yml`) and are skipped when the `E2E_S3_*` variables are not set. A warning or error in the browser console fails the test. The HTML report and failure traces are in `frontend/e2e/.run/`.

```bash
bun run e2e:build
E2E_S3_ENDPOINT=http://localhost:10010 E2E_S3_ACCESS_KEY=<access key> E2E_S3_SECRET_KEY=<secret key> bun run e2e
```

Generate the user guide PDFs (one per language that has a `user-guide.md`):

```bash
bun install --cwd docs
(cd docs && bunx playwright install chromium)
bun run --cwd docs build:pdf
```

## Project structure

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

- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (section 2.11 explains how Go calls the Rust library)
- User guide (PDF): [docs/user-guide/en/S3Browser-user-guide.en.pdf](docs/user-guide/en/S3Browser-user-guide.en.pdf), source [user-guide.md](docs/user-guide/en/user-guide.md)
- [Changelog](CHANGELOG.md)

## Contributing

Open an issue to discuss a bug or an idea, then send a pull request. Before sending, run the lint and test commands above and make sure they pass. Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages (for example `feat(bucket): add object search`). See [CLAUDE.md](CLAUDE.md) for the code conventions.

## License

[MIT](LICENSE) (c) 2026 minh-truyen
