# S3Browser-Architektur

[English](ARCHITECTURE.md) | [Tiếng Việt](ARCHITECTURE.vi.md) | [日本語](ARCHITECTURE.ja.md) | [简体中文](ARCHITECTURE.zh-CN.md) | [繁體中文](ARCHITECTURE.zh-TW.md) | [Русский](ARCHITECTURE.ru.md) | [Deutsch](ARCHITECTURE.de.md)

Ein kurzer Rundgang durch den Code für neue Entwickler. Die Konventionen stehen in `CLAUDE.md`; diese Datei erklärt, wie die Teile zusammenspielen.

## 1. Stack

- Desktop-App auf Basis von **Wails v3**: Go-Backend + React-19-/TypeScript-Frontend in einer WebView. Nur für Windows.
- Backend: AWS SDK v2 (S3), `madmin-go` (MinIO-Administration), SQLite (modernc) + goose-Migrationen + sqlc, `slog`.
- Native DB-Bibliothek: **Rust**-`s3b_db.dll` (tokio + ein Low-Level-Treiber pro Datenbank), von Go **ohne cgo** geladen. Sie erledigt die gesamte Arbeit des SQL-Modus mit den Datenbanken des Benutzers (Abschnitt 2.11).
- Frontend: Mantine 9, zustand 5 + immer, NiceModal, i18next (7 Sprachen: en / vi / ja / zh-CN / zh-TW / ru / de), sonner (Toast), `@tanstack/react-virtual`, zod, dayjs. Paketmanager: **bun**.

```
s3-browser
├── main.go                 Einstieg: Logger, Wails-App, Services, Hauptfenster
├── internal/
│   ├── app.go              baut DB, Module und Handler auf; Shutdown
│   ├── handlers/           schlanke Wails-Services (ans Frontend gebunden)
│   ├── modules/
│   │   ├── global/         gemeinsamer Verbindungscontainer und Zugriffs-Cache
│   │   ├── profile/        Verbindungsprofile (verschlüsselte Geheimnisse)
│   │   ├── master/         Stammdaten (Regionen ...)
│   │   ├── bucket/         Verbindung, Buckets, Bucket-Richtlinie, Objekte, Upload, Download, Suche
│   │   ├── db/             SQL-Modus: DB-Profile, Verbindungen, Abfragen -> ruft s3b_db.dll auf
│   │   ├── setting/        App-Einstellungen (settings.json), gemerkte Tabs (tabs.json), Autostart
│   │   └── update/         Selbstaktualisierung über GitHub Releases
│   └── pkg/                cnst, db (schemas, queries, sqlc), logger, memprobe, portable, utils
├── models/                 Ein-/Ausgabemodelle + alias.go
├── rust/                   Cargo-Workspace von s3b_db.dll und s3b_file.dll: src/{ffi,dispatch,context}.rs, protocol/, drivers/, crates/{s3b_ffi,s3b_file}, tests/
├── frontend/
│   ├── bindings/           GENERIERTE Wails-Bindings (nicht bearbeiten)
│   └── src/                common, components, pages (pages/s3, pages/sql), locales, test
├── build/                  Paketierung je Plattform (Windows NSIS, portable, ...) und Taskfiles (build:dll, copy:dll)
├── test-env/               Docker-Testserver (MinIO, Keycloak, LDAP, 6 Datenbanken), Benchmark-Skripte
└── docs/                   diese Dokumentation + PDF-Werkzeuge
```

## 2. Backend

### 2.1 Schichten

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

- `main.go` erstellt den Logger und die Wails-App, registriert die sechs Handler (bucket, db, master, profile, setting, update) mit `application.NewService` und erstellt das Hauptfenster (`EnableFileDrop: true`).
- `internal/app.go` (`NewApp`) öffnet und migriert die Datenbank, erstellt den `KeyManager` (Verschlüsselung von Geheimnissen), baut die Module und darauf die Handler auf. `Shutdown` bricht Übertragungen ab, trennt alle Verbindungen und schließt die DB.
- **Handler** (`internal/handlers/*_handler.go`) sind schlank: Sie rufen nur das Modul auf. Ihre öffentlichen Methoden werden zu den TypeScript-Bindings.
- **Module** (`internal/modules/<name>/module.go`) stellen die dokumentierte öffentliche API bereit. Die Arbeit ist auf nicht exportierte Submodule (`submoduleXxxMng`, Konstruktor `newSubmoduleXxxMng`) in `submodule_<x>_mng.go` aufgeteilt.

### 2.2 Ausgabe und Meldungscodes

Jeder Handler gibt `models.Output[T]` (`Result`, `MessageList`, `Body`) zurück.

```go
output := models.NewOutput[T]()
output.AddMessage(msg)             // Result bleibt true
return output.ThrowError(msg)      // Result = false + Meldung
```

- Eine Meldung wird mit `models.NewMessage` / `models.NewParamsMessage(type, module, CODE, errorDetail, params)` erstellt. Typen: `S` Erfolg, `E` Fehler, `W` Warnung, `I` Info (`internal/pkg/cnst`).
- Codes sind `var`s am Anfang jeder `module.go`, Format `<PREFIX><S|E|W><NNN>` (`S3E006`, `PFE001`, `MTE001`, `UPE004`).
- Das Frontend übersetzt eine Meldung über den Schlüssel `ipcMessage:<moduleName>.<CODE>`, daher **braucht jeder neue Code einen Schlüssel in `frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/messages/ipcMessage.json`**.
- Neue Modelle kommen nach `models/<domain>/` (`*_input.go`, `*_output.go`, JSON-Tags in camelCase) und müssen in `models/alias.go` erneut exportiert werden.

### 2.3 Verbindungscontainer und Zugriffs-Cache (`modules/global`)

`global.Module` hält `connContainer`, eine durch `sync.RWMutex` geschützte `map[id]*S3Conn`. `S3Conn` bündelt den S3-Client, den Presign-Client, einen optionalen MinIO-Admin-Client, den `http.Transport` und die Zugangsdaten (`Creds`, `CredInfo`). `profile` registriert Verbindungen, `bucket` liest sie (`GetConnContainer`). `RemoveConn` / `ReplaceConn` geben die alte Verbindung zurück und **schließen sie nie**: Der Aufrufer schließt sie nach dem Freigeben der Sperre, weil das Schließen Netzwerk-I/O auslöst.

Jede Verbindung besitzt außerdem einen `AccessCache` (`access_cache.go`): Pro Bucket-Name merkt er sich, ob Lese-, Schreib- und Löschzugriff verweigert wurden, sowie den als Badge angezeigten Richtlinienmodus des Buckets. Einträge laufen nach `accessTTL` (5 Minuten) ab. `Reset` erhöht eine Generation, sodass eine Prüfung, die vor dem Reset begann (mit alten Zugangsdaten), ihr Ergebnis nicht mehr schreiben kann. Die Bucket-Liste nutzt ihn, um nicht zugängliche / schreibgeschützte Buckets zu markieren, ohne jeden Bucket erneut zu prüfen.

### 2.4 Kontext und Abbruch

- Handler, die `ctx` annehmen, erhalten den Wails-Aufrufkontext. Er endet, wenn das Frontend den Aufruf abbricht, ist aber von der Lebensdauer der App entkoppelt.
- `withCallContext(ctx, appCtx, timeout)` (`modules/bucket/call_helper.go`) leitet den Kontext für einen Aufruf ab: Er endet bei Abbruch durch das Frontend, beim Beenden der App (`context.AfterFunc`) und bei Zeitüberschreitung. Das zurückgegebene cancel immer mit `defer` aufrufen.
- `isCallCanceled(ctx)`: Ein abgebrochener Aufruf gibt `Result=false` **stillschweigend** zurück (niemand wartet); eine Zeitüberschreitung wird weiterhin gemeldet.
- Nebenläufigkeit nutzt `errgroup` mit `SetLimit`. Code in `g.Go` darf nicht panicken: Wails fängt Panics zusätzlicher Goroutinen nicht ab.

### 2.5 Ereignisse

Ereignisse vom Backend zum Frontend sind Konstanten in `modules/<x>/events.go` mit Namen der Form `domain:kebab-name`, zum Beispiel `uploader:upload-progress-batch`, `downloader:download-progress-batch`, `uploader:files-dropped`, `bucket:credential-expiring` und `update:state-changed`. Sie werden in `init()` mit `application.RegisterEvent[PayloadType](name)` registriert; der Aufruf muss direkt aus `init` erfolgen, damit der Binding-Generator den Payload-Typ ausgibt. Fortschrittsereignisse werden gebündelt: Ein gemeinsamer 200-ms-Ticker (`utils.BatchReporter`) sendet ein einziges Ereignis mit dem Fortschritt aller laufenden Jobs (`{items: [...]}`). Abgelegte Dateien kommen aus `main.go` (`WindowFilesDropped` -> `BucketHandler.FilesDropped`) und werden als `uploader:files-dropped` / `uploader:picker-files-dropped` erneut ausgesendet.

### 2.6 Datenbank

Die SQLite-Datei `data.db` liegt im Datenverzeichnis der App (siehe `internal/pkg/portable`; WAL, Fremdschlüssel aktiv, Sicherung beim Start).

- Migrationen: goose, `internal/pkg/db/schemas/NNNNNN_name.sql`, ausgeführt von `db.RunMigrations`.
- Abfragen: `internal/pkg/db/queries/<domain>/<snake_name>.sql` mit `-- name: PascalName :one|many|exec`; SQL verwendet führende Kommas.
- Code: `go tool sqlc generate` schreibt `internal/pkg/db/sqlc` (generiert, nie bearbeiten).

### 2.7 App-Einstellungen und gemerkte Tabs (`modules/setting`)

Design, Schriftart, Sprache, Start mit dem System und die Update-Optionen (`autoUpdate`, `betaUpdate`) stehen in `settings.json` im selben Datenverzeichnis wie `data.db` (nicht in SQLite).

- `GetSettings`, `SaveSettings`, `ResetSettings` (`SettingHandler`). Werte werden gegen feste Listen geprüft (`languages` in `submodule_setting_mng.go` enthält die 7 Sprachcodes); eine fehlende oder beschädigte Datei fällt auf die Standardwerte zurück (`light`, `sf-pro`, `en`, automatisches Update an), ein unbekannter Wert setzt nur sein Feld zurück.
- Schreibvorgänge sind atomar (temporäre Datei + rename) unter einem Mutex. `ResetSettings` gibt nur die Standardwerte zurück; bis zu Save wird nichts geschrieben.
- Nach erfolgreichem `SaveSettings` übergibt der Handler `betaUpdate` und `autoUpdate` an `update.Module` (`SetBeta`, `SetAutoUpdate`).
- Der Start mit dem System schreibt `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` (`autostart_windows.go`). In der portablen Version und auf anderen Betriebssystemen wird er nicht unterstützt (`autostartSupported=false`). Save schreibt zuerst die Datei, dann die Registrierung; schlägt die Registrierung fehl, behält die Datei den alten Wert und die Warnung `STE003` wird zurückgegeben.
- `main.go` liest das Design einmal, um die Hintergrundfarbe des Fensters zu setzen, bevor die Seite lädt.
- Gemerkte Tabs: `GetTabState` / `SaveTabState` (`SettingHandler`) lesen und schreiben `tabs.json` (`submodule_tab_mng.go`): Reihenfolge der Tabs, aktiver Tab und das Profil jedes Tabs. Eine fehlende, fehlerhafte oder ungültige Datei ergibt einen leeren Zustand.

### 2.8 Authentifizierung und Verbindungen (`modules/profile`, `modules/bucket`)

Ein Profil hat einen `provider` (`aws` oder `minio`) und einen `authType` (`internal/pkg/cnst/auth.go`). `cnst.IsAuthTypeValid` prüft das Paar; die Liste muss mit dem CHECK der Migration `000002_auth_methods.sql` und mit `authMethods.ts` im Frontend übereinstimmen.

| Provider | Authentifizierungstypen |
|---|---|
| `aws` | `static`, `sharedProfile`, `assumeRole`, `sso`, `defaultChain`, `anonymous` |
| `minio` | `static`, `minioAssumeRole`, `minioLdap`, `minioOidc`, `minioCert`, `anonymous` |

- Profile werden in SQLite gespeichert: Die nicht geheimen Optionen stehen in einer JSON-Spalte (`auth_config`), die Geheimnisse werden mit `KeyManager` verschlüsselt (`auth_secret`).
- `buildCredentials` (`submodule_cfg_credentials.go`) ermittelt die Zugangsdaten des Authentifizierungstyps und **ruft sie einmal ab**. Ein falsches Profil, eine abgelaufene SSO-Sitzung oder eine abgelehnte Rolle schlägt daher schon beim Verbinden mit einer eigenen Meldung fehl (`S3E030` - `S3E038`, `PFE009`) statt erst bei der ersten Anfrage.
  - Auf der AWS CLI basierende Typen (`sharedProfile`, `sso`, `assumeRole`, `defaultChain`) nutzen die Konfigurationsdateien des SDK. `assumeRole` mit MFA-Seriennummer verwendet den Einmalcode nur einmal und kann ohne neuen Code nicht erneuert werden.
  - `minioAssumeRole` (Zugriffsschlüssel + geheimer Schlüssel) und `minioLdap` (LDAP-Benutzer + Passwort) fragen den MinIO-STS-Endpunkt (den S3-Endpunkt) an. Die Zugangsdaten werden vor Ablauf **selbstständig erneuert**, weil die Geheimnisse im Speicher innerhalb des Providers bleiben (nie geloggt).
  - `minioCert` fragt MinIO STS mit einem TLS-Clientzertifikat an (mTLS, `AssumeRoleWithCertificate`, benötigt https). Der PEM-Schlüssel darf PKCS#8-verschlüsselt sein (`submodule_cert_loader.go`).
  - `minioOidc` tauscht die Tokens einer OpenID-Connect-Anmeldung gegen MinIO-Zugangsdaten (`AssumeRoleWithWebIdentity`).
  - `anonymous` sendet unsignierte Anfragen; die Buckets muss der Benutzer eingeben, weil ein anonymer Client keine Buckets auflisten kann.
- **OIDC** (`submodule_oidc_login.go`): Authorization-Code-Flow mit **PKCE**, nur öffentlicher Client. Der Systembrowser öffnet die IdP-Seite, ein lokaler Server auf `127.0.0.1` empfängt die Weiterleitung und wird sofort danach beendet. Die Anmeldung läuft nach 5 Minuten ab (`oidcLoginTimeout`). Die Sitzung (Tokens) existiert **nur im Speicher des Backends**, wird höchstens 10 Minuten wiederverwendet (`oidcSessionTTL`, zusätzlich durch den Ablauf des Tokens begrenzt) und pro Verbindung nur einmal verwendet; das Frontend hält nur eine `sessionId` und sieht nie ein Token. Wurde die Sitzung bereits verwendet, ist eine neue Anmeldung nötig (`S3E030`). OIDC-Profile verbinden sich nie automatisch (`cnst.IsAutoConnectAllowed`), ebenso `assumeRole`-Profile mit MFA-Seriennummer.
- **URL-Sicherheit**: Jede URL vom IdP (Issuer, Endpunkte des Discovery-Dokuments) muss `utils.IsSecureUrl` (`internal/pkg/utils/url.go`) bestehen: `https` oder `http` nur für einen Loopback-Host. Das Profilformular wird genauso geprüft (`profile/submodule_auth_mng.go`).
- **Eigene CA**: Jeder MinIO-Authentifizierungstyp kann eine CA-Datei hinzufügen (`AuthConfig.CaFile`). `newTransport` fügt sie dem System-Pool hinzu (`S3E049`, wenn sie nicht geladen werden kann) und sie gilt nur für den MinIO-Transport (S3 und STS); der IdP wird mit dem Vertrauensspeicher des Betriebssystems erreicht. `newTransport` setzt immer eine `TLSClientConfig`, weil minio-go bei mTLS hineinschreibt. `ChooseAuthFile` öffnet den nativen Dialog für Zertifikats-, Schlüssel- und CA-Dateien; das Abbrechen des Dialogs ist kein Fehler (`utils.IsDialogCancelled`).
- **Reauth**: `ReauthConnection` erneuert die Zugangsdaten einer bestehenden Verbindung, ohne sie zu trennen (der Provider hinter `SwapCreds` wird ersetzt, `madmin` liest über denselben Provider), sodass laufende Übertragungen weiterlaufen. Geheimnisse, die das Profil nicht speichert (`mfaCode`, `secretKey`, `ldapPassword`), liefert das Frontend nur für diesen Aufruf.
- **Ablaufwarnung**: Können Zugangsdaten nicht ohne den Benutzer erneuert werden (`CredInfo.Refreshable=false`), sendet das Backend vor dem Ablauf `bucket:credential-expiring` (`CredentialExpiringOutput`); das Frontend (`useCredentialExpiring`) zeigt einen Toast.

### 2.9 Bucket-Verwaltung und Bucket-Richtlinie (`modules/bucket`)

- `CreateBucket`, `GetBucketDetail`, `GetBucketDeleteInfo`, `DeleteBucket`, `GetBucketPolicy`, `PutBucketPolicy` und `CheckBucketAccess` stehen in `module.go`; die Arbeit erledigen `submodule_bucket_mng.go`, `submodule_bucket_detail.go`, `submodule_bucket_delete.go`, `submodule_bucket_edit_mng.go` und `submodule_bucket_policy.go`.
- **Zugriffsmodi** eines Buckets: `private` (keine Richtlinie), `public` schreibgeschützt (`GetObject`, `ListBucket`, `GetBucketLocation` für `*`) und `custom` (JSON). Es gibt keine ACL. Richtlinien werden inhaltlich verglichen (`samePolicy`), weil MinIO eine normalisierte Richtlinie zurückgibt. Bei echtem AWS gehen die Richtlinienanfragen an die Region des Buckets (`policyOptFns`); Block Public Access wird nur gelesen und als Warnung angezeigt (`S3E058`, wenn eine von ihm blockierte öffentliche Richtlinie gespeichert wird).
- Beim Erstellen eines Buckets kann der Zugriffsmodus im selben Aufruf gesetzt werden. Wurde der Bucket erstellt, die Richtlinie aber nicht gesetzt, bleibt der Bucket erhalten, `Result` bleibt true und eine Warnung wird zurückgegeben (`S3W011`, oder `S3W012` bei Block Public Access).
- **Badge**: Die Bucket-Liste zeigt den Richtlinienmodus jedes Buckets (`PolicyBadge`). `GetListBucket` füllt `PolicyMode` aus dem `AccessCache`, liest fehlende Werte parallel und cacht nur eindeutige Antworten (`isSurePolicyError`), sodass eine Zeitüberschreitung erneut versucht wird. Anonyme Verbindungen werden übersprungen.
- **Löschen**: Der Benutzer tippt den Bucket-Namen. Ein nicht leerer Bucket wird zuerst geleert (alle Versionen und Löschmarkierungen über den gemeinsamen `batchDeleter`), danach läuft `DeleteBucket` (Timeout 30 Minuten). Ein nicht leerer Bucket mit Object Lock wird abgelehnt, bevor ein Objekt gelöscht wird (`S3E063`). Es gibt kein Fortschrittsereignis und keine Abbrechen-Schaltfläche; das Schließen der App beendet den Vorgang stillschweigend. Der Menüeintrag „Löschen“ wird nur ausgeblendet, wenn sicher bekannt ist, dass dem Konto `s3:DeleteBucket` verweigert wird (`AccessDelete`).
- Anonyme Verbindungen können keine Buckets erstellen, ändern oder löschen (`S3E054`), aber die Detailleiste öffnen.

### 2.10 Automatisches Update (`modules/update`)

`update.Module` prüft die **GitHub Releases** von `TranMinhTruyen/s3-browser` auf eine neuere Version, lädt das NSIS-Installationsprogramm herunter und führt es aus. `UpdateHandler` stellt `GetUpdateState`, `CheckUpdate`, `DownloadUpdate` und `InstallUpdate` bereit.

- **Unterstützte Builds**: nur ein Windows-Build aus dem NSIS-Installationsprogramm (es schreibt `uninstall.exe` neben die exe; `installSupported`). Portable und entpackte Builds sowie andere Betriebssysteme werden nicht unterstützt, das Frontend blendet die Funktion aus (`supported=false`). Im Dev-Modus bleibt sie zum Testen eingeschaltet. Die Version stammt aus `build/config.yml` (in `main.go` eingebettet).
- **Kanäle**: Ein GitHub-Provider nur für stabile Releases und einer, der auch Vorabversionen einschließt; die Option `betaUpdate` wählt den Kanal (`SetBeta`). Bei aktivem Beta zählt nur eine neuere Vorabversion.
- **Prüfung**: `CheckUpdate` läuft auf Wunsch des Benutzers. Ist `autoUpdate` an, prüft eine Schleife 10 Sekunden nach dem Start und danach alle 6 Stunden (`checkInterval`), und ein neues Release wird selbstständig heruntergeladen; Fehler der Schleife werden nur geloggt.
- **Prüfsumme**: Das Release-Asset `checksums.txt` muss einen SHA-256 für das Installationsprogramm `S3Browser-<version>-windows-<arch>-installer.exe` liefern. Die Datei wird beim Herunterladen ins temporäre Verzeichnis gehasht und gelöscht, wenn der Hash nicht stimmt (`UPE004`). `InstallUpdate` prüft sie vor dem Start erneut, weil andere Programme ins temporäre Verzeichnis schreiben können. Downloads gehen nur an GitHub-Hosts.
- **Installation**: Das Installationsprogramm läuft still über `ShellExecute` (UAC-Abfrage, `/S /relaunch /D=<Installationsverzeichnis>`), danach beendet sich die App und das Installationsprogramm startet die neue Version. Lässt sich das Installationsprogramm nicht ausführen, läuft die App weiter (`UPE005`). Das heruntergeladene Installationsprogramm wird nach dem nächsten Start aufgeräumt.
- **Zustand**: `UpdateStateOutput` (`supported`, `state`, `currentVersion`, `version`, `releaseUrl`, `written`, `total`, `errorCode`, der `UPE...`-Code bei `state` = `error`). `state` ist `idle`, `checking`, `upToDate`, `available`, `downloading`, `ready` oder `error`. Jede Änderung und während des Downloads alle 200 ms wird mit dem Ereignis `update:state-changed` gesendet.
- **Meldungen**: `UPS001` (neueste Version), `UPE001` (Prüfung nicht möglich), `UPE002` (GitHub-Ratenbegrenzung), `UPE003` (Download nicht möglich), `UPE004` (Prüfsumme), `UPE005` (Installationsprogramm nicht ausführbar), `UPE006` (kein Installationsprogramm für diesen Rechner).

### 2.11 SQL-Modus: wie Go Rust aufruft (`modules/db` -> `s3b_db.dll`)

**Die gesamte Arbeit mit einer Datenbank, mit der sich der Benutzer verbindet, erledigt Rust**: Verbindung öffnen, SQL ausführen, Anweisungen aufteilen, Objektbaum, Paging, Werte umwandeln, Tabellenänderungen schreiben und abbrechen. Go ist nur die Brücke: Es prüft die Eingabe, sendet die Anfrage, wandelt Fehler in Meldungen um und gibt das Ergebnis weiter. Die eigene SQLite der App (Profile, Einstellungen) bleibt in Go.

```mermaid
flowchart LR
  ST["Stores (pages/sql, pages/erd)<br/>dbProfileStore, dbTreeStore,<br/>sqlTabStore, sqlHintStore, erdStore"] -->|callIPC| H[DbHandler]
  H --> M["modules/db<br/>profiles, connections, input checks"]
  M -->|"JSON, no cgo"| DB[["s3b_db.dll<br/>7 drivers"]]
  M -->|"JSON, no cgo"| FL[["s3b_file.dll<br/>query files"]]
  DB --> U[(user databases)]
```

- **Stores**: `dbProfileStore` (gespeicherte Profile und welche verbunden sind), `dbTreeStore` (Objektbaum und die im Baum geöffneten Datenbanken), `sqlTabStore` (SQL-Tabs, Tabellen-Tabs, Abfragedateien), `sqlHintStore` (Schema-Metadaten für die Editor-Vorschläge, einmal pro Profil und Datenbank geladen) und im ERD-Fenster `erdStore`. Sie rufen die Bindings von `DbHandler` über `callIPC` auf, daher weiß das Frontend nichts von Rust.
- **`modules/db`** (`Module`): Profile (`submodule_profile_mng.go`: Prüfung, nicht geheime Optionen als JSON, das Passwort wird wie bei S3-Profilen mit `KeyManager` verschlüsselt), Verbindungen (`submodule_conn_mng.go`), Abfragen (`submodule_query_mng.go`), die native Brücke (`submodule_native_mng.go`), Abfragedateien (`submodule_sql_file_mng.go`) und das ERD-Fenster (`submodule_erd_mng.go`).
- **Rust**: `s3b_db.dll` führt pro Verbindung einen Actor aus; `s3b_file.dll` liest, schreibt und prüft nur Abfragedateien (`.sql`, `.js`, `.mongodb`, `.redis`, `.txt`, inklusive Umwandlung der Kodierung) und braucht keine Verbindung.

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

**Laden der DLLs** (`internal/modules/db/native_windows.go`)

- Die App wird mit `CGO_ENABLED=0` gebaut. Go lädt jede DLL mit `golang.org/x/sys/windows`: `LoadLibraryEx(<exe-Ordner>\<Name>, LOAD_LIBRARY_SEARCH_APPLICATION_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32)`. Der Pfad ist absolut, daher kann kein Ordner im Suchpfad die DLL ersetzen.
- `s3b_db.dll` exportiert `s3b_init`, `s3b_call`, `s3b_cancel` und `s3b_free`; `s3b_init` läuft einmal nach dem Laden. `s3b_file.dll` exportiert nur `s3b_call` und `s3b_free` (ihre Arbeit ist synchron und nicht abbrechbar). Jeder Aufruf geht über `syscall.SyscallN`.
- Eine DLL wird vom ersten Aufruf geladen, der sie braucht (meist Connect oder die erste Abfragedatei), nicht beim App-Start. Ein fehlgeschlagenes Laden wird vom nächsten Aufruf wiederholt und als `DBE009` gemeldet. Auf anderen Betriebssystemen gibt `native_other.go` nur einen Fehler zurück.
- Beide DLLs sind mit `+crt-static` gelinkt (`rust/.cargo/config.toml`), brauchen also kein `VCRUNTIME140.dll`.

**FFI-Vertrag** (`rust/src/ffi.rs`; der mit `s3b_file.dll` gemeinsame Teil liegt im Crate `rust/crates/s3b_ffi`)

| Export | Signatur | Aufgabe |
|---|---|---|
| `s3b_init` | `() -> i32` | Erstellt die einzige tokio-Runtime und den TLS-Provider. |
| `s3b_call` | `(req_ptr, req_len, *out_ptr, *out_len) -> i32` | Eine JSON-Anfrage; blockiert, bis die JSON-Antwort fertig ist, und gibt einen Puffer zurück, der Rust gehört. |
| `s3b_cancel` | `(id: u64)` | Bittet darum, Anfrage `id` zu unterbrechen. |
| `s3b_free` | `(ptr, len)` | Gibt einen von `s3b_call` gelieferten Puffer frei. |

- Der Rückgabewert meldet nur einen fehlgeschlagenen Aufruf: `0` ok, `1` ungültiges Argument, `2` Initialisierung fehlgeschlagen, `-1` panic. Fehler der eigentlichen Arbeit (falsches SQL, geschlossene Verbindung ...) kommen im JSON zurück.
- Jeder Export ist in `catch_unwind` gekapselt und das Release-Profil behält `panic = "unwind"`, daher gelangt ein Rust-panic nie nach Go. Außerhalb von Tests werden `unwrap`/`expect` nicht verwendet.
- Speicher: Rust kopiert die Anfrage und hält nach der Rückkehr keinen Zeiger auf Go-Speicher. Go kopiert die Antwort und ruft immer `s3b_free` auf: Ein von Rust belegter Puffer wird nur von Rust freigegeben.

**Protokoll** (`rust/src/protocol/mod.rs`, JSON in camelCase)

```jsonc
// Anfrage: id ist pro Aufruf eindeutig (atomarer Zähler in Go) und zugleich der Schlüssel für s3b_cancel
{"id": 7, "method": "execute", "params": {"connId": 1, "sql": "select 1", "pageSize": 10000, "maxPageBytes": 16777216}}
// Erfolg
{"ok": true, "result": {...}}
// Fehler
{"ok": false, "error": {"code": "sqlError", "message": "no such table: t"}}
```

Methoden von `s3b_db.dll` (`route` in `dispatch.rs`) und die Treiber, die sie unterstützen. `open`, `close`, `execute` und `fetch` funktionieren mit jedem Treiber. Die übrigen Methoden passieren das Tor `Cmd::supported_by`: Es liest `Driver::METHODS` des Treibers der Verbindung und antwortet mit `invalidRequest` ("method not supported by driver"), bevor etwas den Actor erreicht.

| Methode | Aufgabe | Aufruf in Go | Treiber |
|---|---|---|---|
| `open` | Verbindet (TLS, Timeouts) und startet den Actor; liefert `connId`. | `ConnectDb`, `OpenDatabase`, erste Ausführung eines Tabs | alle 7 (`mysql` und `mariadb` teilen sich einen Treiber) |
| `close` | Schließt die Verbindung und ihre Cursor; eine unbekannte ID gilt als geschlossen. | `CloseDbTab`, `CloseDatabase`, `DisconnectDb` | alle |
| `execute` | Teilt SQL-, MongoDB- oder Redis-Befehle auf und führt sie aus; ein Ergebnis pro Anweisung, mit der ersten Seite. | `ExecuteSql` | alle |
| `fetch` | Nächste Seite eines Cursors. | `FetchRows` | alle |
| `schemaTree` | Objektbaum (Schemas, Tabellen, Views ...). | `GetSchemaTree` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB |
| `listDatabases` | Datenbanken auf dem Server. | `ListDatabases` | PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB, Redis |
| `tableInfo` | Spalten, Indizes, Constraints, Fremdschlüssel und DDL einer Tabelle. | `GetTableInfo` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server |
| `tableRows` | Erste Seite einer Tabelle (Tab Data). | `OpenTableRows` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB |
| `commit` | Wendet Einfügungen, Änderungen und Löschungen des Tabs Data an. | `CommitTableChanges` | SQLite, PostgreSQL, MySQL/MariaDB, SQL Server, MongoDB |
| `schemaMetadata` | Schemas, Tabellen, Spalten und Fremdschlüssel für Editor-Vorschläge und ERD (Redis: die Befehlsliste). | `GetSchemaMetadata` | alle |
| `createForeignKey` | Baut und führt `ALTER TABLE ... ADD FOREIGN KEY` aus (`dryRun` baut nur die Anweisung). | `CreateForeignKey` | PostgreSQL, MySQL/MariaDB, SQL Server |

- Fehlercodes sind stabil und werden von `errorCodeMessage` (`submodule_native_mng.go`) zugeordnet: `invalidRequest` `DBE001`, `openFailed` `DBE002`, `notADatabase` `DBE003`, `connNotFound` `DBE004`, `cursorNotFound` `DBE005`, `sqlError` `DBE006` (mit der Anweisung angezeigt, nicht als Toast), `tableNotFound` `DBE007`, `readOnly` `DBE023`, jeder andere Code `DBE008`. `cancelled` gibt still `Result=false` zurück. Ein fehlgeschlagenes Laden ist `DBE009`, ein Go-Timeout `DBE015`. Neue Codes brauchen Schlüssel in den 7 `ipcMessage.json`-Dateien.
- `s3b_file.dll` hat eigene Methoden (`readFile`, `writeFile`, `statFiles`) und eigene Fehlercodes (`fileNotFound`, `accessDenied`, `notAFile`, `fileTooLarge`, `ioError`), die in `submodule_sql_file_mng.go` zugeordnet werden.

**Innerhalb von Rust**: `ffi.rs` -> `dispatch.rs` -> `drivers/<db>/` (der Weg einer Anfrage ist in `rust/README.md` gezeichnet)

- `ffi::call` führt jede Anfrage mit `block_on` auf der einzigen Multi-Thread-Tokio-Runtime (`context.rs`) aus, direkt im aufrufenden Go-Thread, weil `s3b_call` für Go synchron ist. Zwei Ebenen `catch_unwind` machen aus einem Panic den Fehler `internal`.
- `dispatch` parst die Anfrage und leitet sie nach `method` weiter: `open` und `close` direkt, jeder andere Befehl über `ask`. Parse-Fehler wiederholen nie den fehlerhaften Wert, sodass ein Passwort nicht in eine Meldung gelangen kann.
- Jede Verbindung ist ein **Actor**: ein einzelner Tokio-Task, der die Verbindung allein besitzt. Die Schleife ist gemeinsam, `drivers::actor::run<D: Driver>` (Abbruch, Cursor, Laufzustand, Antwort), und jede Datenbank implementiert nur das Trait `Driver` in `drivers/<db>/actor.rs` (`execute`, `table_rows`, `schema_tree`, `table_info`, `list_databases`, `commit`, `schema_metadata`, `create_foreign_key`, `close`; eine Methode, die der Treiber nicht überschreibt, antwortet mit "unsupported"). Befehle (`Cmd::Execute`, `Fetch`, `TableRows`, `SchemaTree`, `TableInfo`, `ListDatabases`, `Commit`, `SchemaMetadata`, `CreateForeignKey`, `Close`) kommen über einen `mpsc`-Kanal an und werden über einen `oneshot`-Kanal beantwortet, daher ist um die Verbindung kein Lock nötig (wie eine Goroutine mit Channel in Go).
- `context.rs` hält die Globals: die Runtime, die Zuordnung `connId` -> Kanal und Treiber seines Actors sowie Anfrage-`id` -> ihre Verbindung und `CancelSignal`.
- Jede Datenbank nutzt ihren Treiber auf der niedrigsten Ebene, der die Zeilen mit vorab reservierter Kapazität direkt als JSON-Text schreibt:

| Datenbank | Rust-Treiber |
|---|---|
| SQLite | `libsqlite3-sys` (C-API, bundled); `sqlx` nur zum Öffnen der Verbindung |
| PostgreSQL | `tokio-postgres` |
| MySQL / MariaDB | `mysql_async` |
| SQL Server | `tiberius` |
| MongoDB | `mongodb` (rohes BSON, als kanonisches Extended JSON v2 geschrieben, damit Int32/Int64/Double/Date ihren Typ behalten) |
| Redis | `redis` |

**Go dekodiert die Ergebnisse nicht**

`callNativeRaw` prüft, dass die Antwort mit `{"ok":true,"result":` beginnt, und schneidet die Ergebnisbytes heraus, ohne sie zu parsen. `StatementResult`, `ExecuteSqlOutput` und `FetchRowsOutput` (`models/db`) behalten diese Bytes, und ihr `MarshalJSON` (`query_output_json.go`, Build-Tag `!wailsgen`) schreibt sie unverändert in die Wails-Antwort. Eine Seite mit 10.000 Zeilen wird also nie dekodiert und wieder kodiert. Der Binding-Generator gibt einen Typ mit `MarshalJSON` als `any` aus, deshalb werden die Bindings mit `-tags=wailsgen` erzeugt (Abschnitt 4). Kleine Ergebnisse (`open`, `schemaTree`, `tableInfo`, `commit`) werden normal mit `callNative[T]` dekodiert.

**Abbruch und Timeouts**

- Der Go-Kontext eines Aufrufs endet, wenn das Frontend ihn abbricht (`AbortController`), wenn die App beendet wird oder beim Timeout: 5 Minuten für `ExecuteSql`, `OpenTableRows` und `FetchRows` (`queryTimeout`), 30 Sekunden für Verbinden und Lesen der Metadaten (`metaTimeout`). `FetchRows` mit `All` hat weder Seitenlimit noch Timeout.
- Endet der Kontext, ruft eine Goroutine in `callNativeRaw` alle 100 ms `s3b_cancel(id)` auf, bis `s3b_call` zurückkehrt, denn der erste Abbruch kann ankommen, bevor Rust die Anfrage registriert hat.
- Rust setzt das `CancelSignal`, unterbricht die laufende Anweisung und antwortet mit `cancelled`. Go gibt still `Result=false` zurück, wenn das Frontend abgebrochen hat, und `DBE015` beim Timeout.

**Verbindungen, Paging und Commit**

- Pro Profil gibt es eine **Hauptverbindung** (`ConnectDb`) für den Objektbaum und die Tabelleninfos. Bei Engines mit mehreren Datenbanken (nicht SQLite) hat jede im Baum geöffnete Datenbank (`OpenDatabase`) eine eigene Verbindung, und **jeder SQL-Tab hat eine eigene Verbindung**, die beim ersten Ausführen in diesem Tab geöffnet wird. `CloseDbTab` schließt die Verbindung eines Tabs, `CloseDatabase` die Verbindungen einer Datenbank, `DisconnectDb` jede Verbindung des Profils, und `Close` (beim Beenden) schließt alle. Das Öffnen oder Schließen einer Datenbank sendet das Event `db:connection-changed` (Abschnitt 2.5).
- Ergebnisse kommen seitenweise: Die erste und jede weitere Seite enthalten höchstens 10.000 Zeilen oder 16 MiB (`pageSize`, `maxPageBytes`). Der Rest bleibt in einem Cursor auf der Rust-Seite (`cursorId`); das ganze Ergebnis wird nie in den Speicher gelesen.
- `commit` (`CommitTableChanges`) erhält die geänderten Zellen, neuen Zeilen und gelöschten Zeilen des Tabs Data; Rust baut die Anweisungen (`drivers/commit.rs`, `drivers/mongodb/commit.rs`) und führt sie in einer Transaktion aus. MongoDB nutzt eine Transaktion nur auf einem Replica Set oder mongos; ein Standalone-Server wendet die Änderungen einzeln an, hält beim ersten Fehler an und kann nicht zurückrollen (`CommitResult.transaction = false`). Eine schreibgeschützte SQLite-Verbindung antwortet mit `readOnly`.

**ERD-Fenster** (`/?window=erd`)

Das ERD ist ein eigenes rahmenloses Wails-Fenster (Name `erd`, höchstens eines), das dasselbe Frontend-Bundle mit der Query `?window=erd` lädt: `main.tsx` rendert dann `pages/erd/ErdApp` und stellt die S3/SQL-Tabs nicht wieder her, kann also `tabs.json` nicht überschreiben. `erdStore` hält die Diagramm-Tabs (eines pro Profil + Datenbank + Schema, mit Tabellen, Fremdschlüsseln und Positionen). Die Daten kommen aus `schemaMetadata` (`GetSchemaMetadata`), Fremdschlüssel werden mit `CreateForeignKey` angelegt (für SQLite nicht angeboten, da es keinen Fremdschlüssel zu einer bestehenden Tabelle hinzufügen kann), und das Layout berechnet `elkjs` in einem Web Worker (`utils/erdLayout.ts`), damit der UI-Thread nicht blockiert.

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

- **Warteschlange**: Ein neues Fenster hört bei der Anfrage noch nicht zu, daher legt `OpenErd` die Anfrage in `pending` ab, und die ERD-Seite ruft `TakeErdRequests` direkt nach dem Registrieren ihrer Listener auf (und erneut bei jedem `db:erd-requested`). Jedes Abholen leert die Warteschlange, sodass eine Anfrage nur einmal verarbeitet wird. Der **Server-Modus** funktioniert genauso: Er öffnet kein echtes Fenster, daher öffnen die E2E- und Screenshot-Skripte `/?window=erd` als zweite Seite im selben Browser-Kontext, und diese Seite holt die wartenden Anfragen mit `TakeErdRequests`.
- **Events zwischen den Fenstern**: `db:erd-requested` (Go an ERD, ohne Payload); `db:open-table` (ERD an Hauptfenster: Das Hauptfenster wechselt in den SQL-Modus und öffnet die Tabelle); `db:schema-changed` (ERD an Hauptfenster: Das Hauptfenster verwirft die Editor-Vorschläge dieses Profils und dieser Datenbank, damit sie neu geladen werden); `db:connection-changed` (Go an alle Fenster: Das ERD markiert die Tabs einer geschlossenen Verbindung als getrennt, aber weiter ansehbar, und das Hauptfenster zeigt eine vom ERD geöffnete Datenbank im Baum). `db:open-table` und `db:schema-changed` sendet das Frontend; Go registriert nur ihre Payload-Typen, damit die Bindings sie enthalten. Das ERD-Fenster übernimmt Theme, Oberflächengröße und Sprache außerdem über `setting:sync-requested` und `setting:applied` vom Hauptfenster.
- Das ERD-Fenster wird geschlossen, wenn das Hauptfenster schließt (`DbHandler.CloseErd`).

**Aktueller Stand**

- Rust hat Treiber für SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB und Redis, getestet mit echten Servern.
- Go öffnet jeden Provider: `sqlite` (eine Datei) und die Netzwerkdatenbanken `postgres`, `mysql`, `mariadb`, `sqlserver`, `mongodb`, `redis` (`profileParams` in `submodule_conn_mng.go`).
- Ein MongoDB-Ergebnis ist eine Spalte `document` mit kanonischem Extended JSON. Das Frontend zeigt sie als Grid, Tree oder JSON (`components/display/mongoView`).

**Eine Fähigkeit hinzufügen**

1. Rust: Parameter- und Ergebnistypen in `protocol`, dann die fünf Stellen aus `rust/README.md` ("Thêm một lệnh mới"): eine `Cmd`-Variante in `drivers/mod.rs` (mit `supported_by`), ein Feld in `Methods` und eine `Driver`-Methode in `drivers/actor.rs`, `METHODS` und die Überschreibung in jedem unterstützenden Treiber, ein Zweig in `dispatch::route`, ein Torfall in `rust/tests/unit/drivers/mod.rs`; `cargo test` ausführen.
2. Go: ein Parameter-Struct und ein Aufruf mit `callNative[T]` (kleines Ergebnis) oder `callNativeRaw` (Zeilen), neue Fehlercodes als `DBE...` mit Schlüsseln in 7 Sprachen, dann die Modulmethode, der Handler und neu erzeugte Bindings.
3. Die Arbeit nie als Abkürzung in Go erledigen: Go bleibt eine Brücke.

## 3. Frontend

### 3.1 Backend aufrufen: `callIPC`

Alle Backend-Aufrufe laufen über `callIPC` (`frontend/src/common/utils/ipcUtils.ts`), nie direkt über das Binding:

```ts
const body = await callIPC(GetListObject, [input], { scope: `${SCOPE}/load`, signal });
```

- Zeigt die Meldungen von `Output` als Toasts an (`showMessage`, standardmäßig an) über `ipcMessage:<module>.<CODE>`.
- Gibt bei Erfolg den `body` zurück, bei Fehler, Abbruch oder veraltetem Ergebnis `null`.
- `scope`: Ein neuerer Aufruf mit demselben Scope lässt das ältere Ergebnis verwerfen. `signal` (ein `AbortController`) bricht den Aufruf ab, was auch den Go-Kontext abbricht.
- Bindings werden aus `@wails/...` importiert (`frontend/bindings`, generiert).

### 3.2 Stores

Stores werden mit `createAppStore(creator, name)` erstellt (zustand + immer + devtools in Dev; in Dev sind sie auch unter `window.__stores` verfügbar).

- Jeder Store hat `State`, `Action` und eine Konstante `SCOPE`; jedes `set` ist benannt: ``set(update, undefined, `${SCOPE}/actionName`)``.
- `reset()` ruft `invalidateLoads(SCOPE)` auf, damit laufende Ergebnisse dieses Stores verworfen werden.
- Schmale Selektoren oder `useShallow` verwenden; nie ein ganzes Objekt auswählen.

### 3.3 Modale Fenster

Modale Fenster sind NiceModal-Komponenten, die mit `createMantineModal` (`common/utils/modalUtils.ts`) umhüllt sind; der z-index wird von `modalStackStore` verwaltet. Schwere Modale werden bei Bedarf in `components/modals/lazyModals.ts` geladen (`showConnectModal`, `showHistoryModal`, `showSettingModal`) und bleiben so außerhalb des Hauptbundles. Statt roher Mantine-Komponenten die Wrapper in `components/buttons|inputs|modals` verwenden. Fußzeile eines Modals: Abbrechen links, Aktionen rechts (`<Group justify="space-between" wrap="nowrap">`); der Hauptinhalt kommt in `<Paper withBorder>`.

### 3.4 i18n

`locales/i18n.ts` unterstützt **7 Sprachen**: `en`, `vi`, `ja`, `zh-CN`, `zh-TW`, `ru`, `de` (`LANGUAGES` und die Eigenbezeichnungen `LANGUAGE_LABELS` stehen in `common/cnst/settingConst.ts`). Nur `en` wird statisch importiert; die anderen werden mit einem dynamischen `import()` (`RESOURCE_LOADERS`) über `loadLanguage` vor `changeLanguage` geladen. Jede Sprache hat eine `resource.ts`, die pro Komponente/Seite einen Namespace registriert (`locales/<lang>/components|pages|messages`). Keine fest codierten UI-Texte: Schlüssel in **alle sieben** Sprachen eintragen (dieselben Schlüssel und `{{x}}`-Platzhalter wie in `en`) und neue Namespaces in allen sieben `resource.ts` registrieren. Die CJK-Sprachen erhalten in `getFontFamily` eigene Schriftart-Fallbacks.

### 3.5 Ereignisse

Backend-Ereignisse werden mit `Events.On(name, handler)` aus `@wailsio/runtime` innerhalb von `useEffect` empfangen, und die zurückgegebene Abmeldefunktion wird beim Aufräumen aufgerufen (siehe `UploaderWindow`, `DownloaderWindow`, `useFilesDroppedUpload`, `useAppUpdate`).

### 3.6 Listen und Performance

Große Listen (Objekte, Buckets, Uploader, Verlauf, Dateilisten) werden mit `@tanstack/react-virtual` virtualisiert. Objektlisten werden per Cursor seitenweise geladen (`useObjectPaging`, erste Seite `FIRST_PAGE_SIZE = 200`, weitere Seiten `NEXT_PAGE_SIZE = 1000`). Listeneinträge sind `memo`; jede Funktion in einer Komponente ist in `useCallback` verpackt; Handler heißen `on<Event><Target>` (`onClickConnect`).

### 3.7 Layout und Tabs

`App.tsx` -> `MainLayout` (Moduswechsel, Uploader-/Downloader-Fenster) -> `S3Workspace` oder `SqlWorkspace` (lazy in `MainLayout`, beim ersten Besuch des Modus geladen; jeder hat eigene Navigationsleiste und Tab-Seite) -> `S3TabPage` (statisch von `S3Workspace` importiert, `pages/s3/S3TabPage.tsx`). `S3TabPage` enthält die Tab-Leiste (`TabStrip` und `SortableTab` in `components/tabs`, Drag-and-drop mit dnd-kit, Umsortieren per Tastatur mit Strg+Umschalt+Links/Rechts) und rendert `TabDetail`, das `pages/s3/bucket` (`BucketListView`, `BucketItem`) oder `pages/s3/object` (`ObjectListView`, `ObjectItem`) zeigt. Gemeinsame Teile liegen in `pages/s3/components` (`BucketDetailDrawer`, `ObjectDetailDrawer`, `TabActionBar`, `TabBreadcrumb`). Jeder Modus hat einen eigenen Ordner `pages/<mode>` (`s3`, `sql`) mit Unterordnern wie `stores`, `hooks`, `utils`, `modals`, `navbar`, `components` und `transfer`. Der S3-Zustand liegt in `pages/s3/stores` (`profileStore`, `tabListStore`, `uploaderStore`, `downloaderStore`, `masterDataStore`); app-weiter Zustand liegt in `common/stores` (`settingStore`, `updateStore`).

**Gemerkte Tabs**: `useTabPersistence` (in `App.tsx` aufgerufen) speichert Reihenfolge, aktiven Tab und Profil jedes Tabs über `SaveTabState` in `tabs.json`, 500 ms nachdem sie sich nicht mehr ändern, sowie bei `pagehide`. Beim Start lädt `restoreTabsFromDisk` (`pages/s3/utils/tabPersistence.ts`) sie mit `GetTabState`. Schlägt das Laden fehl, ist das Speichern für die Sitzung deaktiviert, damit `tabs.json` nie überschrieben wird. Ein Tab, dessen Profil gelöscht wurde, behält seinen Platz, verliert aber das Profil (`normalizeTabProfiles`).

### 3.8 SQL-Modus

`SqlWorkspace` (`pages/sql`) besteht aus der Profil-Navigationsleiste mit dem Objektbaum (`dbTreeStore`) und `SqlTabPage` mit den SQL-Tabs (`sqlTabStore`): ein CodeMirror-Editor, Run (Strg+E) und Cancel, Find/Replace und der Ergebnisbereich (ein Tab pro SELECT plus Messages, Zeilen im virtualisierten `DataGrid`). `useSqlRunner` ruft `ExecuteSql` auf, lädt beim Scrollen die nächsten Seiten mit `FetchRows` und ruft `CloseDbTab` auf, wenn ein Tab geschlossen wird oder sein Profil wechselt. Beim Öffnen einer Tabelle werden ihre Struktur und ihre Daten angezeigt (`useTableRows`, `OpenTableRows`). Die Profile liegen in `dbProfileStore` (`sqlite`, `postgres`, `mysql`, `mariadb`, `sqlserver`, `mongodb`, `redis`). MongoDB-Ergebnisse und Tabellendaten nutzen `MongoDocumentView`: Grid (Standard), Tree und JSON; Grid und Tree sind im Tab Data bearbeitbar, JSON und SQL-Ergebnisse nur lesbar.

### 3.9 Einstellungen, Design und Updates

`main.tsx` wartet vor dem Rendern auf `loadStartupData()` (lädt Einstellungen und `restoreTabsFromDisk()` parallel), sodass Design, Schriftart, Sprache und gespeicherte Tabs zuerst bereitstehen (bei Fehlern Standardwerte). `settingStore` hält `saved` (Datei), `applied` (aktuelle Sitzung, durch Apply geändert) und `draft` (Formular, live als Vorschau); das Schließen des Modals setzt auf `applied` zurück. `applySettings` setzt das Mantine-Farbschema (`settingColorSchemeManager` im Speicher, kein localStorage), die Variable `--mantine-font-family` und die i18n-Sprache.

`AppUpdateToast` bindet `useAppUpdate` einmal ein: Es lädt den Zustand mit `GetUpdateState`, übernimmt `update:state-changed` in `updateStore` und hält einen einzigen Toast auf dem aktuellen Stand (neue Version mit Download-Schaltfläche bei ausgeschaltetem automatischem Update, Download-Fortschritt, bereit zur Installation). Ist `supported` false, wird nichts angezeigt.

Farben: `var(--mantine-color-*)` und `light-dark(<light>, <dark>)` verwenden, nie fest codierte Hex-/RGB-Werte (außer als Daten gespeicherte Farben, etwa die Profilfarbe).

## 4. Bindings und Befehle

Die Wails-Bindings werden aus den Go-Handlern generiert; nach jeder Änderung einer Handler-Signatur oder eines Modells neu erzeugen:

```
go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts
```

Das Tag `wailsgen` ist Pflicht (Abschnitt 2.11). Die Windows-Build-Tasks bauen zuerst die Rust-Bibliothek (`common:build:dll`: `cargo build --release --target x86_64-pc-windows-msvc` in `rust/`) und kopieren dann `s3b_db.dll` und `s3b_file.dll` neben die exe (`common:copy:dll`). `dev`, `build`, `package` und `build:portable` erledigen das selbst, und das NSIS-Installationsprogramm sowie der portable Ordner enthalten die DLL. Beenden Sie die laufende App vor dem Build, sonst kann die DLL nicht ersetzt werden.

| Aufgabe | Befehl (im Repo-Stammverzeichnis ausführen, sofern nicht anders angegeben) |
|---|---|
| Entwicklung | `go tool wails3 task dev` |
| Build | `go tool wails3 task build` |
| Paket (Installationsprogramm) | `go tool wails3 task package` |
| Portabel (Windows) | `go tool wails3 task build:portable WEBVIEW2_DIR=<WebView2-Fixed-Version-Ordner>` |
| Go-Prüfung | `go build ./...`, `go vet ./...`, `go tool golangci-lint run ./...` |
| sqlc | `go tool sqlc generate` |
| Rust-Prüfung (`rust/`) | `cargo fmt --check`, `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings` |
| Rust-Tests (`rust/`) | `cargo test`; Tests, die einen Datenbankserver brauchen, nutzen `test-env/docker-compose.yml` und werden ohne ihn übersprungen (`S3B_REQUIRE_DB=1` macht aus dem Überspringen einen Fehler) |
| FE-Typprüfung (`frontend/`) | `node_modules/.bin/tsc --noEmit` (`tsc.exe` unter Windows) |
| FE lint / format | `npx oxlint <paths>`, `node_modules/.bin/biome check --write <paths>` |
| FE-Tests | `bun run test` (vitest); Tests liegen in `frontend/src/test/` und spiegeln `src/` |
| E2E-Tests (`frontend/`) | `bun run e2e:build`, dann `bun run e2e` (Playwright, nur lokal): die echte App im Servermodus samt DLL wird nach `frontend/e2e/.run/` kopiert; Specs in `frontend/e2e/`; S3-Specs brauchen `E2E_S3_ENDPOINT`, `E2E_S3_ACCESS_KEY`, `E2E_S3_SECRET_KEY` und werden ohne sie übersprungen; jede Warnung oder jeder Fehler in der Konsole lässt den Test fehlschlagen |
| PDF des Benutzerhandbuchs | `bun run --cwd docs build:pdf` (oder `go tool wails3 task docs:pdf`) |

Die Go-Werkzeuge (wails3, sqlc, golangci-lint) sind im Block `tool (...)` der `go.mod` deklariert, eine separate Installation ist daher nicht nötig. Rust braucht die stable-Toolchain mit dem Ziel `x86_64-pc-windows-msvc` und die Visual Studio Build Tools (C++-Workload); `setup/setup-project.sh` installiert sie. Go hat keine eingecheckten Unit-Tests, die Rust-Tests sind eingecheckt (`rust/tests/`), und das Frontend verlangt pro geänderter Datei mindestens 95 % Branch- und Zeilenabdeckung.
