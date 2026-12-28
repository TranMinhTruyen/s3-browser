# Changelog

**English** | [Tiếng Việt](CHANGELOG.vi.md) | [日本語](CHANGELOG.ja.md) | [简体中文](CHANGELOG.zh-CN.md) | [繁體中文](CHANGELOG.zh-TW.md) | [Русский](CHANGELOG.ru.md) | [Deutsch](CHANGELOG.de.md)

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.1.0-beta.22] - 2026-12-28

### Added

- **Export** in the right-click menu of a database profile and **Import database profile** above the list now work for all 7 database types. A saved password is written only with **Include secrets**, encrypted with a password you choose, and S3 and database profile files cannot be imported into each other.
- **Editor font size** box at the right end of the SQL tab toolbar (8–32 px), also **Ctrl++**, **Ctrl+-**, **Ctrl+0** and **Ctrl**+mouse wheel. The size applies to all SQL tabs, is remembered, and follows **Interface size** until you change it.
- **Expand all** and **Collapse all** open or close all MongoDB documents at once in **Grid** and **Tree**, in the **Data** tab and in query results.
- Tabs of the ERD window can be dragged to reorder them.

### Changed

- The main window now uses the same design as the ERD window: the same colors, corners and title bar, buttons colored by meaning, colored icons for buckets, folders and tree items, and one tab strip for S3, SQL and ERD whose tabs look like browser tabs and slide into place when dragged.
- **Run SQL** and the database picker are disabled until the profile is connected, and **Ctrl+E** only asks you to connect first; neither connects on its own any more.
- Canceling now waits for the server (up to 5 seconds) and reports what really happened: the button shows **Canceling...**, and every statement of a script appears as finished, **Canceled** or **Not run**. A script that times out or loses its connection keeps the results of the statements that finished. If a closed tab turns out to have saved its changes, a message says so.
- The toolbar of the **Data** tab uses icon buttons, and the file encoding button of a SQL tab sits next to **Run SQL**.
- Clicking the only selected MongoDB document in **Tree** again clears the selection.
- A database server that needs no password is asked for one only once: leave the field empty, and later connections go straight through.
- The upload and download history button is hidden in SQL mode.
- Large `insertMany` commands use less memory while they are read.

### Fixed

- Canceling a PostgreSQL query could be lost, leaving the query running and the next command waiting.
- No more than 100 S3 tabs can be open now, with a message; beyond that limit the tabs could not be saved.
- File sizes just below a unit boundary showed `1024.00 KiB` instead of `1.00 MiB`.
- A failed connection showed two messages when you returned to an ERD tab.
- An OIDC **Issuer URL** containing `\` was accepted by the form and only failed later.
- Pressing **Ctrl+Space** in a MongoDB query showed nothing at the start of a command or where a value was expected.
- `db.runCommand({})` and a `$db` of the wrong type now report the line and column of the error.
- Modal titles could wrap and overflow the header with some fonts and languages.

### Known issues

- If the server does not answer within 5 seconds, a cancel is reported as done although the statement may still have changed data. When that breaks the session (SQL Server, MySQL, MariaDB) and it held a transaction or settings, the next run is not executed and tells you the connection was reopened.
- The new translations (Vietnamese, Japanese, Simplified and Traditional Chinese, Russian, German) have not been reviewed by native speakers.

## [1.1.0-beta.21] - 2026-12-16

### Added

- **MySQL**, **MariaDB** and **SQL Server** profiles now connect for real (host, port, sign-in database, user, TLS with an optional CA file). The tree, table structure and data come from the server, and the tree lists every database (open one with double click or **Open database**).
- **MongoDB** and **Redis** profiles can be created and connected (**Username (optional)**). MongoDB shows its databases with **Collections** and **Views**, and double click on a collection opens its **Data** tab. Redis shows its numbered databases (`db0`, `db1`...), and the database picker of a SQL tab runs commands on the chosen one; Redis keys cannot be browsed yet.
- The Connect button of the SQL header opens **Connect to database** with **Save password** and **Test connection**. A network profile saved without a password opens it on double click, so you can type the password first.
- **Commit** in the **Data** tab now saves your edits to SQLite, PostgreSQL, MySQL, MariaDB, SQL Server and MongoDB, one batch per table. SQL databases use one transaction and roll back everything at the first failure, naming the failing row. It asks for confirmation only when rows will be deleted, and is disabled for a read-only SQLite profile.
- MongoDB documents in the **Data** tab and in query results show as **Grid**, **Tree** or **JSON** (**View**). In the **Data** tab you can edit them (**Add field** and **Delete field** in Tree) and **Commit**; numbers keep their type (Int32, Int64, Double) and large integers stay exact.
- Cells of date, time and datetime columns show a "..." button (**Choose date or time**) while being edited, which opens a calendar and clock; this includes the MongoDB `Date` type.
- SQL tabs now also open and save `.js`, `.mongodb`, `.redis` and `.txt`, with the filters **All query files**, **SQL files**, **MongoDB files** and **Redis files**. **Save as** proposes `query.js` for MongoDB, `query.redis` for Redis and `query.sql` otherwise, and dropping files accepts the same extensions.
- MongoDB query tabs accept mongosh syntax such as `db.users.find({ age: { $gt: 18 } }).sort({ age: -1 }).limit(10)`, with the usual collection methods and `ObjectId`, `ISODate`, `NumberLong`. Several commands run in order, and a syntax error gives its line and column. Commands that would silently replace a whole document (`updateOne` or `updateMany` without a `$` operator) are refused.
- Auto-complete in query tabs uses the connected database: tables and columns with types in SQL, collections and methods in MongoDB, commands with their syntax in Redis. **Refresh** in the profile's right-click menu reloads it.
- **View ERD** in the right-click menu of a schema opens an entity-relationship diagram in its own window (PostgreSQL, MySQL, MariaDB, SQL Server, SQLite), with tabs, search, **Object list**, **Properties**, **Zoom in**, **Zoom out** and **Fit view**. Below 30% zoom tables show only their frame and header, which keeps schemas of thousands of tables smooth.
- The ERD toolbar has **Profile**, **Database** and **Schema** pickers that switch the open tab to another diagram, and a **+** button for an empty tab (**New diagram**). Only profiles connected in the main window are listed, and a database that is not open yet is opened for you.
- **New Foreign Key** in the ERD window creates a foreign key from the diagram: click the column that holds it, then the column it references, set **Constraint name**, **ON DELETE** and **ON UPDATE**, check the **SQL preview** and press **Create**. It does not work for SQLite, and columns can only be picked at 30% zoom or more.

### Changed

- The default font is now **SF Pro (Inter)**: SF Pro when installed, otherwise the Inter font that ships with the app (it was Nunito). A font you already chose in Settings is kept.
- SQLite files open in WAL mode, so saving in one tab no longer waits for a result still loading in another. While a file is open, SQLite keeps `-wal` and `-shm` files next to it.

### Fixed

- SQLite: a **Data** tab kept a read transaction open between pages, so a write from another tab or program could fail with "database is locked". It is released after each page now.
- A table tree that failed to load was reloaded (and failed again) every time you switched tabs.
- A SQLite error that quotes a long statement could cut it in the middle of a non-ASCII character.
- **Run SQL** now runs the selected text like **Ctrl+E**; it used to run the whole text even when a part was selected.
- Connecting from a SQL tab (**Connect**, **Run SQL** or **Ctrl+E**) with a network profile saved without a password now opens **Connect to database** to ask for it, instead of trying without one.
- The **+** button stops at 100 SQL tabs and tells you so. Beyond that limit no tab was saved for the next start.

### Known issues

- Redis: only databases and commands; keys cannot be browsed or edited in a table.
- A MongoDB server that is not a replica set cannot roll back a **Commit**: if a change fails, the changes before it are already saved, a warning says how many, and the data is reloaded. The failed change and the ones after it are discarded, so you must enter them again.
- The ERD window is not available for MongoDB and Redis, and SQLite cannot add a foreign key to an existing table.
- Auto-complete leaves out PostgreSQL tables that have no columns.
- The new translations (Vietnamese, Japanese, Simplified and Traditional Chinese, Russian, German) have not been reviewed by native speakers.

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
