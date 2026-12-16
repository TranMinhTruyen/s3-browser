# S3Browser 架構

[English](ARCHITECTURE.md) | [Tiếng Việt](ARCHITECTURE.vi.md) | [日本語](ARCHITECTURE.ja.md) | [简体中文](ARCHITECTURE.zh-CN.md) | [繁體中文](ARCHITECTURE.zh-TW.md) | [Русский](ARCHITECTURE.ru.md) | [Deutsch](ARCHITECTURE.de.md)

這是給新進開發人員的程式碼導覽。慣例寫在 `CLAUDE.md` 中；本文說明各個部分如何組合在一起。

## 1. 技術堆疊

- 以 **Wails v3** 建構的桌面應用程式：Go 後端 + 在 WebView 中執行的 React 19 / TypeScript 前端。 僅支援 Windows。
- 後端：AWS SDK v2 (S3)、`madmin-go` (MinIO 管理)、SQLite (modernc) + goose 遷移 + sqlc、`slog`。
- 原生 DB 程式庫：以 **Rust** 撰寫的 `s3b_db.dll` (tokio + 每種資料庫一個底層驅動程式)，由 Go **不經 cgo** 載入。它負責 SQL 模式下對使用者資料庫的所有工作 (第 2.11 節)。
- 前端：Mantine 9、zustand 5 + immer、NiceModal、i18next (7 種語言：en / vi / ja / zh-CN / zh-TW / ru / de)、sonner (toast)、`@tanstack/react-virtual`、zod、dayjs。套件管理工具：**bun**。

```
s3-browser
├── main.go                 進入點：logger、Wails app、服務、主視窗
├── internal/
│   ├── app.go              建立 DB、模組與 handler；Shutdown
│   ├── handlers/           精簡的 Wails 服務 (繫結到前端)
│   ├── modules/
│   │   ├── global/         共用的連線容器與存取快取
│   │   ├── profile/        連線設定檔 (機密資料加密)
│   │   ├── master/         主資料 (區域等)
│   │   ├── bucket/         連線、儲存貯體、儲存貯體政策、物件、上傳、下載、搜尋
│   │   ├── db/             SQL 模式：DB 設定檔、連線、查詢 -> 呼叫 s3b_db.dll
│   │   ├── setting/        應用程式設定 (settings.json)、記住的索引標籤 (tabs.json)、開機自動啟動
│   │   └── update/         從 GitHub Releases 自動更新
│   └── pkg/                cnst、db (schemas、queries、sqlc)、logger、memprobe、portable、utils
├── models/                 輸入/輸出模型 + alias.go
├── rust/                   s3b_db.dll 與 s3b_file.dll 的 Cargo 工作區：src/{ffi,dispatch,context}.rs、protocol/、drivers/、crates/{s3b_ffi,s3b_file}, tests/
├── frontend/
│   ├── bindings/           自動產生的 Wails 繫結 (請勿編輯)
│   └── src/                common、components、pages (pages/s3, pages/sql)、locales、test
├── build/                  各平台封裝 (Windows NSIS、portable 等) 以及 Taskfile (build:dll、copy:dll)
├── test-env/               Docker 測試伺服器 (MinIO、Keycloak、LDAP、6 種資料庫)、效能測試指令碼
└── docs/                   本文件 + PDF 工具
```

## 2. 後端

### 2.1 分層

```mermaid
flowchart LR
  main[main.go] --> app[internal/app.go]
  app --> H[handlers]
  H --> M[modules/*/module.go]
  M --> S[submodule_*_mng.go]
  S --> G[(modules/global)]
  S --> DB[(SQLite via sqlc)]
  S --> S3[(S3 / MinIO)]
  S --> DLL[[s3b_db.dll - Rust]]
  DLL --> UDB[(user databases)]
```

- `main.go` 建立 logger 與 Wails app，使用 `application.NewService` 註冊六個 handler (bucket、db、master、profile、setting、update)，並建立主視窗 (`EnableFileDrop: true`)。
- `internal/app.go` 的 `NewApp` 會開啟資料庫並執行遷移，建立 `KeyManager` (機密資料加密)，建構各模組，再於其上建構 handler。`Shutdown` 會取消傳輸、中斷所有連線並關閉資料庫。
- **Handler** (`internal/handlers/*_handler.go`) 很精簡：只呼叫模組。其公開方法會成為 TypeScript 繫結。
- **模組** (`internal/modules/<name>/module.go`) 提供附有文件註解的公開 API。實際工作拆分到 `submodule_<x>_mng.go` 中未匯出的子模組 (`submoduleXxxMng`，建構函式 `newSubmoduleXxxMng`)。

### 2.2 輸出與訊息代碼

每個 handler 都傳回 `models.Output[T]` (`Result`、`MessageList`、`Body`)。

```go
output := models.NewOutput[T]()
output.AddMessage(msg)             // 維持 Result = true
return output.ThrowError(msg)      // Result = false + 訊息
```

- 訊息以 `models.NewMessage` / `models.NewParamsMessage(type, module, CODE, errorDetail, params)` 建立。類型：`S` 成功、`E` 錯誤、`W` 警告、`I` 資訊 (`internal/pkg/cnst`)。
- 代碼是每個 `module.go` 開頭的 `var`，格式為 `<PREFIX><S|E|W><NNN>` (`S3E006`、`PFE001`、`MTE001`、`UPE004`)。
- 前端以鍵 `ipcMessage:<moduleName>.<CODE>` 翻譯訊息，因此**每個新代碼都需要在 `frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/messages/ipcMessage.json` 中新增鍵**。
- 新模型放在 `models/<domain>/` 下 (`*_input.go`、`*_output.go`，json 標籤使用 camelCase)，且必須在 `models/alias.go` 中重新匯出。

### 2.3 連線容器與存取快取 (`modules/global`)

`global.Module` 持有 `connContainer`，也就是由 `sync.RWMutex` 保護的 `map[id]*S3Conn`。`S3Conn` 包含 S3 用戶端、presign 用戶端、選用的 MinIO 管理用戶端、`http.Transport` 以及憑證 (`Creds`、`CredInfo`)。`profile` 負責登錄連線，`bucket` 負責讀取 (`GetConnContainer`)。`RemoveConn` / `ReplaceConn` 會傳回舊連線，並且**絕不自行關閉**：關閉會產生網路 I/O，因此由呼叫端在釋放鎖之後關閉。

每個連線還擁有一個 `AccessCache` (`access_cache.go`)：依儲存貯體名稱記錄讀取、寫入、刪除存取是否被拒絕，以及以徽章顯示的儲存貯體政策模式。項目在 `accessTTL` (5 分鐘) 後過期。`Reset` 會遞增 generation，因此在重設之前開始的探測 (使用舊憑證) 無法寫入結果。儲存貯體清單利用它標示無法存取 / 唯讀的儲存貯體，而不必重新探測每個儲存貯體。

### 2.4 Context 與取消

- 接收 `ctx` 的 handler 取得的是 Wails 呼叫 context，它會在前端取消呼叫時結束，但與應用程式生命週期無關。
- `withCallContext(ctx, appCtx, timeout)` (`modules/bucket/call_helper.go`) 為單次呼叫衍生 context：前端取消、應用程式關閉 (`context.AfterFunc`) 與逾時都會使其停止。務必 `defer` 傳回的 cancel。
- `isCallCanceled(ctx)`：被取消的呼叫會**靜默**傳回 `Result=false` (沒有人在等待)；逾時仍會回報。
- 並行處理使用帶 `SetLimit` 的 `errgroup`。`g.Go` 內的程式碼不得 panic：Wails 不會復原額外 goroutine 的 panic。

### 2.5 事件

後端到前端的事件是 `modules/<x>/events.go` 中的常數，命名為 `domain:kebab-name`，例如 `uploader:upload-progress-batch`、`downloader:download-progress-batch`、`uploader:files-dropped`、`bucket:credential-expiring` 與 `update:state-changed`。它們在 `init()` 中以 `application.RegisterEvent[PayloadType](name)` 註冊；必須直接從 `init` 呼叫，繫結產生器才會輸出酬載型別。進度事件採批次傳送：一個共用的 200 ms 計時器 (`utils.BatchReporter`) 傳送單一事件，包含所有執行中工作的進度 (`{items: [...]}`)。拖放的檔案來自 `main.go` (`WindowFilesDropped` -> `BucketHandler.FilesDropped`)，並重新發出為 `uploader:files-dropped` / `uploader:picker-files-dropped`。

### 2.6 資料庫

SQLite 檔案 `data.db` 位於應用程式資料目錄 (見 `internal/pkg/portable`；WAL、啟用外部索引鍵、啟動時備份)。

- 遷移：goose，`internal/pkg/db/schemas/NNNNNN_name.sql`，由 `db.RunMigrations` 執行。
- 查詢：`internal/pkg/db/queries/<domain>/<snake_name>.sql`，附 `-- name: PascalName :one|many|exec`；SQL 使用逗號置於行首的寫法。
- 程式碼：`go tool sqlc generate` 寫入 `internal/pkg/db/sqlc` (自動產生，請勿編輯)。

### 2.7 應用程式設定與記住的索引標籤 (`modules/setting`)

佈景主題、字型、語言、開機自動啟動與更新選項 (`autoUpdate`、`betaUpdate`) 儲存在與 `data.db` 相同資料目錄下的 `settings.json` (不在 SQLite 中)。

- `GetSettings`、`SaveSettings`、`ResetSettings` (`SettingHandler`)。值會依固定清單驗證 (`submodule_setting_mng.go` 中的 `languages` 包含 7 個語言代碼)；檔案遺失或損毀時會回復為預設值 (`light`、`sf-pro`、`en`、自動更新開啟)，未知的值只會重設該欄位。
- 寫入在互斥鎖下以不可部分完成的方式進行 (暫存檔 + rename)。`ResetSettings` 只傳回預設值；在 Save 之前不會寫入任何內容。
- `SaveSettings` 成功後，handler 會把 `betaUpdate` 與 `autoUpdate` 傳給 `update.Module` (`SetBeta`、`SetAutoUpdate`)。
- 開機自動啟動會寫入 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (`autostart_windows.go`)。可攜版與其他作業系統不支援 (`autostartSupported=false`)。Save 先寫檔案，再寫登錄；若登錄失敗，檔案維持舊值，並傳回警告 `STE003`。
- `main.go` 只讀取一次佈景主題，用來在頁面載入前設定視窗背景色。
- 記住的索引標籤：`GetTabState` / `SaveTabState` (`SettingHandler`) 讀寫 `tabs.json` (`submodule_tab_mng.go`)：索引標籤順序、使用中的索引標籤，以及每個索引標籤的設定檔。檔案遺失、格式錯誤或無效時會得到空狀態。

### 2.8 驗證與連線 (`modules/profile`、`modules/bucket`)

設定檔具有 `provider` (`aws` 或 `minio`) 與 `authType` (`internal/pkg/cnst/auth.go`)。`cnst.IsAuthTypeValid` 驗證這組組合；清單必須與遷移 `000002_auth_methods.sql` 的 CHECK 以及前端的 `authMethods.ts` 一致。

| Provider | 驗證類型 |
|---|---|
| `aws` | `static`、`sharedProfile`、`assumeRole`、`sso`、`defaultChain`、`anonymous` |
| `minio` | `static`、`minioAssumeRole`、`minioLdap`、`minioOidc`、`minioCert`、`anonymous` |

- 設定檔儲存在 SQLite 中：非機密選項放在 JSON 欄位 (`auth_config`)，機密資料以 `KeyManager` 加密 (`auth_secret`)。
- `buildCredentials` (`submodule_cfg_credentials.go`) 解析該驗證類型的憑證並**只擷取一次**，因此錯誤的設定檔、過期的 SSO 工作階段或被拒絕的角色，會在連線時就以專屬訊息 (`S3E030` - `S3E038`、`PFE009`) 失敗，而不是等到第一次請求。
  - 以 AWS CLI 為基礎的類型 (`sharedProfile`、`sso`、`assumeRole`、`defaultChain`) 使用 SDK 組態檔。帶有 MFA 序號的 `assumeRole` 只會使用一次一次性驗證碼，因此沒有新驗證碼就無法更新。
  - `minioAssumeRole` (存取金鑰 + 私密金鑰) 與 `minioLdap` (LDAP 使用者 + 密碼) 向 MinIO STS 端點 (即 S3 端點) 要求憑證。憑證會在到期前**自動更新**，因為機密資料保留在 provider 內部的記憶體中 (絕不寫入記錄檔)。
  - `minioCert` 以 TLS 用戶端憑證向 MinIO STS 要求憑證 (mTLS，`AssumeRoleWithCertificate`，需要 https)。PEM 金鑰可以是 PKCS#8 加密的 (`submodule_cert_loader.go`)。
  - `minioOidc` 以 OpenID Connect 登入取得的權杖換取 MinIO 憑證 (`AssumeRoleWithWebIdentity`)。
  - `anonymous` 傳送未簽署的請求；由於匿名用戶端無法列出儲存貯體，儲存貯體必須由使用者輸入。
- **OIDC** (`submodule_oidc_login.go`)：搭配 **PKCE** 的授權碼流程，僅支援公開用戶端。系統瀏覽器開啟 IdP 頁面，`127.0.0.1` 上的本機伺服器接收重新導向後隨即關閉。登入在 5 分鐘後逾時 (`oidcLoginTimeout`)。工作階段 (權杖) **只存在於後端記憶體中**，最多重複使用 10 分鐘 (`oidcSessionTTL`，同時受權杖到期時間限制)，每次連線只能使用一次；前端只持有 `sessionId`，永遠看不到權杖。工作階段已被使用時需要重新登入 (`S3E030`)。OIDC 設定檔不會自動連線 (`cnst.IsAutoConnectAllowed`)，帶有 MFA 序號的 `assumeRole` 設定檔也一樣。
- **URL 安全性**：來自 IdP 的每個 URL (issuer、探索文件中的端點) 都必須通過 `utils.IsSecureUrl` (`internal/pkg/utils/url.go`)：`https`，或僅對回送主機允許 `http`。設定檔表單也以相同方式驗證 (`profile/submodule_auth_mng.go`)。
- **自訂 CA**：任何 MinIO 驗證類型都可以加入 CA 檔案 (`AuthConfig.CaFile`)。`newTransport` 將其加入系統憑證集區 (無法載入時傳回 `S3E049`)，且只套用於 MinIO 的 transport (S3 與 STS)；連線到 IdP 時使用作業系統的信任存放區。`newTransport` 一律設定 `TLSClientConfig`，因為 minio-go 在 mTLS 時會寫入其中。`ChooseAuthFile` 開啟原生對話方塊來選擇憑證、金鑰與 CA 檔案；取消對話方塊不算錯誤 (`utils.IsDialogCancelled`)。
- **重新驗證**：`ReauthConnection` 在不中斷連線的情況下更新其憑證 (替換 `SwapCreds` 背後的 provider，`madmin` 透過同一個 provider 讀取)，因此進行中的傳輸會繼續。設定檔未儲存的機密 (`mfaCode`、`secretKey`、`ldapPassword`) 僅在該次呼叫時由前端提供。
- **到期警告**：當憑證在沒有使用者操作的情況下無法更新 (`CredInfo.Refreshable=false`)，後端會在到期前發出 `bucket:credential-expiring` (`CredentialExpiringOutput`)；前端 (`useCredentialExpiring`) 顯示 toast。

### 2.9 儲存貯體管理與儲存貯體政策 (`modules/bucket`)

- `CreateBucket`、`GetBucketDetail`、`GetBucketDeleteInfo`、`DeleteBucket`、`GetBucketPolicy`、`PutBucketPolicy` 與 `CheckBucketAccess` 位於 `module.go`；實際工作在 `submodule_bucket_mng.go`、`submodule_bucket_detail.go`、`submodule_bucket_delete.go`、`submodule_bucket_edit_mng.go` 與 `submodule_bucket_policy.go` 中。
- 儲存貯體的**存取模式**：`private` (無政策)、`public` 唯讀 (對 `*` 開放 `GetObject`、`ListBucket`、`GetBucketLocation`) 與 `custom` (JSON)。沒有 ACL。由於 MinIO 傳回正規化後的政策，政策依語意比較 (`samePolicy`)。在真實的 AWS 上，政策請求會送往儲存貯體所在區域 (`policyOptFns`)，Block Public Access 只會讀取並以警告顯示 (儲存被它封鎖的公開政策時傳回 `S3E058`)。
- 建立儲存貯體時可在同一次呼叫中設定存取模式。若儲存貯體已建立但政策設定失敗，儲存貯體會保留，`Result` 仍為 true 並傳回一則警告 (`S3W011`，Block Public Access 的情況為 `S3W012`)。
- **徽章**：儲存貯體清單顯示每個儲存貯體的政策模式 (`PolicyBadge`)。`GetListBucket` 從 `AccessCache` 填入 `PolicyMode`，平行讀取缺少的部分，且只快取確定的答案 (`isSurePolicyError`)，因此逾時會被重試。匿名連線會被略過。
- **刪除**：使用者輸入儲存貯體名稱。非空的儲存貯體會先被清空 (透過共用的 `batchDeleter` 刪除所有版本與刪除標記)，然後執行 `DeleteBucket` (逾時 30 分鐘)。具有 Object Lock 的非空儲存貯體會在刪除任何物件之前遭到拒絕 (`S3E063`)。沒有進度事件，也沒有取消按鈕；關閉應用程式會靜默停止刪除。只有在確定帳戶被拒絕 `s3:DeleteBucket` 時才會隱藏「刪除」選單項目 (`AccessDelete`)。
- 匿名連線不能建立、修改或刪除儲存貯體 (`S3E054`)，但可以開啟詳細資料抽屜。

### 2.10 自動更新 (`modules/update`)

`update.Module` 在 `TranMinhTruyen/s3-browser` 的 **GitHub Releases** 中檢查新版本，下載 NSIS 安裝程式並執行。`UpdateHandler` 提供 `GetUpdateState`、`CheckUpdate`、`DownloadUpdate` 與 `InstallUpdate`。

- **支援的組建**：僅限透過 NSIS 安裝程式安裝的 Windows 組建 (安裝程式會在 exe 旁寫入 `uninstall.exe`；`installSupported`)。可攜版、解壓縮版組建與其他作業系統不受支援，前端會隱藏此功能 (`supported=false`)。dev 模式為方便測試一律開啟。版本號來自 `build/config.yml` (內嵌於 `main.go`)。
- **管道**：一個 GitHub provider 僅用於穩定版，另一個同時包含預先發行版；選項 `betaUpdate` 選擇管道 (`SetBeta`)。開啟 beta 時，只有更新的預先發行版才算數。
- **檢查**：`CheckUpdate` 在使用者要求時執行。`autoUpdate` 開啟時，迴圈會在啟動 10 秒後檢查，之後每 6 小時 (`checkInterval`) 檢查一次，發現新版本會自動開始下載；迴圈中的失敗只會寫入記錄。
- **總和檢查碼**：發行資產 `checksums.txt` 必須提供安裝程式 `S3Browser-<version>-windows-<arch>-installer.exe` 的 SHA-256。檔案在下載到暫存目錄的同時計算雜湊，不相符就刪除 (`UPE004`)。由於其他程式可以寫入暫存目錄，`InstallUpdate` 會在執行前再次驗證。下載只會連到 GitHub 的主機。
- **安裝**：安裝程式透過 `ShellExecute` 靜默執行 (UAC 提示，`/S /relaunch /D=<安裝目錄>`)，接著應用程式結束，由安裝程式啟動新版本。若無法執行安裝程式，應用程式會繼續執行 (`UPE005`)。下載的安裝程式會在下次啟動後清除。
- **狀態**：`UpdateStateOutput` (`supported`、`state`、`currentVersion`、`version`、`releaseUrl`、`written`、`total`、`errorCode`，`state` 為 `error` 時的 `UPE...` 代碼)。`state` 為 `idle`、`checking`、`upToDate`、`available`、`downloading`、`ready` 或 `error`。每次變化，以及下載期間每 200 ms，都會透過事件 `update:state-changed` 傳送。
- **訊息**：`UPS001` (已是最新版本)、`UPE001` (無法檢查)、`UPE002` (GitHub 限流)、`UPE003` (無法下載)、`UPE004` (總和檢查碼)、`UPE005` (無法執行安裝程式)、`UPE006` (沒有適用於這台電腦的安裝程式)。

### 2.11 SQL 模式：Go 如何呼叫 Rust (`modules/db` -> `s3b_db.dll`)

**對使用者所連線資料庫的所有工作都由 Rust 完成**：開啟連線、執行 SQL、拆分陳述式、物件樹、分頁、值的轉換、寫入資料表的變更與取消。Go 只是橋樑：檢查輸入、送出請求、把錯誤轉成訊息，並原樣傳遞結果。應用程式自身的 SQLite (設定檔、設定) 仍由 Go 處理。

```mermaid
flowchart LR
  ST["Stores (pages/sql, pages/erd)<br/>dbProfileStore, dbTreeStore,<br/>sqlTabStore, sqlHintStore, erdStore"] -->|callIPC| H[DbHandler]
  H --> M["modules/db<br/>profiles, connections, input checks"]
  M -->|"JSON, no cgo"| DB[["s3b_db.dll<br/>7 drivers"]]
  M -->|"JSON, no cgo"| FL[["s3b_file.dll<br/>query files"]]
  DB --> U[(user databases)]
```

- **Store**：`dbProfileStore` (已儲存的設定檔及哪些已連線)、`dbTreeStore` (物件樹及樹上已開啟的資料庫)、`sqlTabStore` (SQL 分頁、資料表分頁、查詢檔案)、`sqlHintStore` (編輯器提示用的 schema 中繼資料，每個設定檔加資料庫只載入一次)，ERD 視窗中還有 `erdStore`。它們透過 `callIPC` 呼叫 `DbHandler` 的繫結，因此前端並不知道 Rust 的存在。
- **`modules/db`** (`Module`)：設定檔 (`submodule_profile_mng.go`：驗證、非機密選項存為 JSON、密碼與 S3 設定檔一樣用 `KeyManager` 加密)、連線 (`submodule_conn_mng.go`)、查詢 (`submodule_query_mng.go`)、原生橋接 (`submodule_native_mng.go`)、查詢檔案 (`submodule_sql_file_mng.go`) 與 ERD 視窗 (`submodule_erd_mng.go`)。
- **Rust**：`s3b_db.dll` 為每個連線執行一個 actor；`s3b_file.dll` 只負責讀取、寫入與檢查查詢檔案 (`.sql`、`.js`、`.mongodb`、`.redis`、`.txt`，含編碼轉換)，不需要連線。

```mermaid
sequenceDiagram
  participant FE as React (callIPC)
  participant M as DbHandler + modules/db
  participant N as submoduleNativeMng
  participant F as ffi.rs
  participant D as dispatch.rs
  participant A as driver actor
  FE->>M: ExecuteSql(input) (binding)
  M->>N: callNativeRaw(ctx, "execute", params)
  N->>F: s3b_call(request JSON), syscall without cgo
  F->>D: block_on(dispatch::dispatch)
  D->>A: Cmd::Execute (mpsc channel)
  A-->>D: ExecuteResult (oneshot channel)
  D-->>F: {"ok":true,"result":{...}}
  F-->>N: out_ptr / out_len (Rust buffer)
  N->>F: s3b_free(ptr, len) after copying
  N-->>M: result bytes, not decoded
  M-->>FE: Output.Body = the same JSON
```

**載入 DLL** (`internal/modules/db/native_windows.go`)

- 應用程式以 `CGO_ENABLED=0` 建置。Go 用 `golang.org/x/sys/windows` 載入每個 DLL：`LoadLibraryEx(<exe 所在資料夾>\<名稱>, LOAD_LIBRARY_SEARCH_APPLICATION_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32)`。路徑是絕對路徑，因此搜尋路徑上的任何資料夾都無法取代 DLL。
- `s3b_db.dll` 匯出 `s3b_init`、`s3b_call`、`s3b_cancel` 與 `s3b_free`，載入後 `s3b_init` 只執行一次。`s3b_file.dll` 只匯出 `s3b_call` 與 `s3b_free` (它的工作是同步的，無法取消)。每次呼叫都經過 `syscall.SyscallN`。
- DLL 在第一次需要它的呼叫時載入 (通常是 Connect，或第一次使用查詢檔案)，而不是在應用程式啟動時。載入失敗時下一次呼叫會重試，並回報 `DBE009`。在其他作業系統上，`native_other.go` 只傳回錯誤。
- 兩個 DLL 都以 `+crt-static` 連結 (`rust/.cargo/config.toml`)，因此不需要 `VCRUNTIME140.dll`。

**FFI 約定** (`rust/src/ffi.rs`；與 `s3b_file.dll` 共用的部分在 crate `rust/crates/s3b_ffi`)

| 匯出函式 | 簽章 | 作用 |
|---|---|---|
| `s3b_init` | `() -> i32` | 建立唯一的 tokio 執行階段與 TLS provider。 |
| `s3b_call` | `(req_ptr, req_len, *out_ptr, *out_len) -> i32` | 一個 JSON 請求；封鎖直到 JSON 回應就緒，並傳回由 Rust 擁有的緩衝區。 |
| `s3b_cancel` | `(id: u64)` | 要求中斷請求 `id`。 |
| `s3b_free` | `(ptr, len)` | 釋放 `s3b_call` 傳回的緩衝區。 |

- 傳回值只表示呼叫本身失敗：`0` 成功、`1` 參數錯誤、`2` 初始化失敗、`-1` panic。工作本身的錯誤 (SQL 錯誤、連線已關閉等) 會在 JSON 中傳回。
- 每個匯出函式都包在 `catch_unwind` 中，release profile 維持 `panic = "unwind"`，因此 Rust 的 panic 永遠不會傳到 Go。測試以外不使用 `unwrap`/`expect`。
- 記憶體：Rust 複製請求，傳回後不保留任何指向 Go 記憶體的指標。Go 複製回應後一定會呼叫 `s3b_free`：Rust 配置的緩衝區只由 Rust 釋放。

**通訊協定** (`rust/src/protocol/mod.rs`，camelCase JSON)

```jsonc
// 請求：id 在每次呼叫中唯一 (Go 中的原子計數器)，也是 s3b_cancel 的鍵
{"id": 7, "method": "execute", "params": {"connId": 1, "sql": "select 1", "pageSize": 10000, "maxPageBytes": 16777216}}
// 成功
{"ok": true, "result": {...}}
// 失敗
{"ok": false, "error": {"code": "sqlError", "message": "no such table: t"}}
```

`s3b_db.dll` 的方法 (`dispatch.rs` 中的 `route`) 及支援它們的驅動程式。`open`、`close`、`execute` 與 `fetch` 對所有驅動程式都可用。其餘方法要經過關卡 `Cmd::supported_by`：它讀取該連線驅動程式的 `Driver::METHODS`，在命令抵達 actor 之前就傳回 `invalidRequest` ("method not supported by driver")。

| 方法 | 作用 | Go 呼叫端 | 驅動程式 |
|---|---|---|---|
| `open` | 連線 (TLS、逾時) 並啟動 actor；傳回 `connId`。 | `ConnectDb`, `OpenDatabase`, 分頁的第一次執行 | 全部 7 個 (`mysql` 與 `mariadb` 共用一個驅動程式) |
| `close` | 關閉連線及其游標；未知的 id 視為已關閉。 | `CloseDbTab`, `CloseDatabase`, `DisconnectDb` | 全部 |
| `execute` | 拆分並執行 SQL、MongoDB 或 Redis 命令；每個陳述式一個結果，並附第一頁。 | `ExecuteSql` | 全部 |
| `fetch` | 游標的下一頁。 | `FetchRows` | 全部 |
| `schemaTree` | 物件樹 (schema、資料表、檢視等)。 | `GetSchemaTree` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB |
| `listDatabases` | 伺服器上的資料庫。 | `ListDatabases` | PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB, Redis |
| `tableInfo` | 資料表的欄位、索引、限制式、外部索引鍵與 DDL。 | `GetTableInfo` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server |
| `tableRows` | 資料表的第一頁 (Data 分頁)。 | `OpenTableRows` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB |
| `commit` | 套用 Data 分頁的新增、修改與刪除。 | `CommitTableChanges` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB |
| `schemaMetadata` | 編輯器提示與 ERD 用的 schema、資料表、欄位與外部索引鍵 (Redis：命令清單)。 | `GetSchemaMetadata` | 全部 |
| `createForeignKey` | 產生並執行 `ALTER TABLE ... ADD FOREIGN KEY` (`dryRun` 只產生陳述式)。 | `CreateForeignKey` | PostgreSQL, MySQL/MariaDB, SQL Server |

- 錯誤碼是穩定的，由 `errorCodeMessage` (`submodule_native_mng.go`) 對應：`invalidRequest` `DBE001`、`openFailed` `DBE002`、`notADatabase` `DBE003`、`connNotFound` `DBE004`、`cursorNotFound` `DBE005`、`sqlError` `DBE006` (連同陳述式一起顯示，而不是 toast)、`tableNotFound` `DBE007`、`readOnly` `DBE023`，其他錯誤碼為 `DBE008`。`cancelled` 以靜默方式傳回 `Result=false`。載入失敗是 `DBE009`，Go 逾時是 `DBE015`。新錯誤碼需要在 7 個 `ipcMessage.json` 中加入鍵。
- `s3b_file.dll` 有自己的方法 (`readFile`、`writeFile`、`statFiles`) 與錯誤碼 (`fileNotFound`、`accessDenied`、`notAFile`、`fileTooLarge`、`ioError`)，在 `submodule_sql_file_mng.go` 中對應。

**Rust 內部**：`ffi.rs` -> `dispatch.rs` -> `drivers/<db>/` (一個請求的路徑繪製在 `rust/README.md` 中)

- `ffi::call` 在唯一的多執行緒 tokio 執行環境 (`context.rs`) 上用 `block_on` 執行每個請求，直接在呼叫它的 Go 執行緒上執行，因為 `s3b_call` 對 Go 是同步的。兩層 `catch_unwind` 把 panic 轉成錯誤 `internal`。
- `dispatch` 剖析請求並依 `method` 分派：`open` 與 `close` 直接處理，其他命令都經過 `ask`。剖析錯誤從不重複錯誤的值，因此密碼不會洩漏到訊息中。
- 每個連線是一個 **actor**：一個獨占該連線的 tokio 任務。迴圈是共用的 `drivers::actor::run<D: Driver>` (取消、游標、執行狀態、回覆)，每個資料庫只需在 `drivers/<db>/actor.rs` 中實作 `Driver` trait (`execute`、`table_rows`、`schema_tree`、`table_info`、`list_databases`、`commit`、`schema_metadata`、`create_foreign_key`、`close`；驅動程式沒有覆寫的方法會傳回 "unsupported")。命令 (`Cmd::Execute`、`Fetch`、`TableRows`、`SchemaTree`、`TableInfo`、`ListDatabases`、`Commit`、`SchemaMetadata`、`CreateForeignKey`、`Close`) 透過 `mpsc` 通道抵達，並透過 `oneshot` 通道回覆，因此連線周圍不需要鎖 (類似 Go 中的 goroutine 加 channel)。
- `context.rs` 保存全域狀態：runtime、從 `connId` 到其 actor 的通道與驅動程式的對應，以及從請求 `id` 到其連線與 `CancelSignal` 的對應。
- 每種資料庫使用最底層的驅動程式，預先配置容量，把資料列直接寫成 JSON 文字：

| 資料庫 | Rust 驅動程式 |
|---|---|
| SQLite | `libsqlite3-sys` (C API，bundled)；`sqlx` 只用於開啟連線 |
| PostgreSQL | `tokio-postgres` |
| MySQL / MariaDB | `mysql_async` |
| SQL Server | `tiberius` |
| MongoDB | `mongodb`（原始 BSON，寫成 canonical Extended JSON v2，讓 Int32/Int64/Double/Date 保留型別） |
| Redis | `redis` |

**Go 不解碼結果**

`callNativeRaw` 檢查回應是否以 `{"ok":true,"result":` 開頭，接著不經剖析直接擷取結果部分的位元組。`StatementResult`、`ExecuteSqlOutput` 與 `FetchRowsOutput` (`models/db`) 保存這些位元組，它們的 `MarshalJSON` (`query_output_json.go`，建置標籤 `!wailsgen`) 會原樣寫入 Wails 回應，因此 10,000 列的一頁資料永遠不會被解碼再編碼。繫結產生器會把具有 `MarshalJSON` 的型別輸出為 `any`，所以產生繫結時要加上 `-tags=wailsgen` (第 4 節)。小型結果 (`open`、`schemaTree`、`tableInfo`、`commit`) 則以 `callNative[T]` 正常解碼。

**取消與逾時**

- 一次呼叫的 Go context 會在前端中止 (`AbortController`)、應用程式關閉或逾時時結束：`ExecuteSql`、`OpenTableRows` 與 `FetchRows` 為 5 分鐘 (`queryTimeout`)，連線與讀取中繼資料為 30 秒 (`metaTimeout`)。帶 `All` 的 `FetchRows` 沒有頁數上限，也沒有逾時。
- context 結束後，`callNativeRaw` 中的一個 goroutine 每 100 ms 呼叫一次 `s3b_cancel(id)`，直到 `s3b_call` 傳回，因為第一次取消可能在 Rust 登記該請求之前就送達。
- Rust 設定 `CancelSignal`，中斷正在執行的陳述式並傳回 `cancelled`。前端取消時 Go 靜默傳回 `Result=false`，逾時則傳回 `DBE015`。

**連線、分頁與提交**

- 每個設定檔有一個 **主連線** (`ConnectDb`)，用於物件樹與資料表資訊。對於有多個資料庫的引擎 (SQLite 除外)，在樹上開啟的每個資料庫 (`OpenDatabase`) 有自己的連線，**每個 SQL 分頁也有自己的連線**，在該分頁第一次執行時開啟。`CloseDbTab` 關閉某個分頁的連線，`CloseDatabase` 關閉某個資料庫的連線，`DisconnectDb` 關閉該設定檔的所有連線，`Close` (關閉應用程式時) 關閉全部。開啟或關閉資料庫會發出事件 `db:connection-changed` (第 2.5 節)。
- 結果分頁傳回：第一頁與之後的每一頁最多 10,000 列或 16 MiB (`pageSize`、`maxPageBytes`)。其餘部分留在 Rust 端的游標中 (`cursorId`)；絕不會把整個結果讀入記憶體。
- `commit` (`CommitTableChanges`) 接收 Data 分頁中修改的儲存格、新增列與刪除列；Rust 產生陳述式 (`drivers/commit.rs`、`drivers/mongodb/commit.rs`) 並在一個交易中執行。MongoDB 只在複本集或 mongos 上使用交易；單機 (standalone) 伺服器逐筆套用變更，遇到第一個錯誤即停止，且無法回復 (`CommitResult.transaction = false`)。唯讀的 SQLite 連線傳回 `readOnly`。

**ERD 視窗** (`/?window=erd`)

ERD 是一個獨立的無邊框 Wails 視窗 (名稱 `erd`，最多一個)，以查詢參數 `?window=erd` 載入同一個前端 bundle：此時 `main.tsx` 會繪製 `pages/erd/ErdApp`，且不還原 S3/SQL 分頁，因此不會覆寫 `tabs.json`。`erdStore` 保存圖表分頁 (每個設定檔 + 資料庫 + schema 一個，含資料表、外部索引鍵與位置)。資料來自 `schemaMetadata` (`GetSchemaMetadata`)，外部索引鍵用 `CreateForeignKey` 建立 (SQLite 不提供，因為它無法對既有資料表新增外部索引鍵)，版面配置由 `elkjs` 在 Web Worker 中計算 (`utils/erdLayout.ts`)，不會阻塞 UI 執行緒。

```mermaid
sequenceDiagram
  participant MW as Main window (DbProfiles)
  participant G as modules/db (submoduleErdMng)
  participant EW as ERD window (useErdEvents)
  MW->>G: OpenErd({request, dark})
  G->>G: append request to pending, open or focus the window
  G-->>EW: db:erd-requested (no payload)
  EW->>G: TakeErdRequests() (returns and clears pending)
  EW->>EW: erdStore.openErd(request) for each request
  EW-->>MW: db:open-table {profileId, database, schema, table}
  EW-->>MW: db:schema-changed {profileId, database} (after a foreign key)
```

- **等待佇列**：送出請求時新視窗還沒有開始監聽，所以 `OpenErd` 把請求加入 `pending`，ERD 頁面在註冊監聽器之後立即呼叫 `TakeErdRequests` (每次收到 `db:erd-requested` 時也會再呼叫)。每次取得都會清空佇列，因此一個請求只處理一次。**Server mode** 的做法相同：它不開啟真實視窗，所以 e2e 與截圖指令碼在同一個瀏覽器 context 中把 `/?window=erd` 當作第二個頁面開啟，該頁面透過 `TakeErdRequests` 取得等待中的請求。
- **視窗之間的事件**：`db:erd-requested` (Go 到 ERD，無 payload)；`db:open-table` (ERD 到主視窗：主視窗切換到 SQL 模式並開啟該資料表)；`db:schema-changed` (ERD 到主視窗：主視窗捨棄該設定檔與資料庫的編輯器提示，使其重新載入)；`db:connection-changed` (Go 到所有視窗：ERD 把已關閉連線的分頁標為中斷但仍可檢視，主視窗在樹上顯示由 ERD 開啟的資料庫)。`db:open-table` 與 `db:schema-changed` 由前端發出；Go 只註冊它們的 payload 型別，讓繫結中包含這些型別。ERD 視窗還透過 `setting:sync-requested` 與 `setting:applied` 從主視窗取得佈景主題、介面大小與語言。
- 主視窗關閉時 ERD 視窗隨之關閉 (`DbHandler.CloseErd`)。

**目前狀態**

- Rust 已有 SQLite、PostgreSQL、MySQL、MariaDB、SQL Server、MongoDB 與 Redis 的驅動程式，並已用真實伺服器測試。
- Go 可以開啟所有 provider：`sqlite`（檔案）以及網路資料庫 `postgres`、`mysql`、`mariadb`、`sqlserver`、`mongodb`、`redis`（`submodule_conn_mng.go` 中的 `profileParams`）。
- MongoDB 的結果是一個 canonical Extended JSON 的 `document` 欄。前端以 Grid、Tree 或 JSON 顯示它（`components/display/mongoView`）。

**新增一項功能**

1. Rust：在 `protocol` 中加入參數與結果型別，然後完成 `rust/README.md` ("Thêm một lệnh mới") 列出的五處：`drivers/mod.rs` 中的 `Cmd` 變體 (含 `supported_by`)、`drivers/actor.rs` 中 `Methods` 的欄位與 `Driver` 的方法、每個支援該命令的驅動程式中的 `METHODS` 與覆寫、`dispatch::route` 中的分支、`rust/tests/unit/drivers/mod.rs` 中的關卡案例；執行 `cargo test`。
2. Go：參數結構，以及用 `callNative[T]` (小型結果) 或 `callNativeRaw` (資料列) 呼叫；新錯誤碼對應為 `DBE...` 並加入 7 種語言的鍵；接著是模組方法、handler，並重新產生繫結。
3. 不要為了省事在 Go 中做這些工作：Go 始終只是橋樑。

## 3. 前端

### 3.1 呼叫後端：`callIPC`

所有後端呼叫都經由 `callIPC` (`frontend/src/common/utils/ipcUtils.ts`)，不要直接呼叫繫結：

```ts
const body = await callIPC(GetListObject, [input], { scope: `${SCOPE}/load`, signal });
```

- 使用 `ipcMessage:<module>.<CODE>` 將 `Output` 的訊息顯示為 toast (`showMessage`，預設開啟)。
- 成功時傳回 `body`，失敗、取消或結果已過期時傳回 `null`。
- `scope`：相同 scope 的較新呼叫會使較舊的結果被捨棄。`signal` (`AbortController`) 取消呼叫，同時也會取消 Go context。
- 繫結從 `@wails/...` 匯入 (`frontend/bindings`，自動產生)。

### 3.2 Store

Store 以 `createAppStore(creator, name)` 建立 (zustand + immer，開發環境帶 devtools；開發環境下也掛在 `window.__stores` 上)。

- 每個 store 都有 `State`、`Action` 與常數 `SCOPE`；每次 `set` 都要命名：``set(update, undefined, `${SCOPE}/actionName`)``。
- `reset()` 呼叫 `invalidateLoads(SCOPE)`，捨棄該 store 進行中的結果。
- 使用窄範圍的 selector 或 `useShallow`；不要選取整個物件。

### 3.3 強制回應視窗

強制回應視窗 (modal) 是由 `createMantineModal` (`common/utils/modalUtils.ts`) 包裝的 NiceModal 元件，z-index 由 `modalStackStore` 管理。較重的 modal 在 `components/modals/lazyModals.ts` 中依需求載入 (`showConnectModal`、`showHistoryModal`、`showSettingModal`)，因此不在主 bundle 中。請使用 `components/buttons|inputs|modals` 中的封裝，而不是原始的 Mantine 元件。Modal 頁尾：取消在左，動作在右 (`<Group justify="space-between" wrap="nowrap">`)；主要內容區域放在 `<Paper withBorder>` 中。

### 3.4 i18n

`locales/i18n.ts` 支援 **7 種語言**：`en`、`vi`、`ja`、`zh-CN`、`zh-TW`、`ru`、`de` (`LANGUAGES` 與各語言的自稱名稱 `LANGUAGE_LABELS` 位於 `common/cnst/settingConst.ts`)。只有 `en` 是靜態匯入的；其他語言在 `changeLanguage` 之前透過 `loadLanguage` 以動態 `import()` (`RESOURCE_LOADERS`) 載入。每種語言都有一個 `resource.ts`，為每個元件/頁面註冊一個命名空間 (`locales/<lang>/components|pages|messages`)。不得寫死介面字串：在**全部七種**語言中新增鍵 (鍵與 `{{x}}` 預留位置與 `en` 相同)，並在全部七個 `resource.ts` 中註冊新命名空間。CJK 語言在 `getFontFamily` 中有各自的字型後備。

### 3.5 事件

後端事件透過 `useEffect` 中 `@wailsio/runtime` 的 `Events.On(name, handler)` 取用，並在清除函式中呼叫傳回的取消訂閱函式 (參見 `UploaderWindow`、`DownloaderWindow`、`useFilesDroppedUpload`、`useAppUpdate`)。

### 3.6 清單與效能

大型清單 (物件、儲存貯體、上傳器、歷程記錄、檔案清單) 使用 `@tanstack/react-virtual` 虛擬化。物件清單以游標分頁 (`useObjectPaging`，第一頁 `FIRST_PAGE_SIZE = 200`，後續頁 `NEXT_PAGE_SIZE = 1000`)。清單項目使用 `memo`；元件中的每個函式都以 `useCallback` 包裝；處理函式命名為 `on<Event><Target>` (`onClickConnect`)。

### 3.7 版面配置與索引標籤

`App.tsx` -> `MainLayout` (模式切換、上傳器/下載器視窗) -> `S3Workspace` 或 `SqlWorkspace` (在 `MainLayout` 中 lazy，首次進入該模式時載入；各自帶有導覽列與索引標籤頁) -> `S3TabPage` (由 `S3Workspace` 靜態 import，`pages/s3/S3TabPage.tsx`)。`S3TabPage` 包含索引標籤列 (`components/tabs` 中的 `TabStrip` 與 `SortableTab`，以 dnd-kit 拖放，Ctrl+Shift+左/右 進行鍵盤排序) 並繪製 `TabDetail`，後者顯示 `pages/s3/bucket` (`BucketListView`、`BucketItem`) 或 `pages/s3/object` (`ObjectListView`、`ObjectItem`)。共用部分位於 `pages/s3/components` (`BucketDetailDrawer`、`ObjectDetailDrawer`、`TabActionBar`、`TabBreadcrumb`)。每種模式有自己的資料夾 `pages/<mode>` (`s3`、`sql`)，含 `stores`、`hooks`、`utils`、`modals`、`navbar`、`components`、`transfer` 等子資料夾。S3 狀態位於 `pages/s3/stores` (`profileStore`、`tabListStore`、`uploaderStore`、`downloaderStore`、`masterDataStore`)；全應用共用狀態位於 `common/stores` (`settingStore`、`updateStore`)。

**記住索引標籤**：`useTabPersistence` (在 `App.tsx` 中呼叫) 在索引標籤順序、使用中的索引標籤與各索引標籤的設定檔停止變化 500 ms 後以及 `pagehide` 時，透過 `SaveTabState` 將其儲存到 `tabs.json`。啟動時 `restoreTabsFromDisk` (`pages/s3/utils/tabPersistence.ts`) 以 `GetTabState` 載入。若載入失敗，本次工作階段會停用儲存，因此 `tabs.json` 絕不會被覆寫。設定檔已被刪除的索引標籤保留位置但失去設定檔 (`normalizeTabProfiles`)。

### 3.8 SQL 模式

`SqlWorkspace` (`pages/sql`) 由含物件樹 (`dbTreeStore`) 的設定檔導覽列，以及含 SQL 分頁 (`sqlTabStore`) 的 `SqlTabPage` 組成：CodeMirror 編輯器、Run (Ctrl+E) 與 Cancel、Find/Replace，以及結果面板 (每個 SELECT 一個分頁，另有 Messages 分頁，資料列顯示在虛擬化的 `DataGrid` 中)。`useSqlRunner` 呼叫 `ExecuteSql`，捲動時以 `FetchRows` 載入後續頁面，並在關閉分頁或變更分頁的設定檔時呼叫 `CloseDbTab`。開啟資料表會顯示其結構與資料 (`useTableRows`、`OpenTableRows`)。設定檔位於 `dbProfileStore` (`sqlite`, `postgres`, `mysql`, `mariadb`, `sqlserver`, `mongodb`, `redis`)。 MongoDB 的結果與資料表資料使用 `MongoDocumentView`：Grid（預設）、Tree 與 JSON；Grid 與 Tree 在 Data 分頁中可編輯，JSON 與 SQL 結果僅供檢視。

### 3.9 設定、佈景主題與更新

`main.tsx` 在繪製之前等待 `loadStartupData()` (平行載入設定與 `restoreTabsFromDisk()`)，因此佈景主題、字型、語言與已儲存的索引標籤會最先就緒 (失敗時使用預設值)。`settingStore` 保存 `saved` (檔案)、`applied` (目前工作階段，由 Apply 修改) 與 `draft` (表單，即時預覽)；關閉 modal 會還原為 `applied`。`applySettings` 設定 Mantine 的色彩配置 (記憶體中的 `settingColorSchemeManager`，不使用 localStorage)、`--mantine-font-family` 變數與 i18n 語言。

`AppUpdateToast` 只掛載一次 `useAppUpdate`：它以 `GetUpdateState` 載入狀態，將 `update:state-changed` 同步到 `updateStore`，並讓同一個 toast 與狀態保持一致 (自動更新關閉時顯示附「下載」按鈕的新版本、下載進度、可以安裝)。`supported` 為 false 時不顯示任何內容。

顏色：使用 `var(--mantine-color-*)` 與 `light-dark(<light>, <dark>)`，不要寫死 hex/rgb (作為資料儲存的顏色除外，例如設定檔的顏色)。

## 4. 繫結與命令

Wails 繫結由 Go handler 產生；修改 handler 簽章或模型後需要重新產生：

```
go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts
```

標籤 `wailsgen` 為必要項目 (第 2.11 節)。Windows 建置工作會先建置 Rust 程式庫 (`common:build:dll`：在 `rust/` 中執行 `cargo build --release --target x86_64-pc-windows-msvc`)，再把 `s3b_db.dll` 與 `s3b_file.dll` 複製到 exe 旁邊 (`common:copy:dll`)。`dev`、`build`、`package` 與 `build:portable` 會自動完成這些步驟，NSIS 安裝程式與 portable 資料夾也都包含該 DLL。建置前請先關閉執行中的應用程式，否則無法替換 DLL。

| 工作 | 命令 (除特別說明外在儲存庫根目錄執行) |
|---|---|
| 開發 | `go tool wails3 task dev` |
| 建置 | `go tool wails3 task build` |
| 封裝 (安裝程式) | `go tool wails3 task package` |
| 可攜版 (Windows) | `go tool wails3 task build:portable WEBVIEW2_DIR=<WebView2 Fixed Version 資料夾>` |
| Go 檢查 | `go build ./...`、`go vet ./...`、`go tool golangci-lint run ./...` |
| sqlc | `go tool sqlc generate` |
| Rust 檢查 (`rust/`) | `cargo fmt --check`、`cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings` |
| Rust 測試 (`rust/`) | `cargo test`；需要資料庫伺服器的測試使用 `test-env/docker-compose.yml`，沒有伺服器時會略過 (`S3B_REQUIRE_DB=1` 會把略過變成失敗) |
| FE 型別檢查 (`frontend/`) | `node_modules/.bin/tsc --noEmit` (Windows 上為 `tsc.exe`) |
| FE lint / format | `npx oxlint <paths>`、`node_modules/.bin/biome check --write <paths>` |
| FE 測試 | `bun run test` (vitest)；測試位於 `frontend/src/test/`，目錄結構與 `src/` 一致 |
| E2E 測試 (`frontend/`) | 先 `bun run e2e:build`，再 `bun run e2e`（Playwright，僅限本機）：伺服器模式的實際應用程式連同 DLL 複製到 `frontend/e2e/.run/` 執行；spec 位於 `frontend/e2e/`；S3 spec 需要 `E2E_S3_ENDPOINT`、`E2E_S3_ACCESS_KEY`、`E2E_S3_SECRET_KEY`，未設定則略過；主控台出現任何警告或錯誤即測試失敗 |
| 使用指南 PDF | `bun run --cwd docs build:pdf` (或 `go tool wails3 task docs:pdf`) |

Go 工具 (wails3、sqlc、golangci-lint) 宣告於 `go.mod` 的 `tool (...)` 區塊，因此不需要另外安裝。Rust 需要含 `x86_64-pc-windows-msvc` 目標的 stable 工具鏈與 Visual Studio Build Tools (C++ 工作負載)，`setup/setup-project.sh` 會安裝它們。Go 沒有已提交的單元測試，Rust 的測試已提交 (`rust/tests/`)，前端要求每個修改過的檔案分支與行覆蓋率至少達到 95%。
