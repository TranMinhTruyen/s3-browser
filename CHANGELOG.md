# Changelog

**English** | [Tiếng Việt](CHANGELOG.vi.md) | [日本語](CHANGELOG.ja.md) | [简体中文](CHANGELOG.zh-CN.md) | [繁體中文](CHANGELOG.zh-TW.md) | [Русский](CHANGELOG.ru.md) | [Deutsch](CHANGELOG.de.md)

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.1.0-beta.20] - 2026-12-02

### Added

- The **Data** tab of a table can now be edited in place: change cells (or **Set NULL**), **Add row**, **Delete row** / **Restore row**, and **Rollback** to drop every pending change. Changed, new and deleted rows are marked, and **Changed rows** counts them. Saving to the database (**Commit**) is not supported yet, so the button stays disabled. Closing a table tab, or disconnecting or deleting a profile, asks for confirmation while changes are pending.
- **Fit columns to data**, **Copy** and **Copy with column names** in the Data grid and the SQL result grids.
- **Fetch all data** in the Data tab reads every remaining row in one go; untick it to stop. **Loaded rows** shows how many rows are loaded, and **Refresh** reloads the first page (unticking Fetch all data).
- **PostgreSQL** profiles now connect for real: host, port, an optional sign-in database (empty means `postgres`), user and TLS mode with an optional CA file. The object tree, the table structure and the data come from the server; the sample data is gone.
- The tree of a PostgreSQL profile lists every database on the server (templates and databases that do not accept connections are hidden). Double click or **Open database** opens a database with its own connection and loads its schemas; **Close database** closes it again. An error opening one database does not disconnect the profile.
- The SQL tab toolbar has a database picker. SQL tabs and table tabs run on the database of the tab, and the workspace remembers it.
- **Open**, **Save** and **Save as** for `.sql` files in SQL tabs (**Ctrl+O**, **Ctrl+S**, **Ctrl+Shift+S**). Each file opens in its own tab named after the file; files over 10 MB are refused, and a file that is already open is switched to. In SQL mode, dropping `.sql` files anywhere in the window opens them too; other files are skipped.
- The encoding of a file is detected (UTF-8 with or without BOM, UTF-16, Shift_JIS, EUC-JP, GBK, Big5, windows-1252, windows-1258) and shown on the tab. **Reopen with encoding** and **Save with encoding** change it, and the choice is remembered per file. A character that cannot be saved in the file's encoding is never dropped: the app offers to save a new UTF-8 file instead.
- Tabs with unsaved file changes are marked, and closing one asks **Save** / **Don't save** / Cancel. Saving checks whether another program changed or deleted the file and asks before overwriting. Opened files are kept in the workspace; if a file no longer exists at startup, its tab keeps the last content.

### Changed

- The installer and the portable build also include `s3b_file.dll`, the native library that reads and writes `.sql` files.

### Fixed

- Secret keys, database passwords and other values passed to the backend were written to the console and `app.log`. Call arguments and results are no longer logged.
- Opening two tables at the same time could cancel one of them with a "request cancelled" message.

### Known issues

- Table edits cannot be saved yet (Commit is disabled).
- MySQL, MariaDB, SQL Server, MongoDB and Redis are not connected to the interface yet.
- The new translations (Vietnamese, Japanese, Simplified and Traditional Chinese, Russian, German) have not been reviewed by native speakers.

## [1.1.0-beta.19] - 2026-11-22

### Added

- SQL mode now works with **SQLite** files: database profiles (SQLite and PostgreSQL) are saved in the app database and kept after restart; for SQLite pick the `.db` file with a file dialog and optionally open it **read-only**. **Connect** opens the real file (an error is shown if the file is missing or is not a SQLite database).
- **Ctrl+E** and the Run SQL button now run the SQL for real (the selection, or everything): several statements separated by `;` run one after another and stop at the first error, with autocommit. A **Cancel execution** button stops a running statement. Each statement gets its own **Result 1, 2…** tab and a **Messages** tab shows the statements, rows affected, time and errors. Result rows load page by page (10,000 rows per page) while you scroll; a statement runs for at most 5 minutes.
- The profile card of a connected profile has an **object tree** (SQLite: Tables, Views, Indexes, Triggers; PostgreSQL: database, schema, then the same groups, still with sample data). Click selects; double click on a table opens a **table structure tab** with Data, Column, Index, Constraint, FK and Source sub-tabs (the Data grid loads more rows as you scroll). **Refresh** in the profile's right-click menu reloads the tree.
- Auto-complete in the SQL tabs of a SQLite profile now suggests the table and view names of the tree.

### Changed

- The installer and the portable build now include the native database library `s3b_db.dll` next to the app.
- Internally the database engine library also supports MySQL, MariaDB, PostgreSQL, SQL Server, MongoDB and Redis (not connected to the interface yet).

### Known issues

- PostgreSQL profiles can be created and saved, but Connect, the object tree and the data are still sample data.
- The new SQL mode translations (Vietnamese, Japanese, Simplified and Traditional Chinese, Russian, German) have not been reviewed by native speakers.
- Windows only.

## [1.1.0-beta.18] - 2026-11-16

### Added

- SQL mode (interface preview): a new **S3 / SQL** switch in the title bar changes the whole app between the S3 browser and a SQL workspace with the same layout, profile list and tabs. Switching keeps the state of both modes. There is no database backend yet, so profiles are kept in memory only (a few sample profiles are included) and Connect, Import, Export and Execute only show a message.
- Create and edit database profiles (PostgreSQL and SQLite) in a dialog that looks like the S3 connection dialog.
- SQL tabs with a code editor: syntax highlighting, line numbers, auto-complete for SQL keywords and sample tables and columns (Ctrl+Space), and each tab has its own profile. The editor follows the light/dark theme and the font setting.
- **Ctrl+Q** formats the SQL (the whole text, or only the selection). **Ctrl+F** opens a Find and replace box with Match case, Match whole word and regular expression options, Find, Replace and Replace all. **Ctrl+E** and the Execute button show the SQL that would run (the selection, or everything).
- Interface size in Settings: choose small, medium or large with a slider; the whole app, including the Downloader and Uploader windows, scales at once and the choice is saved with the other settings.

### Known issues

- The SQL mode translations (Vietnamese, Japanese, Simplified and Traditional Chinese, Russian, German) have not been reviewed by native speakers.

## [1.0.1] - 2026-11-10

### Changed

- Updated dependencies, including the AWS SDK for Go, the Go `x` packages, Mantine 9.8 and i18next 27.1.

### Fixed

- File sizes are now labelled KiB / MiB / GiB, matching the units of 1,024 they are computed in. The size limit for importing a profile file is shown as 1 MiB.
- A public read-only bucket policy whose statements are in a different order is now shown as Public instead of Custom.
- The bucket details drawer shows the new permission right after the bucket policy is saved.
- **Apply** in Settings now also applies launch on Windows startup. Cancel after **Apply** does not undo it.
- Settings cannot be changed while **Apply** is running, and the export profile dialog cannot be closed while the file is being exported.
- Switching the beta channel during an update check no longer shows the result of the previous channel; the check runs again on the new channel.
- Deleting a bucket stops with an error instead of looping when the server returns an invalid version list, shows a clear message when the bucket is still not empty, and no longer counts deleted objects twice.
- The connection dialog now rejects the same OpenID Connect issuer URLs as the backend (for example `http://127.1`).

## [1.0.1-beta.17] - 2026-11-10

### Fixed

- File sizes are now labelled KiB / MiB / GiB, matching the units of 1,024 they are computed in. The size limit for importing a profile file is shown as 1 MiB.
- A public read-only bucket policy whose statements are in a different order is now shown as Public instead of Custom.
- The bucket details drawer shows the new permission right after the bucket policy is saved.
- **Apply** in Settings now also applies launch on Windows startup. Cancel after **Apply** does not undo it.
- Settings cannot be changed while **Apply** is running, and the export profile dialog cannot be closed while the file is being exported.
- Switching the beta channel during an update check no longer shows the result of the previous channel; the check runs again on the new channel.
- Deleting a bucket stops with an error instead of looping when the server returns an invalid version list, shows a clear message when the bucket is still not empty, and no longer counts deleted objects twice.
- The connection dialog now rejects the same OpenID Connect issuer URLs as the backend (for example `http://127.1`).

## [1.0.0] - 2026-11-09

### Added

- Settings dialog (button left of Download history): theme (light / dark / follow system), font (Nunito, System UI, Segoe UI, Arial, Roboto, Be Vietnam Pro, Verdana, Meiryo UI, Monospace, JetBrains Mono), language and launch on Windows startup (installed Windows build only).
- Settings are saved in `settings.json` next to `data.db` and loaded before the UI appears, so the language is now remembered.
- Changes are previewed immediately. **Apply** keeps them until the app closes, **Save** writes them to the file, **Reset to default** restores the defaults in the form.
- Dark theme.
- Bundled JetBrains Mono, Roboto and Be Vietnam Pro fonts.
- Drag and drop to reorder tabs. The app remembers the number, order and profile of the open tabs when it is closed.
- Several authentication methods per connection profile, chosen in the connection dialog:
  - AWS S3: access key (with an optional session token), AWS CLI profile, assume role (with optional MFA), AWS SSO, default chain, and anonymous access to the buckets you enter.
  - MinIO: access key, MinIO STS, LDAP / Active Directory, OpenID Connect (sign in with the system browser, authorization code with PKCE), TLS client certificate (mTLS) and anonymous access.
  - Optional CA file for MinIO servers whose certificate comes from a private certificate authority.
  - Temporary credentials are refreshed automatically before they expire, and a warning appears when they are about to expire during a transfer.
  - Secrets (including LDAP passwords and key passphrases) are stored encrypted. The OIDC login stays in memory only; the app never stores the token.
- Export a connection profile to a JSON file (right-click the profile, **Export**) and import it with the **Import connection profile** button. Secrets are optional; when included, they are encrypted with a password. On import, a duplicate name gets a number, file paths that do not exist on the computer or are network/device paths are cleared, and the profile is not connected.
- Create a bucket (AWS S3 with a region, MinIO), with an optional access mode set at creation.
- Bucket permission: private (no bucket policy), public read-only, or a custom policy edited as JSON, with a warning when Block Public Access would reject a public policy.
- Bucket details drawer.
- Delete a bucket after typing its name. A bucket that is not empty is emptied first, including all versions and delete markers. A non-empty bucket with Object Lock cannot be deleted.
- Bucket rows show a badge with the policy type (Private / Public / Custom), loaded lazily for the visible rows only.
- Buckets that cannot be accessed, or are read-only for the current account, are flagged in the list.
- Result dialog after deleting several objects, listing what could not be deleted.
- Update check and install from GitHub Releases: a setting to check for and download updates automatically, a download progress bar, SHA-256 verification of the downloaded file, and a confirmation before the app closes to run the installer. A beta switch lets you receive pre-release versions.
- The automatic update and beta switches in Settings take effect immediately, without pressing **Save**. Closing Settings with unsaved changes asks you to **Go back**, **Discard changes** or **Save**.
- Interface in Simplified Chinese, Traditional Chinese, Russian and German, in addition to English, Vietnamese and Japanese (7 languages in total). Languages are loaded on demand.
- Documentation in all 7 languages: README, user guide (with PDF), architecture notes and this changelog.

### Changed

- The EN / VI / JA switch in the header moved into the Settings dialog.
- Colors use theme variables so every screen works in light and dark theme. The connection status of a profile uses light green / light red.
- Dialog buttons: Cancel is on the left, actions on the right (confirm, upload, history, settings).
- The window background follows the saved theme at start-up.
- Smoother scrolling of long object lists and of the connection profile list.
- Upload and download progress events are batched, so the interface stays responsive during large transfers.
- Switching language or font no longer freezes the interface, and the tab layout is saved only when it changes.
- Notifications disappear after 10 seconds.
- The database file is backed up before a migration runs.
- Internal cleanup of the backend and frontend (shared helpers, removal of dead code), with more unit tests.

### Removed

- macOS and Linux builds. S3Browser is now released for Windows 10/11 (x64) only.

### Known issues

- Deleting files or folders in a bucket with versioning only adds delete markers; older versions stay in the bucket. Deleting the bucket itself removes every version.
- A public read-only bucket policy whose statements are in a different order (for example written by another tool) is shown as Custom.
- At most 50 files per folder are ticked in one upload (4 large files, 1,000 files in total); files picked with the file dialog count as one folder.
- File sizes are computed in units of 1,024 but labelled KB / MB / GB.

## [0.0.1-beta.1] - 2026-10-28

First beta release.

### Added

- Connection profiles: create, edit, delete, auto-connect, with encrypted secrets.
- Connect to AWS S3 and MinIO (endpoint, region, path style), several connections at once in tabs.
- Browse buckets, folders and objects with paginated lists.
- Search buckets and objects with paginated results.
- Object detail drawer.
- Upload files and folders from a picker dialog or by drag and drop, with upload limits and a progress window.
- Download one or several objects in parallel chunks, with a progress window, cancel and a persistent download history.
- Delete objects and folders with a confirmation step.
- Interface in English, Vietnamese and Japanese.
- Portable Windows build that keeps its data next to the exe and ships its own WebView2.
- Documentation: architecture notes and a user guide (PDF) in three languages.

### Changed

- Faster start: heavy dialogs are loaded on demand, so the code loaded at start-up is about 24% smaller.
- Lists load 20 items per page instead of 10, which means fewer round trips when browsing large buckets.
- Selecting objects no longer redraws the whole tab.
- Internal cleanup of the backend and frontend (shared helpers, removal of dead code and unused dependencies), with more unit tests.
