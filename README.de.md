# S3Browser

[English](README.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Русский](README.ru.md) | **Deutsch**

![Version](https://img.shields.io/github/v/release/TranMinhTruyen/s3-browser?include_prereleases&label=version)
![License](https://img.shields.io/badge/license-MIT-green)
![Platform](https://img.shields.io/badge/platform-Windows-lightgrey)

S3Browser ist eine Desktop-Anwendung auf Basis von **Wails v3** (Go-Backend, React + TypeScript-Frontend) zum Durchsuchen und Verwalten von Buckets und Objekten auf **AWS S3** und S3-kompatiblen Servern wie **MinIO**.

> Diese Übersetzung wurde noch nicht von einem Muttersprachler geprüft.

![Hauptfenster](docs/user-guide/de/images/01-main-window.png)

## Funktionen

- Verbindungsprofile speichern (Geheimnisse werden verschlüsselt abgelegt) und sich gleichzeitig mit mehreren Konten verbinden, ein Tab pro Verbindung. Tabs lassen sich per Drag-and-drop umsortieren und werden zwischen den Sitzungen gespeichert.
- Ein Verbindungsprofil in eine JSON-Datei exportieren und auf einem anderen Computer importieren. Geheimnisse sind optional; wenn sie enthalten sind, werden sie mit einem von Ihnen gewählten Passwort verschlüsselt.
- Es können bis zu 100 Verbindungs-Tabs gleichzeitig geöffnet sein.
- AWS S3 und MinIO (eigener Endpunkt, Region, Path style) mit vielen Authentifizierungsmethoden: Zugriffsschlüssel, AWS-CLI-Profil, Rolle übernehmen (mit MFA), AWS SSO, Standardkette für Anmeldedaten, anonym, MinIO STS, LDAP, OpenID Connect (OIDC) und TLS-Clientzertifikat. Für MinIO-Server mit selbstsigniertem Zertifikat kann eine zusätzliche CA-Zertifikatsdatei angegeben werden.
- Buckets, Ordner und Objekte in seitenweise geladenen, virtualisierten Listen durchsuchen; Buckets und Objekte suchen.
- Details eines Buckets (Region, ARN, Richtlinie, Öffentlichen Zugriff blockieren, Versionierung, Verschlüsselung, Objektsperre, Tags) und eines Objekts ansehen.
- Buckets mit einer Berechtigung erstellen (privat, öffentlich nur lesend oder eine benutzerdefinierte JSON-Richtlinie), die Berechtigung später ändern und Buckets löschen (einschließlich ihrer Objekte und Versionen). Ein Badge an jedem Bucket zeigt seinen Richtlinientyp.
- Dateien und Ordner über einen Dialog oder per Drag-and-drop hochladen, mit Grenzen und einem Live-Fortschrittsfenster.
- Ein oder mehrere Objekte mit parallelen Bereichs-Downloads herunterladen, mit Fortschrittsfenster, Abbruch und einem dauerhaft gespeicherten Download-Verlauf.
- Objekte und Ordner löschen (mit Bestätigung).
- **SQL-Modus** (Umschalter S3 / SQL in der Titelleiste): Verbindung zu SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB und Redis, mit mehreren gespeicherten Verbindungsprofilen. Bei Netzwerkdatenbanken kann der SSL-Modus Deaktivieren, Erlauben, Bevorzugen, Erforderlich, CA prüfen oder Vollständig prüfen sein. Datenbanken, Tabellen, Ansichten, Indizes und Trigger (bei MongoDB Collections) im Objektbaum durchsuchen sowie Struktur und Daten einer Tabelle anzeigen.
- Abfragen in mehreren Tabs ausführen (laufende Abfrage abbrechen, große Ergebnisse seitenweise ansehen). Der Editor formatiert SQL, bietet Suchen und Ersetzen, schlägt Tabellen, Spalten und Schlüsselwörter der verbundenen Datenbank vor und versteht MongoDB-Befehle im mongosh-Stil sowie Redis-Befehle. Abfragedateien (`.sql`, `.js`, `.mongodb`, `.redis`, `.txt`) öffnen und speichern, auch per Drag and Drop ins Fenster.
- Tabellendaten im Raster bearbeiten und bei SQL-Datenbanken und MongoDB mit Commit (oder Rollback) übernehmen; die Schreibschutz-Option lässt eine SQLite-Datei unverändert. ERD anzeigen öffnet ein Schemadiagramm in einem eigenen Fenster (nur SQL-Datenbanken, nicht MongoDB und Redis), und Neuer Fremdschlüssel legt Fremdschlüssel direkt im Diagramm an (nicht für SQLite).
- SQL-Modus: Ein Datenbankprofil in eine JSON-Datei exportieren und auf einem anderen Computer importieren; das gespeicherte Passwort ist optional und wird mit einem von Ihnen gewählten Passwort verschlüsselt.
- SQL-Modus: Verbindung zu Servern ohne Passwort; nach der ersten erfolgreichen Verbindung werden Sie nicht erneut gefragt.
- SQL-Modus: Schriftgröße im Editor ändern (Feld in der Symbolleiste, Ctrl+`+` / Ctrl+`-` / Ctrl+0 oder Ctrl+Mausrad); Ctrl+Space zeigt die Vorschlagsliste.
- SQL-Modus: Alle MongoDB-Dokumente in der Raster- und Baumansicht erweitern oder reduzieren.
- Einstellungsdialog: Design (hell / dunkel / Systemvorgabe), Schriftart, Oberflächengröße (klein / mittel / groß), Sprache und Start mit Windows; gespeichert in `settings.json` und geladen, bevor die Oberfläche erscheint.
- Oberfläche auf Englisch, Vietnamesisch, Japanisch, Vereinfachtem Chinesisch, Traditionellem Chinesisch, Russisch und Deutsch.
- Automatische Updates über GitHub Releases (installierte Windows-Version), mit optionalem Beta-Kanal.
- Portable Version, die ohne Installation läuft.

| Objekte | Upload |
| --- | --- |
| ![Objektliste](docs/user-guide/de/images/08-object-list.png) | ![Upload](docs/user-guide/de/images/13-upload-modal.png) |

| Bucket mit einer Berechtigung erstellen | Bucket-Details |
| --- | --- |
| ![Bucket erstellen](docs/user-guide/de/images/31-bucket-create.png) | ![Bucket-Details](docs/user-guide/de/images/30-bucket-detail.png) |

| SQL-Arbeitsbereich | ER-Diagramm |
| --- | --- |
| ![SQL-Arbeitsbereich](docs/user-guide/de/images/sql-workspace.png) | ![ER-Diagramm](docs/user-guide/de/images/sql-erd.png) |

## Systemanforderungen

- Windows 10/11 (x64) mit der [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Die portable Version bringt ihr eigenes WebView2 mit.

## Installation

Laden Sie das Installationsprogramm von der Seite [GitHub Releases](https://github.com/TranMinhTruyen/s3-browser/releases) herunter:

- **Latest**-Release: die stabile Version, gebaut aus `master`.
- **Pre-release**: die Beta-Version, gebaut aus `staging`.

Führen Sie `S3Browser-<version>-windows-amd64-installer.exe` aus und folgen Sie den Schritten. Jedes Release enthält außerdem `checksums.txt` (SHA-256) zur Überprüfung des Downloads. Die installierte Anwendung sucht selbst nach Updates und kann in den Einstellungen auf den Beta-Kanal umgestellt werden.

Die portable Version wird nicht veröffentlicht: Bauen Sie sie aus dem Quellcode (siehe [Aus dem Quellcode bauen](#aus-dem-quellcode-bauen)).

- **Installationsprogramm (NSIS)**: `go tool wails3 task package` erstellt `build/bin/S3Browser-amd64-installer.exe`.
- **Portabel**: `go tool wails3 task build:portable WEBVIEW2_DIR=<folder>` erstellt den Ordner `build/bin/S3Browser-portable` mit `S3Browser.exe`, `data/` und `webview2/`. Kopieren Sie den Ordner an einen beliebigen Ort und führen Sie `S3Browser.exe` aus. Alle Daten bleiben in `data/` neben der exe, und es wird die WebView2-Fixed-Version-Laufzeit in `webview2/` verwendet. Verschieben Sie diese Ordner nicht von der exe weg. Die portable Version aktualisiert sich nicht selbst.

## Aus dem Quellcode bauen

Voraussetzungen:

- [Go](https://go.dev/dl/) 1.27 oder neuer (siehe `go.mod`). Wails, sqlc und golangci-lint sind in `go.mod` als Go-Tools deklariert, dafür ist also nichts weiter zu installieren.
- [bun](https://bun.sh/) für das Frontend.
- [Rust](https://rustup.rs/) stable mit dem Ziel `x86_64-pc-windows-msvc` und die [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) (C++-Workload), um die native Datenbankbibliothek `s3b_db.dll` zu bauen. `setup/setup-project.sh` installiert sie zusammen mit Go und bun; auf einem neuen Rechner installiert es außerdem Docker Desktop, Chromium für Playwright und die Pakete von frontend und docs, baut die App und den Server-Build für E2E und startet die Testumgebung (`test-env/docker-compose.yml`). Einzelne Schritte lassen sich mit `SETUP_E2E=0`, `SETUP_TEST_ENV=0`, `SETUP_GRAPHIFY=0` abschalten.
- [NSIS](https://nsis.sourceforge.io/) (`makensis`), um das Installationsprogramm zu bauen.
- Die WebView2 Fixed Version (entpacktes CAB von Microsoft), um das portable Paket zu bauen.
- [Node.js](https://nodejs.org/) nur zum Erzeugen der Dokumentation.

Befehle, sofern nicht anders angegeben im Repo-Stammverzeichnis auszuführen:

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

Lint und Tests (in `frontend/` ausführen; unter Windows `.exe` verwenden, zum Beispiel `node_modules/.bin/biome.exe`):

```bash
node_modules/.bin/biome check src
npx oxlint src
node_modules/.bin/tsc --noEmit
node_modules/.bin/vitest run
```

Backend (im Projektstamm):

```bash
go build ./...
go vet ./...
go tool golangci-lint run ./...
```

Native Bibliothek (in `rust/`):

```bash
cargo fmt --check
cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings
cargo test
```

End-to-End-Tests (Playwright, in `frontend/`, nur lokal, nicht in der CI): Sie steuern die echte App im Servermodus (Go-Backend und `s3b_db.dll`) mit Chromium. Jeder Lauf kopiert die App nach `frontend/e2e/.run/`, eigene Profile und Einstellungen bleiben also unberührt. Die SQL- und Einstellungstests brauchen nichts weiter; die S3-Tests brauchen einen S3/MinIO-Server (zum Beispiel `test-env/docker-compose.yml`) und werden übersprungen, wenn die Variablen `E2E_S3_*` nicht gesetzt sind. Eine Warnung oder ein Fehler in der Browserkonsole lässt den Test fehlschlagen. HTML-Bericht und Traces fehlgeschlagener Tests liegen in `frontend/e2e/.run/`.

```bash
bun run e2e:build
E2E_S3_ENDPOINT=http://localhost:10010 E2E_S3_ACCESS_KEY=<access key> E2E_S3_SECRET_KEY=<secret key> bun run e2e
```

Die PDFs des Benutzerhandbuchs erzeugen (eines pro Sprache mit einer `user-guide.md`):

```bash
bun install --cwd docs
(cd docs && bunx playwright install chromium)
bun run --cwd docs build:pdf
```

## Projektstruktur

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

- Architektur: [docs/ARCHITECTURE.de.md](docs/ARCHITECTURE.de.md) (Abschnitt 2.11 erklärt, wie Go die Rust-Bibliothek aufruft)
- Benutzerhandbuch (PDF): [docs/user-guide/de/S3Browser-user-guide.de.pdf](docs/user-guide/de/S3Browser-user-guide.de.pdf), Quelle [user-guide.md](docs/user-guide/de/user-guide.md)
- [Änderungsprotokoll](CHANGELOG.md) (auf Englisch)

## Mitwirken

Eröffnen Sie ein Issue, um einen Fehler oder eine Idee zu besprechen, und senden Sie dann einen Pull Request. Führen Sie vor dem Senden die oben genannten Lint- und Test-Befehle aus und stellen Sie sicher, dass sie erfolgreich sind. Verwenden Sie für Commit-Nachrichten [Conventional Commits](https://www.conventionalcommits.org/) (zum Beispiel `feat(bucket): add object search`). Die Code-Konventionen finden Sie in [CLAUDE.md](CLAUDE.md).

## Lizenz

[MIT](LICENSE) (c) 2026 minh-truyen
