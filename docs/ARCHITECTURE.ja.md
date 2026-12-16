# S3Browser アーキテクチャ

[English](ARCHITECTURE.md) | [Tiếng Việt](ARCHITECTURE.vi.md) | [日本語](ARCHITECTURE.ja.md) | [简体中文](ARCHITECTURE.zh-CN.md) | [繁體中文](ARCHITECTURE.zh-TW.md) | [Русский](ARCHITECTURE.ru.md) | [Deutsch](ARCHITECTURE.de.md)

新しく参加する開発者向けに、コードの全体像を簡潔にまとめたものです。規約は `CLAUDE.md` にあり、本書では各部分がどのように組み合わさっているかを説明します。

## 1. スタック

- **Wails v3** によるデスクトップアプリ。Go のバックエンドと、WebView 上で動く React 19 / TypeScript のフロントエンドで構成されます。 Windows 専用です。
- バックエンド: AWS SDK v2 (S3)、`madmin-go` (MinIO 管理)、SQLite (modernc) + goose マイグレーション + sqlc、`slog`。
- ネイティブ DB ライブラリ: **Rust** の `s3b_db.dll` (tokio + データベースごとに低レベルのドライバー 1 つ)。Go から **cgo を使わずに** 読み込まれ、ユーザーのデータベースに対する SQL モードの処理をすべて担います (2.11 節)。
- フロントエンド: Mantine 9、zustand 5 + immer、NiceModal、i18next (7 言語: en / vi / ja / zh-CN / zh-TW / ru / de)、sonner (トースト)、`@tanstack/react-virtual`、zod、dayjs。パッケージマネージャーは **bun**。

```
s3-browser
├── main.go                 エントリ: logger、Wails app、サービス、メインウィンドウ
├── internal/
│   ├── app.go              DB、モジュール、ハンドラーを構築。Shutdown
│   ├── handlers/           薄い Wails サービス (フロントエンドにバインド)
│   ├── modules/
│   │   ├── global/         共有の接続コンテナとアクセスキャッシュ
│   │   ├── profile/        接続プロファイル (シークレットは暗号化)
│   │   ├── master/         マスターデータ (リージョンなど)
│   │   ├── bucket/         接続、バケット、バケットポリシー、オブジェクト、アップロード、ダウンロード、検索
│   │   ├── db/             SQL モード: DB プロファイル、接続、クエリ -> s3b_db.dll を呼び出す
│   │   ├── setting/        アプリ設定 (settings.json)、記憶したタブ (tabs.json)、自動起動
│   │   └── update/         GitHub Releases からの自動更新
│   └── pkg/                cnst、db (schemas、queries、sqlc)、logger、memprobe、portable、utils
├── models/                 入出力モデル + alias.go
├── rust/                   s3b_db.dll と s3b_file.dll の Cargo ワークスペース: src/{ffi,dispatch,context}.rs、protocol/、drivers/、crates/{s3b_ffi,s3b_file}, tests/
├── frontend/
│   ├── bindings/           自動生成された Wails バインディング (編集禁止)
│   └── src/                common、components、pages (pages/s3, pages/sql)、locales、test
├── build/                  プラットフォーム別パッケージング (Windows NSIS、portable など) と Taskfile (build:dll、copy:dll)
├── test-env/               Docker のテスト用サーバー (MinIO、Keycloak、LDAP、6 種類のデータベース)、ベンチマークスクリプト
└── docs/                   本ドキュメント + PDF 生成ツール
```

## 2. バックエンド

### 2.1 レイヤー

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

- `main.go` は logger と Wails app を作成し、`application.NewService` で 6 つのハンドラー (bucket、db、master、profile、setting、update) を登録して、メインウィンドウ (`EnableFileDrop: true`) を作成します。
- `internal/app.go` の `NewApp` は、データベースを開いてマイグレーションを実行し、`KeyManager` (シークレットの暗号化) を作成し、モジュール、その上にハンドラーを構築します。`Shutdown` は転送のキャンセル、全接続の切断、DB のクローズを行います。
- **ハンドラー** (`internal/handlers/*_handler.go`) は薄く、モジュールを呼ぶだけです。公開メソッドが TypeScript のバインディングになります。
- **モジュール** (`internal/modules/<name>/module.go`) は doc comment 付きの公開 API です。実処理は `submodule_<x>_mng.go` 内の非公開サブモジュール (`submoduleXxxMng`、コンストラクタ `newSubmoduleXxxMng`) に分割されています。

### 2.2 出力とメッセージコード

すべてのハンドラーは `models.Output[T]` (`Result`、`MessageList`、`Body`) を返します。

```go
output := models.NewOutput[T]()
output.AddMessage(msg)             // Result = true のまま
return output.ThrowError(msg)      // Result = false + メッセージ
```

- メッセージは `models.NewMessage` / `models.NewParamsMessage(type, module, CODE, errorDetail, params)` で作成します。種別は `S` 成功、`E` エラー、`W` 警告、`I` 情報 (`internal/pkg/cnst`)。
- コードは各 `module.go` の先頭にある `var` で、形式は `<PREFIX><S|E|W><NNN>` です (`S3E006`、`PFE001`、`MTE001`、`UPE004`)。
- フロントエンドはキー `ipcMessage:<moduleName>.<CODE>` でメッセージを翻訳するため、**新しいコードごとに `frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/messages/ipcMessage.json` にキーが必要**です。
- 新しいモデルは `models/<domain>/` (`*_input.go`、`*_output.go`、camelCase の json タグ) に置き、`models/alias.go` で再エクスポートします。

### 2.3 接続コンテナとアクセスキャッシュ (`modules/global`)

`global.Module` は `connContainer`、すなわち `sync.RWMutex` で保護された `map[id]*S3Conn` を保持します。`S3Conn` は S3 クライアント、presign クライアント、任意の MinIO 管理クライアント、`http.Transport`、認証情報 (`Creds`、`CredInfo`) をまとめます。`profile` が接続を登録し、`bucket` が読み取ります (`GetConnContainer`)。`RemoveConn` / `ReplaceConn` は古い接続を返し、**自分では閉じません**。クローズはネットワーク I/O を伴うため、呼び出し側がロック解放後に閉じます。

各接続は `AccessCache` (`access_cache.go`) も持ちます。バケット名ごとに、読み取り・書き込み・削除のアクセスが拒否されたかどうかと、バッジとして表示するバケットポリシーのモードを記憶します。エントリは `accessTTL` (5 分) で期限切れになります。`Reset` は世代 (generation) を進めるため、リセット前に始まったプローブ (古い認証情報によるもの) は結果を書き込めません。バケット一覧はこれを使い、すべてのバケットを再度プローブせずにアクセス不可 / 読み取り専用のバケットを判定します。

### 2.4 コンテキストとキャンセル

- `ctx` を受け取るハンドラーは Wails の呼び出しコンテキストを受け取ります。これはフロントエンドが呼び出しをキャンセルすると終了しますが、アプリの寿命とは切り離されています。
- `withCallContext(ctx, appCtx, timeout)` (`modules/bucket/call_helper.go`) は 1 回の呼び出し用のコンテキストを作ります。フロントエンドのキャンセル、アプリの終了 (`context.AfterFunc`)、タイムアウトで停止します。返される cancel は必ず `defer` してください。
- `isCallCanceled(ctx)`: キャンセルされた呼び出しは `Result=false` を **何も表示せず** 返します (待っている人がいないため)。タイムアウトは引き続き報告されます。
- 並行処理は `errgroup` と `SetLimit` を使います。`g.Go` 内のコードは panic してはいけません。Wails は追加ゴルーチンの panic を recover しません。

### 2.5 イベント

バックエンドからフロントエンドへのイベントは `modules/<x>/events.go` の定数で、名前は `domain:kebab-name` 形式です。例: `uploader:upload-progress-batch`、`downloader:download-progress-batch`、`uploader:files-dropped`、`bucket:credential-expiring`、`update:state-changed`。`init()` 内で `application.RegisterEvent[PayloadType](name)` により登録します。バインディングジェネレーターがペイロード型を出力できるよう、`init` から直接呼び出す必要があります。進捗イベントはバッチ化されます。共有の 200 ms ティッカー (`utils.BatchReporter`) が、実行中の全ジョブの進捗を含む 1 つのイベント (`{items: [...]}`) を送ります。ドロップされたファイルは `main.go` (`WindowFilesDropped` -> `BucketHandler.FilesDropped`) から届き、`uploader:files-dropped` / `uploader:picker-files-dropped` として再送出されます。

### 2.6 データベース

SQLite ファイル `data.db` はアプリのデータディレクトリにあります (`internal/pkg/portable` 参照。WAL、外部キー有効、起動時にバックアップ)。

- マイグレーション: goose、`internal/pkg/db/schemas/NNNNNN_name.sql`、`db.RunMigrations` が実行します。
- クエリ: `internal/pkg/db/queries/<domain>/<snake_name>.sql` に `-- name: PascalName :one|many|exec` を付けます。SQL はカンマ先頭スタイルです。
- コード: `go tool sqlc generate` が `internal/pkg/db/sqlc` を出力します (自動生成。編集禁止)。

### 2.7 アプリ設定と記憶したタブ (`modules/setting`)

テーマ、フォント、言語、スタートアップ時の起動、更新オプション (`autoUpdate`、`betaUpdate`) は、`data.db` と同じデータディレクトリの `settings.json` に保存されます (SQLite ではありません)。

- `GetSettings`、`SaveSettings`、`ResetSettings` (`SettingHandler`)。値は固定リストで検証されます (`submodule_setting_mng.go` の `languages` に 7 つの言語コードがあります)。ファイルが無い、または壊れている場合は既定値 (`light`、`sf-pro`、`en`、自動更新オン) に戻り、不明な値はそのフィールドだけをリセットします。
- 書き込みはミューテックス下でアトミック (一時ファイル + rename) です。`ResetSettings` は既定値を返すだけで、Save するまで何も書き込みません。
- `SaveSettings` が成功すると、ハンドラーが `betaUpdate` と `autoUpdate` を `update.Module` に渡します (`SetBeta`、`SetAutoUpdate`)。
- スタートアップ時の起動は `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` に書き込みます (`autostart_windows.go`)。ポータブル版や他の OS では未対応です (`autostartSupported=false`)。Save は先にファイル、次にレジストリへ書き込みます。レジストリが失敗した場合、ファイルは古い値のままで、警告 `STE003` を返します。
- `main.go` はテーマを一度だけ読み、ページ読み込み前にウィンドウの背景色を設定します。
- 記憶したタブ: `GetTabState` / `SaveTabState` (`SettingHandler`) が `tabs.json` (`submodule_tab_mng.go`) を読み書きします。タブの順序、アクティブなタブ、各タブのプロファイルを保存します。ファイルが無い、不正な形式、または無効な場合は空の状態になります。

### 2.8 認証と接続 (`modules/profile`、`modules/bucket`)

プロファイルは `provider` (`aws` または `minio`) と `authType` (`internal/pkg/cnst/auth.go`) を持ちます。`cnst.IsAuthTypeValid` が組み合わせを検証します。一覧はマイグレーション `000002_auth_methods.sql` の CHECK、およびフロントエンドの `authMethods.ts` と一致させる必要があります。

| プロバイダー | 認証タイプ |
|---|---|
| `aws` | `static`、`sharedProfile`、`assumeRole`、`sso`、`defaultChain`、`anonymous` |
| `minio` | `static`、`minioAssumeRole`、`minioLdap`、`minioOidc`、`minioCert`、`anonymous` |

- プロファイルは SQLite に保存されます。秘密でないオプションは JSON 列 (`auth_config`)、シークレットは `KeyManager` で暗号化されます (`auth_secret`)。
- `buildCredentials` (`submodule_cfg_credentials.go`) は認証タイプの認証情報を解決し、**一度取得します**。そのため、誤ったプロファイル、期限切れの SSO セッション、拒否されたロールは、最初のリクエストではなく接続時に専用メッセージ (`S3E030` - `S3E038`、`PFE009`) で失敗します。
  - AWS CLI ベースのタイプ (`sharedProfile`、`sso`、`assumeRole`、`defaultChain`) は SDK の設定ファイルを使います。MFA シリアルを持つ `assumeRole` はワンタイムコードを一度だけ使うため、新しいコードなしでは更新できません。
  - `minioAssumeRole` (アクセスキー + シークレット) と `minioLdap` (LDAP ユーザー + パスワード) は MinIO の STS エンドポイント (S3 エンドポイント) に問い合わせます。シークレットがプロバイダー内でメモリに保持される (ログには出ない) ため、認証情報は期限前に **自動で更新** されます。
  - `minioCert` は TLS クライアント証明書で MinIO STS に問い合わせます (mTLS、`AssumeRoleWithCertificate`、https が必要)。PEM 鍵は PKCS#8 で暗号化されていてもかまいません (`submodule_cert_loader.go`)。
  - `minioOidc` は OpenID Connect サインインのトークンを MinIO の認証情報に交換します (`AssumeRoleWithWebIdentity`)。
  - `anonymous` は署名なしでリクエストします。匿名クライアントはバケット一覧を取得できないため、ユーザーがバケットを入力する必要があります。
- **OIDC** (`submodule_oidc_login.go`): **PKCE** 付きの認可コードフローで、パブリッククライアントのみです。システムブラウザーが IdP のページを開き、`127.0.0.1` 上のローカルサーバーがリダイレクトを受け取って直後に停止します。サインインは 5 分でタイムアウトします (`oidcLoginTimeout`)。セッション (トークン) は **バックエンドのメモリ上にのみ** 存在し、最大 10 分間再利用され (`oidcSessionTTL`、トークンの有効期限でも制限)、接続ごとに 1 回だけ使われます。フロントエンドは `sessionId` を保持するだけで、トークンを見ることはありません。セッションが使用済みの場合は再サインインが必要です (`S3E030`)。OIDC プロファイルは自動接続されません (`cnst.IsAutoConnectAllowed`)。MFA シリアルを持つ `assumeRole` プロファイルも同様です。
- **URL の安全性**: IdP 由来の URL (issuer、discovery ドキュメントのエンドポイント) は必ず `utils.IsSecureUrl` (`internal/pkg/utils/url.go`) を通します。`https`、または `http` はループバックホストのみ許可されます。プロファイルフォームも同様に検証されます (`profile/submodule_auth_mng.go`)。
- **カスタム CA**: どの MinIO 認証タイプでも CA ファイル (`AuthConfig.CaFile`) を追加できます。`newTransport` がそれをシステムプールに追加し (読み込めない場合は `S3E049`)、MinIO のトランスポート (S3 と STS) にのみ適用されます。IdP へは OS の信頼ストアで接続します。minio-go が mTLS のために `TLSClientConfig` に書き込むため、`newTransport` は常に `TLSClientConfig` を設定します。`ChooseAuthFile` は証明書・鍵・CA ファイル用のネイティブダイアログを開きます。ダイアログのキャンセルはエラーではありません (`utils.IsDialogCancelled`)。
- **再認証**: `ReauthConnection` は、稼働中の接続を切らずに認証情報を更新します (`SwapCreds` の背後のプロバイダーを差し替え、`madmin` も同じプロバイダー経由で読み取ります)。そのため実行中の転送は継続します。プロファイルに保存されないシークレット (`mfaCode`、`secretKey`、`ldapPassword`) は、その呼び出しのためだけにフロントエンドから渡されます。
- **期限切れ警告**: ユーザー操作なしでは認証情報を更新できない場合 (`CredInfo.Refreshable=false`)、バックエンドは期限前に `bucket:credential-expiring` (`CredentialExpiringOutput`) を送出し、フロントエンド (`useCredentialExpiring`) がトーストを表示します。

### 2.9 バケット管理とバケットポリシー (`modules/bucket`)

- `CreateBucket`、`GetBucketDetail`、`GetBucketDeleteInfo`、`DeleteBucket`、`GetBucketPolicy`、`PutBucketPolicy`、`CheckBucketAccess` は `module.go` にあり、実処理は `submodule_bucket_mng.go`、`submodule_bucket_detail.go`、`submodule_bucket_delete.go`、`submodule_bucket_edit_mng.go`、`submodule_bucket_policy.go` にあります。
- バケットの**アクセスモード**: `private` (ポリシーなし)、`public` 読み取り専用 (`*` に対する `GetObject`、`ListBucket`、`GetBucketLocation`)、`custom` (JSON)。ACL はありません。MinIO は正規化されたポリシーを返すため、ポリシーは意味で比較します (`samePolicy`)。実際の AWS ではポリシーのリクエストはバケットのリージョンへ送られ (`policyOptFns`)、Block Public Access は読み取って警告として表示するだけです (それがブロックするパブリックポリシーを保存すると `S3E058`)。
- バケット作成時に、同じ呼び出しでアクセスモードを設定できます。バケットは作成されたがポリシーの設定に失敗した場合、バケットは残り、`Result` は true のまま警告を返します (`S3W011`。Block Public Access の場合は `S3W012`)。
- **バッジ**: バケット一覧は各バケットのポリシーモードを表示します (`PolicyBadge`)。`GetListBucket` は `AccessCache` から `PolicyMode` を埋め、不足分を並列に読み取り、確定した回答のみをキャッシュします (`isSurePolicyError`)。そのためタイムアウトは再試行されます。匿名接続はスキップされます。
- **削除**: ユーザーがバケット名を入力します。空でないバケットはまず空にされ (共有の `batchDeleter` ですべてのバージョンと削除マーカー)、その後 `DeleteBucket` が実行されます (タイムアウト 30 分)。Object Lock のある空でないバケットは、オブジェクトを 1 つも削除する前に拒否されます (`S3E063`)。進捗イベントもキャンセルボタンもなく、アプリを閉じると何も表示せず停止します。削除メニュー項目は、アカウントが `s3:DeleteBucket` を拒否されると確実に分かる場合にのみ非表示になります (`AccessDelete`)。
- 匿名接続ではバケットの作成・変更・削除はできませんが (`S3E054`)、詳細ドロワーは開けます。

### 2.10 自動更新 (`modules/update`)

`update.Module` は `TranMinhTruyen/s3-browser` の **GitHub Releases** で新しいバージョンを確認し、NSIS インストーラーをダウンロードして実行します。`UpdateHandler` は `GetUpdateState`、`CheckUpdate`、`DownloadUpdate`、`InstallUpdate` を公開します。

- **対応ビルド**: NSIS インストーラーでインストールした Windows ビルドのみです (インストーラーが exe の隣に `uninstall.exe` を書き込みます。`installSupported`)。ポータブル版、展開しただけのビルド、他の OS は非対応で、フロントエンドは機能を非表示にします (`supported=false`)。dev モードではテストのため常にオンです。バージョンは `build/config.yml` から取得します (`main.go` に埋め込み)。
- **チャンネル**: 安定版用の GitHub プロバイダーと、プレリリースも含むプロバイダーの 2 つがあり、`betaUpdate` オプションでチャンネルを選びます (`SetBeta`)。ベータがオンの場合、より新しいプレリリースのみが対象です。
- **確認**: `CheckUpdate` はユーザーが要求したときに実行されます。`autoUpdate` がオンの場合、ループが起動 10 秒後に確認し、以降 6 時間ごと (`checkInterval`) に確認します。新しいリリースは自動でダウンロードが始まります。ループの失敗はログに記録されるだけです。
- **チェックサム**: リリースアセット `checksums.txt` が、インストーラー `S3Browser-<version>-windows-<arch>-installer.exe` の SHA-256 を提供している必要があります。ファイルは一時ディレクトリへのダウンロード中にハッシュ計算され、一致しなければ削除されます (`UPE004`)。一時ディレクトリは他のプログラムも書き込めるため、`InstallUpdate` は実行前に再度検証します。ダウンロードは GitHub のホストにのみ接続します。
- **インストール**: インストーラーは `ShellExecute` 経由でサイレント実行され (UAC プロンプト、`/S /relaunch /D=<インストール先>`)、その後アプリが終了してインストーラーが新バージョンを起動します。インストーラーを実行できない場合、アプリは動作を続けます (`UPE005`)。ダウンロードしたインストーラーは次回起動後に削除されます。
- **状態**: `UpdateStateOutput` (`supported`、`state`、`currentVersion`、`version`、`releaseUrl`、`written`、`total`、`errorCode`、`state` が `error` のときの `UPE...` コード)。`state` は `idle`、`checking`、`upToDate`、`available`、`downloading`、`ready`、`error` のいずれかです。変更のたびに、またダウンロード中は 200 ms ごとに、イベント `update:state-changed` で送信されます。
- **メッセージ**: `UPS001` (最新バージョン)、`UPE001` (確認できない)、`UPE002` (GitHub のレート制限)、`UPE003` (ダウンロードできない)、`UPE004` (チェックサム)、`UPE005` (インストーラーを実行できない)、`UPE006` (このマシン用のインストーラーがない)。

### 2.11 SQL モード: Go から Rust を呼び出す仕組み (`modules/db` -> `s3b_db.dll`)

**ユーザーが接続するデータベースに対する処理はすべて Rust が行います**: 接続を開く、SQL を実行する、文を分割する、オブジェクトツリー、ページング、値の変換、テーブル変更の書き込み、キャンセル。Go は橋渡し役にすぎません。入力を検証し、リクエストを送り、エラーをメッセージに変換して、結果をそのまま渡します。アプリ自身の SQLite (プロファイル、設定) は Go のままです。

```mermaid
flowchart LR
  ST["Stores (pages/sql, pages/erd)<br/>dbProfileStore, dbTreeStore,<br/>sqlTabStore, sqlHintStore, erdStore"] -->|callIPC| H[DbHandler]
  H --> M["modules/db<br/>profiles, connections, input checks"]
  M -->|"JSON, no cgo"| DB[["s3b_db.dll<br/>7 drivers"]]
  M -->|"JSON, no cgo"| FL[["s3b_file.dll<br/>query files"]]
  DB --> U[(user databases)]
```

- **ストア**: `dbProfileStore` (保存済みプロファイルと接続中のプロファイル)、`dbTreeStore` (オブジェクトツリーとツリー上で開いたデータベース)、`sqlTabStore` (SQL タブ、テーブルタブ、クエリファイル)、`sqlHintStore` (エディターの入力補完用スキーマメタデータ。プロファイルとデータベースごとに一度だけ読み込み)、ERD ウィンドウでは `erdStore`。いずれも `callIPC` 経由で `DbHandler` のバインディングを呼ぶため、フロントエンドは Rust の存在を知りません。
- **`modules/db`** (`Module`): プロファイル (`submodule_profile_mng.go`: 検証、秘密でないオプションは JSON、パスワードは S3 プロファイルと同じく `KeyManager` で暗号化)、接続 (`submodule_conn_mng.go`)、クエリ (`submodule_query_mng.go`)、ネイティブとの橋渡し (`submodule_native_mng.go`)、クエリファイル (`submodule_sql_file_mng.go`)、ERD ウィンドウ (`submodule_erd_mng.go`)。
- **Rust**: `s3b_db.dll` は接続ごとに 1 つのアクターを動かします。`s3b_file.dll` はクエリファイル (`.sql`、`.js`、`.mongodb`、`.redis`、`.txt`) の読み取り、書き込み、確認だけを行い (文字コード変換を含む)、接続は不要です。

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

**DLL の読み込み** (`internal/modules/db/native_windows.go`)

- アプリは `CGO_ENABLED=0` でビルドされます。Go は各 DLL を `golang.org/x/sys/windows` で読み込みます: `LoadLibraryEx(<exe フォルダー>\<名前>, LOAD_LIBRARY_SEARCH_APPLICATION_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32)`。パスは絶対パスなので、検索パス上のフォルダーが DLL を差し替えることはできません。
- `s3b_db.dll` は `s3b_init`、`s3b_call`、`s3b_cancel`、`s3b_free` をエクスポートし、読み込み後に `s3b_init` を一度実行します。`s3b_file.dll` がエクスポートするのは `s3b_call` と `s3b_free` だけです (処理は同期でキャンセルできません)。すべての呼び出しは `syscall.SyscallN` を通ります。
- DLL は、それを必要とする最初の呼び出し (通常は Connect、またはクエリファイルの最初の操作) で読み込まれ、アプリ起動時には読み込まれません。読み込みに失敗すると次の呼び出しで再試行し、`DBE009` を報告します。他の OS では `native_other.go` がエラーを返すだけです。
- 両方の DLL は `+crt-static` でリンクされる (`rust/.cargo/config.toml`) ため、`VCRUNTIME140.dll` は不要です。

**FFI の取り決め** (`rust/src/ffi.rs`。`s3b_file.dll` と共通の部分はクレート `rust/crates/s3b_ffi`)

| エクスポート | シグネチャ | 役割 |
|---|---|---|
| `s3b_init` | `() -> i32` | 唯一の tokio ランタイムと TLS プロバイダーを作成します。 |
| `s3b_call` | `(req_ptr, req_len, *out_ptr, *out_len) -> i32` | JSON リクエストを 1 つ受け取り、JSON レスポンスができるまでブロックして、Rust が所有するバッファーを返します。 |
| `s3b_cancel` | `(id: u64)` | リクエスト `id` の中断を要求します。 |
| `s3b_free` | `(ptr, len)` | `s3b_call` が返したバッファーを解放します。 |

- 戻り値は呼び出し自体の失敗だけを表します: `0` 成功、`1` 引数が不正、`2` 初期化失敗、`-1` panic。処理そのもののエラー (SQL の誤り、閉じた接続など) は JSON の中で返ります。
- すべてのエクスポートは `catch_unwind` で包まれ、release プロファイルは `panic = "unwind"` のままなので、Rust の panic が Go 側に漏れることはありません。テスト以外では `unwrap`/`expect` を使いません。
- メモリ: Rust はリクエストをコピーし、戻ったあとに Go のメモリへのポインターを保持しません。Go はレスポンスをコピーしてから必ず `s3b_free` を呼びます。Rust が確保したバッファーは Rust だけが解放します。

**プロトコル** (`rust/src/protocol/mod.rs`、camelCase の JSON)

```jsonc
// リクエスト: id は呼び出しごとに一意 (Go のアトミックカウンター) で、s3b_cancel のキーにもなる
{"id": 7, "method": "execute", "params": {"connId": 1, "sql": "select 1", "pageSize": 10000, "maxPageBytes": 16777216}}
// 成功
{"ok": true, "result": {...}}
// 失敗
{"ok": false, "error": {"code": "sqlError", "message": "no such table: t"}}
```

`s3b_db.dll` のメソッド (`dispatch.rs` の `route`) と、それをサポートするドライバー。`open`、`close`、`execute`、`fetch` はすべてのドライバーで動きます。それ以外のメソッドはゲート `Cmd::supported_by` を通ります。ゲートは接続のドライバーの `Driver::METHODS` を読み、アクターに届く前に `invalidRequest` ("method not supported by driver") を返します。

| メソッド | 役割 | 呼び出す Go 側 | ドライバー |
|---|---|---|---|
| `open` | 接続 (TLS、タイムアウト) してアクターを起動し、`connId` を返す。 | `ConnectDb`, `OpenDatabase`, タブの最初の実行 | 7 つすべて (`mysql` と `mariadb` は 1 つのドライバーを共有) |
| `close` | 接続とそのカーソルを閉じる。不明な id は閉じ済みとして扱う。 | `CloseDbTab`, `CloseDatabase`, `DisconnectDb` | すべて |
| `execute` | SQL、MongoDB、Redis のコマンドを分割して実行。文ごとに 1 つの結果と最初のページを返す。 | `ExecuteSql` | すべて |
| `fetch` | カーソルの次のページ。 | `FetchRows` | すべて |
| `schemaTree` | オブジェクトツリー (スキーマ、テーブル、ビューなど)。 | `GetSchemaTree` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB |
| `listDatabases` | サーバー上のデータベース一覧。 | `ListDatabases` | PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB, Redis |
| `tableInfo` | テーブルの列、インデックス、制約、外部キー、DDL。 | `GetTableInfo` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server |
| `tableRows` | テーブルの最初のページ (Data タブ)。 | `OpenTableRows` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB |
| `commit` | Data タブの追加、更新、削除を反映する。 | `CommitTableChanges` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB |
| `schemaMetadata` | エディターの入力補完と ERD 用のスキーマ、テーブル、列、外部キー (Redis はコマンド一覧)。 | `GetSchemaMetadata` | すべて |
| `createForeignKey` | `ALTER TABLE ... ADD FOREIGN KEY` を組み立てて実行する (`dryRun` は文を組み立てるだけ)。 | `CreateForeignKey` | PostgreSQL, MySQL/MariaDB, SQL Server |

- エラーコードは安定しており、`errorCodeMessage` (`submodule_native_mng.go`) が対応付けます: `invalidRequest` `DBE001`、`openFailed` `DBE002`、`notADatabase` `DBE003`、`connNotFound` `DBE004`、`cursorNotFound` `DBE005`、`sqlError` `DBE006` (トーストではなく文とともに表示)、`tableNotFound` `DBE007`、`readOnly` `DBE023`、その他は `DBE008`。`cancelled` は `Result=false` を黙って返します。読み込み失敗は `DBE009`、Go 側のタイムアウトは `DBE015` です。新しいコードには 7 つの `ipcMessage.json` にキーが必要です。
- `s3b_file.dll` には独自のメソッド (`readFile`、`writeFile`、`statFiles`) とエラーコード (`fileNotFound`、`accessDenied`、`notAFile`、`fileTooLarge`、`ioError`) があり、`submodule_sql_file_mng.go` で対応付けます。

**Rust の内部**: `ffi.rs` -> `dispatch.rs` -> `drivers/<db>/` (1 つのリクエストの経路は `rust/README.md` に図示されています)

- `ffi::call` は各リクエストを単一のマルチスレッド tokio ランタイム (`context.rs`) 上で `block_on` により、呼び出し元の Go スレッドでそのまま実行します。`s3b_call` は Go にとって同期関数だからです。2 層の `catch_unwind` がパニックをエラー `internal` に変えます。
- `dispatch` はリクエストを解析して `method` で振り分けます: `open` と `close` は直接、それ以外のコマンドはすべて `ask` を通ります。解析エラーは不正な値を繰り返さないため、パスワードがメッセージに漏れることはありません。
- 各接続は **アクター** です。接続を単独で所有する 1 つの tokio タスクです。ループは共通の `drivers::actor::run<D: Driver>` (キャンセル、カーソル、実行中状態、応答) で、各データベースは `drivers/<db>/actor.rs` で `Driver` トレイトを実装するだけです (`execute`、`table_rows`、`schema_tree`、`table_info`、`list_databases`、`commit`、`schema_metadata`、`create_foreign_key`、`close`。ドライバーが上書きしないメソッドは "unsupported" を返します)。コマンド (`Cmd::Execute`、`Fetch`、`TableRows`、`SchemaTree`、`TableInfo`、`ListDatabases`、`Commit`、`SchemaMetadata`、`CreateForeignKey`、`Close`) は `mpsc` チャネルで届き、`oneshot` チャネルで応答されるため、接続の周りにロックは不要です (Go の goroutine とチャネルに似ています)。
- `context.rs` はグローバルを保持します: ランタイム、`connId` からアクターのチャネルとドライバーへの対応、リクエスト `id` から接続と `CancelSignal` への対応。
- 各データベースは最も低レベルのドライバーを使い、あらかじめ容量を確保したうえで行を直接 JSON テキストに書き出します:

| データベース | Rust のドライバー |
|---|---|
| SQLite | `libsqlite3-sys` (C API、bundled)。`sqlx` は接続を開くときだけ |
| PostgreSQL | `tokio-postgres` |
| MySQL / MariaDB | `mysql_async` |
| SQL Server | `tiberius` |
| MongoDB | `mongodb` (生の BSON。Int32/Int64/Double/Date の型を保つため canonical Extended JSON v2 で書き出す) |
| Redis | `redis` |

**Go は結果をデコードしない**

`callNativeRaw` はレスポンスが `{"ok":true,"result":` で始まることを確認し、結果部分のバイト列を解析せずに切り出します。`StatementResult`、`ExecuteSqlOutput`、`FetchRowsOutput` (`models/db`) はこのバイト列を保持し、その `MarshalJSON` (`query_output_json.go`、ビルドタグ `!wailsgen`) が Wails のレスポンスにそのまま書き込みます。そのため 10,000 行のページがデコードされて再エンコードされることはありません。バインディング生成ツールは `MarshalJSON` を持つ型を `any` として出力するため、バインディングは `-tags=wailsgen` 付きで生成します (4 章)。小さな結果 (`open`、`schemaTree`、`tableInfo`、`commit`) は `callNative[T]` で通常どおりデコードします。

**キャンセルとタイムアウト**

- 呼び出しの Go コンテキストは、フロントエンドが中止したとき (`AbortController`)、アプリが終了したとき、またはタイムアウトで終わります。タイムアウトは `ExecuteSql`、`OpenTableRows`、`FetchRows` が 5 分 (`queryTimeout`)、接続とメタデータの読み込みが 30 秒 (`metaTimeout`) です。`All` 付きの `FetchRows` にはページの上限もタイムアウトもありません。
- コンテキストが終わると、`callNativeRaw` 内の goroutine が `s3b_call` から戻るまで 100 ms ごとに `s3b_cancel(id)` を呼びます。最初のキャンセルが、Rust がリクエストを登録する前に届くことがあるためです。
- Rust は `CancelSignal` をセットし、実行中の文を中断して `cancelled` を返します。Go はフロントエンドがキャンセルした場合は何も表示せず `Result=false` を返し、タイムアウトの場合は `DBE015` を返します。

**接続、ページング、コミット**

- プロファイルごとに **メイン接続** が 1 つ (`ConnectDb`) あり、オブジェクトツリーとテーブル情報に使います。複数データベースを持つエンジン (SQLite 以外) では、ツリーで開いた各データベース (`OpenDatabase`) に専用の接続があり、さらに **SQL タブごとに専用の接続** が、そのタブで最初に実行したときに開きます。`CloseDbTab` はタブの接続を、`CloseDatabase` は 1 つのデータベースの接続を、`DisconnectDb` はプロファイルのすべての接続を閉じ、`Close` (終了時) はすべてを閉じます。データベースを開く、または閉じるとイベント `db:connection-changed` を送出します (2.5 節)。
- 結果はページ単位です。最初のページと以降の各ページは最大 10,000 行または 16 MiB (`pageSize`、`maxPageBytes`) です。残りは Rust 側のカーソル (`cursorId`) に残り、結果全体をメモリに読み込むことはありません。
- `commit` (`CommitTableChanges`) は Data タブで変更したセル、新しい行、削除した行を受け取ります。Rust が文を組み立て (`drivers/commit.rs`、`drivers/mongodb/commit.rs`)、1 つのトランザクションで実行します。MongoDB がトランザクションを使うのはレプリカセットまたは mongos の場合だけで、スタンドアロンのサーバーでは変更を 1 件ずつ適用し、最初のエラーで止まり、ロールバックできません (`CommitResult.transaction = false`)。読み取り専用の SQLite 接続は `readOnly` を返します。

**ERD ウィンドウ** (`/?window=erd`)

ERD は独立したフレームレスの Wails ウィンドウ (名前 `erd`、最大 1 つ) で、同じフロントエンドのバンドルをクエリ `?window=erd` 付きで読み込みます。`main.tsx` はこのとき `pages/erd/ErdApp` を描画し、S3/SQL のタブを復元しないので、`tabs.json` を上書きしません。`erdStore` は図のタブ (プロファイル + データベース + スキーマごとに 1 つ。テーブル、外部キー、位置を保持) を持ちます。データは `schemaMetadata` (`GetSchemaMetadata`) から取得し、外部キーは `CreateForeignKey` で作成します (SQLite は既存テーブルに外部キーを追加できないため対象外)。レイアウトは `elkjs` が Web Worker (`utils/erdLayout.ts`) で計算するので、UI スレッドを止めません。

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

- **待機キュー**: 新しいウィンドウは、リクエスト時点ではまだイベントを待ち受けていないため、`OpenErd` はリクエストを `pending` に追加し、ERD ページはリスナー登録の直後に `TakeErdRequests` を呼びます (`db:erd-requested` のたびにも再度呼びます)。取得のたびにキューは空になるので、リクエストは一度だけ処理されます。**サーバーモード** も同じ仕組みです。実際のウィンドウは開かないため、e2e とスクリーンショットのスクリプトは同じブラウザーコンテキストの 2 つ目のページとして `/?window=erd` を開き、そのページが `TakeErdRequests` で待機中のリクエストを取得します。
- **ウィンドウ間のイベント**: `db:erd-requested` (Go から ERD へ。ペイロードなし)、`db:open-table` (ERD からメインへ。メインウィンドウは SQL モードに切り替えてテーブルを開く)、`db:schema-changed` (ERD からメインへ。メインウィンドウはそのプロファイルとデータベースのエディター補完を破棄して再読み込みさせる)、`db:connection-changed` (Go からすべてのウィンドウへ。ERD は閉じた接続のタブを切断扱いにして閲覧は可能なままにし、メインウィンドウは ERD から開いたデータベースをツリーに表示する)。`db:open-table` と `db:schema-changed` はフロントエンドが送出し、Go はバインディングに含めるためにペイロード型を登録するだけです。ERD ウィンドウはテーマ、インターフェースサイズ、言語も `setting:sync-requested` と `setting:applied` でメインウィンドウから受け取ります。
- ERD ウィンドウはメインウィンドウが閉じると一緒に閉じます (`DbHandler.CloseErd`)。

**現在の状況**

- Rust には SQLite、PostgreSQL、MySQL、MariaDB、SQL Server、MongoDB、Redis のドライバーがあり、実サーバーでテスト済みです。
- Go はすべてのプロバイダーを開きます: `sqlite` (ファイル) と、ネットワークデータベースの `postgres`、`mysql`、`mariadb`、`sqlserver`、`mongodb`、`redis` (`submodule_conn_mng.go` の `profileParams`)。
- MongoDB の結果は canonical Extended JSON の `document` 列 1 つです。フロントエンドはこれを Grid、Tree、JSON で表示します (`components/display/mongoView`)。

**機能を追加するとき**

1. Rust: `protocol` にパラメーターと結果の型を追加し、続いて `rust/README.md` ("Thêm một lệnh mới") の 5 か所を行います: `drivers/mod.rs` の `Cmd` バリアント (`supported_by` を含む)、`drivers/actor.rs` の `Methods` のフィールドと `Driver` のメソッド、対応する各ドライバーの `METHODS` と上書き、`dispatch::route` の分岐、`rust/tests/unit/drivers/mod.rs` のゲートのケース。`cargo test` を実行します。
2. Go: パラメーターの構造体と `callNative[T]` (小さな結果) または `callNativeRaw` (行データ) による呼び出し、新しいエラーコードの `DBE...` への対応付けと 7 言語のキー、モジュールのメソッド、ハンドラー、バインディングの再生成。
3. 近道として Go 側で処理をしないこと。Go はあくまで橋渡しです。

## 3. フロントエンド

### 3.1 バックエンドの呼び出し: `callIPC`

バックエンドの呼び出しはすべて `callIPC` (`frontend/src/common/utils/ipcUtils.ts`) を通し、バインディングを直接呼び出しません。

```ts
const body = await callIPC(GetListObject, [input], { scope: `${SCOPE}/load`, signal });
```

- `Output` のメッセージを `ipcMessage:<module>.<CODE>` を使ってトースト表示します (`showMessage`、既定でオン)。
- 成功時は `body` を返し、失敗・キャンセル・古い結果の場合は `null` を返します。
- `scope`: 同じ scope の新しい呼び出しがあると、古い結果は破棄されます。`signal` (`AbortController`) は呼び出しをキャンセルし、Go のコンテキストもキャンセルします。
- バインディングは `@wails/...` (`frontend/bindings`、自動生成) からインポートします。

### 3.2 ストア

ストアは `createAppStore(creator, name)` で作成します (zustand + immer + 開発時は devtools。開発時は `window.__stores` にも公開されます)。

- 各ストアは `State`、`Action`、定数 `SCOPE` を持ち、すべての `set` に名前を付けます: ``set(update, undefined, `${SCOPE}/actionName`)``。
- `reset()` は `invalidateLoads(SCOPE)` を呼び、そのストアの実行中の結果を破棄します。
- 狭いセレクターか `useShallow` を使い、オブジェクト全体を選択してはいけません。

### 3.3 モーダル

モーダルは `createMantineModal` (`common/utils/modalUtils.ts`) でラップされた NiceModal コンポーネントで、z-index は `modalStackStore` が管理します。重いモーダルは `components/modals/lazyModals.ts` (`showConnectModal`、`showHistoryModal`、`showSettingModal`) でオンデマンドに読み込まれ、メインバンドルに含まれません。生の Mantine コンポーネントではなく `components/buttons|inputs|modals` のラッパーを使います。モーダルのフッター: キャンセルは左、アクションは右 (`<Group justify="space-between" wrap="nowrap">`)。主要コンテンツ領域は `<Paper withBorder>` に入れます。

### 3.4 i18n

`locales/i18n.ts` は **7 言語** `en`、`vi`、`ja`、`zh-CN`、`zh-TW`、`ru`、`de` に対応します (`LANGUAGES` と各言語の自称名 `LANGUAGE_LABELS` は `common/cnst/settingConst.ts` にあります)。静的にインポートされるのは `en` のみで、他の言語は `changeLanguage` の前に `loadLanguage` 経由で動的 `import()` (`RESOURCE_LOADERS`) により読み込まれます。各言語は `resource.ts` を持ち、コンポーネント/ページごとに 1 つの名前空間を登録します (`locales/<lang>/components|pages|messages`)。UI 文字列のハードコードは禁止です。キーは**7 言語すべて**に追加し (`en` と同じキーと `{{x}}` プレースホルダー)、新しい名前空間は 7 つの `resource.ts` すべてに登録します。CJK 言語には `getFontFamily` で専用のフォントフォールバックがあります。

### 3.5 イベント

バックエンドのイベントは `useEffect` 内で `@wailsio/runtime` の `Events.On(name, handler)` により受信し、返される購読解除関数をクリーンアップで呼び出します (`UploaderWindow`、`DownloaderWindow`、`useFilesDroppedUpload`、`useAppUpdate` を参照)。

### 3.6 リストとパフォーマンス

大きなリスト (オブジェクト、バケット、アップローダー、履歴、ファイル一覧) は `@tanstack/react-virtual` で仮想化します。オブジェクト一覧はカーソルでページングします (`useObjectPaging`、最初のページは `FIRST_PAGE_SIZE = 200`、以降のページは `NEXT_PAGE_SIZE = 1000`)。リスト項目は `memo` で、コンポーネント内のすべての関数は `useCallback` でラップし、ハンドラー名は `on<Event><Target>` (`onClickConnect`) とします。

### 3.7 レイアウトとタブ

`App.tsx` -> `MainLayout` (モード切り替え、アップローダー/ダウンローダーのウィンドウ) -> `S3Workspace` または `SqlWorkspace` (`MainLayout` 内で lazy、そのモードを最初に開いたときに読み込み。それぞれナビバーとタブページを持つ) -> `S3TabPage` (`S3Workspace` が静的に import、`pages/s3/S3TabPage.tsx`)。`S3TabPage` はタブバー (`components/tabs` の `TabStrip` と `SortableTab`、dnd-kit によるドラッグ&ドロップ、Ctrl+Shift+左/右 でキーボードによる並べ替え) を持ち、`TabDetail` を描画します。`TabDetail` は `pages/s3/bucket` (`BucketListView`、`BucketItem`) または `pages/s3/object` (`ObjectListView`、`ObjectItem`) を表示します。共通部品は `pages/s3/components` (`BucketDetailDrawer`、`ObjectDetailDrawer`、`TabActionBar`、`TabBreadcrumb`) にあります。各モードは専用フォルダ `pages/<mode>` (`s3`、`sql`) を持ち、`stores`、`hooks`、`utils`、`modals`、`navbar`、`components`、`transfer` などのサブフォルダがあります。S3 の状態は `pages/s3/stores` (`profileStore`、`tabListStore`、`uploaderStore`、`downloaderStore`、`masterDataStore`)、アプリ全体の状態は `common/stores` (`settingStore`、`updateStore`) にあります。

**タブの記憶**: `useTabPersistence` (`App.tsx` で呼び出し) は、タブの順序、アクティブなタブ、各タブのプロファイルを、変更が止まってから 500 ms 後と `pagehide` 時に `SaveTabState` 経由で `tabs.json` に保存します。起動時には `restoreTabsFromDisk` (`pages/s3/utils/tabPersistence.ts`) が `GetTabState` で読み込みます。読み込みに失敗した場合、`tabs.json` を上書きしないよう、そのセッションでは保存が無効になります。プロファイルが削除されたタブは位置を保ったままプロファイルだけを失います (`normalizeTabProfiles`)。

### 3.8 SQL モード

`SqlWorkspace` (`pages/sql`) は、オブジェクトツリー (`dbTreeStore`) を含むプロファイルのナビゲーションバーと、SQL タブ (`sqlTabStore`) を持つ `SqlTabPage` で構成されます。タブには CodeMirror のエディター、Run (Ctrl+E) と Cancel、Find/Replace、結果パネル (SELECT ごとのタブと Messages タブ、行は仮想化された `DataGrid` に表示) があります。`useSqlRunner` は `ExecuteSql` を呼び、スクロールに合わせて `FetchRows` で次のページを読み込み、タブを閉じたときやタブのプロファイルを変えたときに `CloseDbTab` を呼びます。テーブルを開くと構造とデータが表示されます (`useTableRows`、`OpenTableRows`)。プロファイルは `dbProfileStore` にあります (`sqlite`, `postgres`, `mysql`, `mariadb`, `sqlserver`, `mongodb`, `redis`)。 MongoDB の結果とテーブルデータは `MongoDocumentView` を使います: Grid (既定)、Tree、JSON。Grid と Tree は Data タブで編集でき、JSON と SQL の結果は閲覧のみです。

### 3.9 設定、テーマ、更新

`main.tsx` は描画前に `loadStartupData()` を待つため (設定と `restoreTabsFromDisk()` を並列で読み込みます)、テーマ、フォント、言語、保存済みタブが先に揃います (失敗時は既定値)。`settingStore` は `saved` (ファイル)、`applied` (現在のセッション、Apply で変更)、`draft` (フォーム、ライブでプレビュー) を保持し、モーダルを閉じると `applied` に戻ります。`applySettings` は Mantine のカラースキーム (メモリ上の `settingColorSchemeManager`、localStorage は使用しない)、`--mantine-font-family` 変数、i18n の言語を設定します。

`AppUpdateToast` は `useAppUpdate` を一度だけマウントします。`GetUpdateState` で状態を読み込み、`update:state-changed` を `updateStore` に反映し、1 つのトーストを状態に合わせて更新します (自動更新オフ時はダウンロードボタン付きの新バージョン、ダウンロード進捗、インストール可能)。`supported` が false の場合は何も表示しません。

色: `var(--mantine-color-*)` と `light-dark(<light>, <dark>)` を使い、16 進/rgb のハードコードは禁止です (プロファイルの色のようにデータとして保存される色を除く)。

## 4. バインディングとコマンド

Wails のバインディングは Go のハンドラーから生成されます。ハンドラーのシグネチャやモデルを変更したら再生成してください。

```
go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts
```

タグ `wailsgen` は必須です (2.11 節)。Windows のビルドタスクは、まず Rust ライブラリをビルドし (`common:build:dll`: `rust/` で `cargo build --release --target x86_64-pc-windows-msvc`)、次に `s3b_db.dll` と `s3b_file.dll` を exe の隣にコピーします (`common:copy:dll`)。`dev`、`build`、`package`、`build:portable` はこれを自動で行い、NSIS インストーラーと portable フォルダーにも DLL が含まれます。ビルドの前に実行中のアプリを終了してください。終了しないと DLL を置き換えられません。

| 作業 | コマンド (特記なき限りリポジトリのルートで実行) |
|---|---|
| 開発 | `go tool wails3 task dev` |
| ビルド | `go tool wails3 task build` |
| パッケージ (インストーラー) | `go tool wails3 task package` |
| ポータブル (Windows) | `go tool wails3 task build:portable WEBVIEW2_DIR=<WebView2 Fixed Version フォルダー>` |
| Go チェック | `go build ./...`、`go vet ./...`、`go tool golangci-lint run ./...` |
| sqlc | `go tool sqlc generate` |
| Rust のチェック (`rust/`) | `cargo fmt --check`、`cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings` |
| Rust のテスト (`rust/`) | `cargo test`。データベースサーバーが必要なテストは `test-env/docker-compose.yml` を使い、サーバーがなければスキップされます (`S3B_REQUIRE_DB=1` でスキップを失敗にする) |
| FE 型チェック (`frontend/`) | `node_modules/.bin/tsc --noEmit` (Windows は `tsc.exe`) |
| FE lint / format | `npx oxlint <paths>`、`node_modules/.bin/biome check --write <paths>` |
| FE テスト | `bun run test` (vitest)。テストは `src/` を模した `frontend/src/test/` に置きます |
| E2E テスト (`frontend/`) | `bun run e2e:build` のあと `bun run e2e` (Playwright、ローカルのみ): DLL を含むサーバーモードの実際のアプリを `frontend/e2e/.run/` にコピーして実行。spec は `frontend/e2e/`。S3 の spec には `E2E_S3_ENDPOINT`、`E2E_S3_ACCESS_KEY`、`E2E_S3_SECRET_KEY` が必要で、未設定ならスキップ。コンソールに警告やエラーが出るとテストは失敗 |
| ユーザーガイド PDF | `bun run --cwd docs build:pdf` (または `go tool wails3 task docs:pdf`) |

Go ツール (wails3、sqlc、golangci-lint) は `go.mod` の `tool (...)` ブロックで宣言されているため、別途インストールは不要です。Rust には `x86_64-pc-windows-msvc` ターゲット付きの stable ツールチェーンと Visual Studio Build Tools (C++ ワークロード) が必要で、`setup/setup-project.sh` がインストールします。Go にはコミットされた単体テストはなく、Rust のテストはコミットされています (`rust/tests/`)。フロントエンドは変更したファイルごとにブランチ・行カバレッジ 95% 以上が必要です。
