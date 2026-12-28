# S3 Browser User Guide

Version 0.0.1-beta.1

## 1. Introduction

S3 Browser is a desktop application for browsing and managing buckets and objects on **AWS S3** and on S3-compatible servers such as **MinIO**. With it you can:

- save connection profiles and connect to several accounts at the same time (one tab per connection);
- sign in with an access key, an assumed role, AWS SSO, MinIO STS, LDAP, OpenID Connect (OIDC) or a client certificate;
- browse buckets, folders and objects, and search them;
- create, inspect, change the permission of and delete buckets;
- see the details of an object;
- upload files and folders (drag and drop or a dialog), with a live progress window;
- download objects and review the download history;
- delete objects and whole folders;
- work with databases in **SQL mode**: PostgreSQL, MySQL, MariaDB, SQL Server, SQLite, MongoDB and Redis (see [SQL mode](#11-sql-mode));
- keep the application up to date from GitHub Releases.

The interface is available in English, Vietnamese, Japanese, Simplified Chinese, Traditional Chinese, Russian and German.

![Main window](images/01-main-window.png)

The window has three areas: the **profile list** on the left, the **tabs** on the right (each tab shows the buckets and objects of one connection) and the **header** at the top with the **Mode** switch (**S3** or **SQL**, see [SQL mode](#11-sql-mode)), the **Settings** button and, in S3 mode, the download history button.

> This is a beta version (0.0.1-beta.1). Please keep a copy of important data before deleting objects: a deletion cannot be undone.

## 2. Installation

There are two ways to get the application on Windows.

- **Installer**: download `S3Browser-<version>-windows-amd64-installer.exe` from the [GitHub Releases](https://github.com/TranMinhTruyen/s3-browser/releases) page and run it, then follow the steps. The **Latest** release is the stable version; versions marked **Pre-release** are betas. The application is then available from the Start menu. Profiles and the download history are stored in your user profile. Only the installed version can update itself (see [Updates](#102-updates)).
- **Portable**: copy the portable folder anywhere (for example a USB drive) and run `S3Browser.exe`. It uses the WebView2 runtime shipped in the `webview2` folder and keeps its data in the `data` folder next to the program, so nothing is written elsewhere. Do not move the `webview2` and `data` folders away from the program.

## 3. Connect to AWS S3 or MinIO

Click the **Create connection profile** button (the second button above the profile list). The **Connection Profile** window opens.

### 3.1 Profile form

![Connection profile form](images/03-connect-modal.png)

| Field | Description |
| --- | --- |
| AWS / MinIO | Choose the type of server. MinIO switches **Path style** on automatically. The authentication methods offered depend on it. |
| Profile name | The name shown in the profile list and in the tab. |
| Profile color | The color of the profile in the list. |
| Endpoint | The address of the server, for example `https://s3.amazonaws.com` or `http://localhost:9000`. |
| Region | The region of your account, for example `North Virginia [us-east-1]`. Required, except for some methods that read it from the AWS configuration. |
| Authentication method | How the application signs in (see [Authentication methods](#32-authentication-methods)). The fields below it change with the method. |
| Access key | The access key of your account. |
| Secret key | The secret key of your account. Click the eye icon to show it. |
| Session token (optional) | The session token of temporary credentials. |
| CA certificate file (optional) | See [CA certificate for MinIO](#33-ca-certificate-for-minio). |
| Path style | Addresses buckets as `endpoint/bucket` instead of `bucket.endpoint`. Needed by MinIO and most self-hosted servers. |
| Save secrets | Stores the secrets (encrypted) in the profile. Without it you must type them every time you connect. |
| Auto connect | Connects the profile when the application starts. Available only when **Save secrets** is ticked, and not for methods that need input on every connect (for example OIDC or an MFA code). |

Two buttons are available at the bottom:

- **Test connection** checks the values without saving anything. Saved secrets are never shown again, so type them again for the test. A green message tells you the test succeeded; a red message explains the problem (see [Troubleshooting](#12-troubleshooting)).
- **Create profile** saves the profile (when you open the window from an existing profile, the button reads **Update profile**).

> Never share a screenshot that shows your secret key. The key fields in this guide contain placeholder values only.

### 3.2 Authentication methods

Choose the method in **Authentication method**. The list depends on the server type.

![Authentication methods](images/23-auth-types.png)

| Method | Server | What to enter |
| --- | --- | --- |
| Access key | AWS, MinIO | Access key, secret key and an optional session token. |
| AWS CLI profile | AWS | A profile of the AWS CLI files (`~/.aws`), with optional paths of the **AWS config file** and **AWS credentials file** (defaults: `~/.aws/config`, `~/.aws/credentials`). |
| Assume role | AWS | **Role ARN**, the credentials used to assume it (**Access key** or **AWS CLI profile**) and, optionally, **External ID**, **Session name**, **Duration (seconds)** and **MFA device serial (optional)**. The **MFA code** is asked at connect time and is never saved. |
| AWS SSO | AWS | An AWS CLI profile that is already signed in. Run `aws sso login --profile <profile>` first. |
| Default chain | AWS | Nothing: uses the credentials found in the environment (environment variables, shared files or the instance role). |
| Anonymous | AWS, MinIO | Only the names of the public buckets to open (an anonymous user cannot list buckets). |
| MinIO STS | MinIO | Access key, secret key and, optionally, **Role ARN (optional)**, **Duration (seconds, optional)** and **Inline policy (JSON, optional)**. |
| LDAP | MinIO | **LDAP username** and **LDAP password** and, optionally, **Duration (seconds, optional)** and **Inline policy (JSON, optional)**. |
| OIDC | MinIO | **Client ID**, **Issuer URL**, an optional **Scope** and the **Callback port**. |
| Client certificate | MinIO | **Client certificate file** and **Private key file**; tick **The private key has a password** if needed. The endpoint must use `https://`. |

The methods that need more fields are shown below (the values are placeholders).

![Assume role](images/24-auth-assume-role.png)

![MinIO STS](images/25-auth-minio-sts.png)

![LDAP](images/26-auth-ldap.png)

**OIDC.** Copy the **Redirect URI** shown in the form (**Copy** button) and register it as a redirect URI of the client in your identity provider. Click **Sign in**: your web browser opens and you sign in there. The form shows **Waiting for the sign-in in your browser...** and then **Signed in, valid until ...**; **Cancel sign-in** stops waiting. The sign-in is used once and is never saved. When it expires the form says **The sign-in has expired, sign in again**. The browser window cannot be shown in a screenshot.

![OIDC](images/27-auth-oidc.png)

**Client certificate.** Click **Choose file...** next to a file field and pick the file in the dialog of your system (the dialog cannot be shown in a screenshot); **Clear file** empties the field. The files are read when you connect and their content is not saved.

![Client certificate](images/28-auth-certificate.png)

Some credentials expire. Shortly before that, the application asks you to renew them: with an MFA code (assume role), by signing in again (OIDC, SSO), or by disconnecting and connecting again.

### 3.3 CA certificate for MinIO

A MinIO server with a self-signed or internal certificate needs an extra trusted CA. In **CA certificate file (optional)**, click **Choose file...** and pick the CA certificate (`.pem` or `.crt`). Leave the field empty to use the certificates of your operating system. The file applies to the connection to MinIO only, not to the OIDC identity provider.

## 4. Manage profiles

After you create a profile, it appears in the profile list.

![Profile created](images/04-profile-created.png)

Right-click a profile to open its menu.

![Profile menu](images/05-profile-menu.png)

- **Connect**: opens the connection. A connected profile shows a green icon.
- **Disconnect**: closes the connection. Disconnect first before you edit or delete a profile.
- **Edit**: changes the profile (the window title is again **Connection Profile**, and the button is **Update profile**). You are asked to confirm the update.
- **Export**: saves the profile to a JSON file; see [4.1 Export a profile](#41-export-a-profile).
- **Delete**: removes the profile after you confirm.

![Delete a profile](images/18-profile-delete-confirm.png)

A profile that still has an upload or a download running cannot be deleted. Wait for the transfers to finish or cancel them first.

The first button above the list (**Connect**) opens the same window with a **Connect** button, to connect once without saving a profile, and the **Refresh connection profile list** button reloads the list.

### 4.1 Export a profile

Export copies a profile to a file, for example to use it on another computer. Right-click the profile and choose **Export**.

![Export in the profile menu](images/37-profile-export-menu.png)

The **Export profile** window opens.

![Export profile window](images/38-profile-export-modal.png)

- Leave **Include secrets** off to export the profile without its secrets (secret key, session token, LDAP password, key passphrase). Before it continues, the application warns you if the profile has saved secrets: "Profile [name] has saved secrets that will NOT be exported. After importing you will need to enter them again. Export without secrets?" Confirm to export, or cancel to go back. After importing, edit the profile and enter the secrets again.
- Tick **Include secrets** to export the saved secrets as well. Enter a **Password** of at least 8 characters and type it again in **Confirm password**. The secrets are encrypted with this password (PBKDF2 and AES-GCM): they are never written to the file in plain text. The option is disabled ("This profile has no saved secrets.") when the profile has no saved secrets.

Click **Export**. A Windows save dialog opens with a suggested file name made from the profile name: lowercase letters, digits and underscores only, for example `minio_demo.json`. Choose where to save the file. When the file is written, a message tells you so. If you close the save dialog, nothing is written and the **Export profile** window stays open.

The file contains the connection settings of the profile (name, color, provider, endpoint, region, access key, path style, auto connect, authentication method and its options), not internal data such as the profile ID or dates. Only the paths of the certificate and key files are exported, not the files themselves.

Keep the file and the password safe. The password is not stored anywhere: if you forget it, the file cannot be imported. Do not edit a file that contains secrets by hand. If its provider, endpoint or authentication method is changed, importing it fails with "Wrong password, or the file is damaged."

### 4.2 Import a profile

Click the **Import connection profile** button (next to **Create connection profile**, above the profile list).

![Import button](images/39-profile-import-button.png)

A Windows open dialog appears: choose a `.json` file exported by S3Browser (at most 1 MiB). The application checks the file before it saves anything. For example, "The file is not a valid S3Browser profile file." means that the file is not a profile exported by S3Browser, and a message also tells you when the version of the file is not supported or the file is too large.

- A file exported without secrets is imported at once.
- A file exported with secrets opens the **Import profile** window: enter the password that was used when the file was exported, then click **Import**.

![Import profile window](images/40-profile-import-password.png)

If the password is wrong, the message "Wrong password, or the file is damaged." appears and the window stays open, so you can type the password again or click **Cancel**. Nothing is saved until the password is correct.

The imported profile is added to the list as a new profile:

- If a profile with the same name already exists, the new one is named with a number: **name (2)**, **name (3)**, and so on.
- A path is emptied when the file does not exist on this computer, or when it is a network or device path (such as `\\host\share`, `\\?\` or `\\.\`), even if that path exists. This applies to the CA certificate, the certificate and private key of the **Client certificate** method, and the AWS config and credentials files. One warning lists these fields: "Profile [name] imported. These file paths do not exist on this computer and were cleared: {fields}." Edit the profile and choose the files again before you connect.
- The profile is not connected by the import, even when **auto connect** is on in the file; auto connect applies the next time the application starts.
- A profile exported without secrets has no secrets: edit it and enter them.

The Windows save and open dialogs cannot be shown in a screenshot. The image of the **Import profile** window shows the window opened with a sample file.

## 5. Browse buckets and objects

Each tab works with one profile. To use a profile in a tab, choose it in the drop-down at the top left of the tab, then click the **Connect** button next to it (if the profile is not connected yet). Use the **+** button (**Add tab**) to open another tab, for example for a second account. At most 100 tabs can be open; close a tab to open a new one. Drag a tab to reorder it (or press Ctrl+Shift+Left/Right); the open tabs are remembered the next time you start the application.

The list of buckets is shown:

![Bucket list](images/06-bucket-list.png)

Click a bucket to see its objects. Folders are shown first; click a folder to open it. The path above the list (for example `demo-photos / travel / 2026`) is clickable, and the arrow button goes back one level (to the parent folder, or to the bucket list from the top of a bucket).

![Objects of a bucket](images/08-object-list.png)

![Inside a folder](images/09-object-folder.png)

Large buckets are loaded page by page; more objects are loaded automatically as you scroll down. Use the **Refresh** button (**Refresh object list** or **Refresh bucket list**) to reload the current view.

## 6. Search

Type in the search box above the list and press Enter (or click the magnifier).

- In the bucket list you search by **name**.
- Inside a bucket you search by **key** (the name of the objects and folders in the current folder that contain the text; the search is not case-sensitive and does not go into sub-folders).

![Search buckets](images/07-bucket-search.png)

![Search objects](images/12-object-search.png)

When the result list ends with **Search more**, click it to continue searching. The **x** in the search box clears the search.

## 7. Object details

Click a file to open the **Object details** panel on the right. It shows the name, key, size, last modified date, ETag, content type, storage class and the metadata of the object. The copy buttons next to the key and the ETag copy the value to the clipboard. If the details cannot be loaded, click **Retry**. Close the panel with the **Close** button.

![Object details](images/10-object-detail.png)

## 8. Manage buckets

### 8.1 Policy badge and bucket menu

Each bucket in the list shows a badge with its policy type: **Private** (no bucket policy), **Public** (anyone can read and list objects) or **Custom** (a custom policy). Point at the badge to read what it means. A bucket you cannot access is marked as such.

Open the **More actions** menu (three dots) at the end of a bucket row:

![Bucket menu](images/29-bucket-menu.png)

- **Details**: opens the bucket details.
- **Access permission**: changes who can access the bucket.
- **Delete**: deletes the bucket.

**Access permission** and **Delete** are hidden when the account is not allowed to use them; with the **Anonymous** method only **Details** is offered.

### 8.2 Bucket details

Choose **Details** to open the **Bucket details** panel on the right.

![Bucket details](images/30-bucket-detail.png)

- **Basic**: **Name**, **Create date**, **Region**, **ARN** and **Endpoint URL**.
- **Access**: **Policy** (**Private**, **Public (read-only)** or **Custom**) and **Block Public Access** (**On** or **Off**).
- **Configuration**: **Versioning**, **Default encryption**, **Object lock**, **Tags** and **Objects at root**. The count of objects at the root stops at 10,000 and then shows `10,000+`.

If the details cannot be loaded, click **Retry**. Close the panel with the **Close** button.

### 8.3 Create a bucket

Click the **Create bucket** button above the bucket list.

![Create a bucket](images/31-bucket-create.png)

- **Bucket name**: 3-63 characters: lowercase letters, numbers, dots and hyphens.
- **Permission**: **Private**, **Public (read-only)** or **Custom** (then type the policy as JSON).
- On AWS, new buckets block public access by default, so a public policy may be rejected until Block Public Access is turned off. The bucket is still created and a warning tells you the permission was not applied.
- On AWS there is also a **Region** field to choose the region of the new bucket (the profile region by default); this cannot be shown in a screenshot because it needs a real AWS account.

Click **Create**. The bucket list refreshes.

### 8.4 Change the permission

Choose **Access permission** in the bucket menu.

![Bucket permission](images/32-bucket-policy.png)

| Mode | Meaning |
| --- | --- |
| Private | No bucket policy. Only authorized users can access this bucket. |
| Public (read-only) | Anyone can list and read the objects of this bucket. Make sure it holds no private data. |
| Custom | Edit the bucket policy as JSON. |

The window warns you when Block Public Access is on for the bucket (a public policy will be rejected) or when your account is not allowed to change the permission. Click **Save**.

### 8.5 Delete a bucket

Choose **Delete** in the bucket menu.

![Delete a bucket](images/33-bucket-delete.png)

- Type the name of the bucket to confirm, then click **Delete**.
- A bucket that is not empty is emptied first: **all its objects are deleted** (with versioning, every version and delete marker too). This cannot be undone.
- A bucket that has Object Lock and is not empty cannot be deleted.
- The deletion cannot be cancelled, and the window cannot be closed until it ends; this can take a long time for a large bucket. Only the current tab is refreshed afterwards.

## 9. Transfer and delete objects

### 9.1 Upload

There are two ways to upload to the folder (or bucket) you are looking at.

**Drag and drop.** Drag files and folders from your file manager onto the object list. Dropping a folder uploads all the files inside it, keeping the folder structure. Dragging cannot be shown in a screenshot.

**Upload dialog.** Click the **Upload files** button (the arrow pointing up above the list). The **Upload files** window opens and shows the target (**Upload to: ...**).

![Upload dialog](images/13-upload-modal.png)

- Click **Select files** and choose files in the dialog of your system, or drag files and folders into the window.
- The list shows every file with its size. Untick a file to leave it out, click the trash icon to remove it from the list, or use **Remove selected**.
- When you opened the dialog from the bucket list, choose the target bucket first.
- Click **Upload** to start.

![Files ready to upload](images/14-upload-modal-files.png)

The following limits apply, to keep a transfer manageable:

| Limit | Value |
| --- | --- |
| Files from one folder per upload | 50 |
| Large files (over 10 GiB) from one folder | 4 |
| Files per upload | 1000 |
| Uploads at the same time | 1 (wait until the running upload finishes) |

When a dropped folder is over a limit, the window **Choose files to upload** lets you tick the files to upload; folders within the limits are uploaded in full. Items that cannot be uploaded (unreadable files, symbolic links) are skipped, and you are told how many.

The **Uploading** window appears at the bottom right with the progress of each file (the percentage ring, **Uploaded** and **Remaining**). Click **Cancel** on a file, or **Cancel all** at the top, to stop. The window can be closed and reopened from its button.

![Upload progress](images/15-upload-progress.png)

When the upload is done, click **Refresh** to see the new objects.

![The new object in the list](images/16-object-uploaded.png)

### 9.2 Download

- For one object, open the **More actions** menu (three dots) at the end of its row and choose **Download**. A dialog asks where to save the file.
- For several objects, tick them (up to 5), then click **Download selected** in the toolbar. A dialog asks for the destination folder.

Folders cannot be downloaded; they are left out of the selection.

The **Downloading** window shows the progress of each file (**Downloaded** and **Remaining**) and has **Cancel** and **Cancel all** buttons. The image below shows the window.

![Download progress](images/19-download-progress.png)

Click the clock button at the top right to open the **Download history**: every download with its size, time, status and destination path.

### 9.3 Select several objects

Tick the check boxes at the start of the rows. The toolbar then shows **Clear selected**, **Download selected** and **Delete selected**. You can select at most 5 objects at a time for download or delete.

![Selected objects](images/11-object-selection.png)

### 9.4 Delete

Open the **More actions** menu of the object and choose **Delete**, or select objects and click **Delete selected**. A confirmation window shows what will be deleted; click **Delete (n)** to confirm, where n is the number of selected items.

![Delete confirmation](images/17-delete-confirm.png)

Deleting a **folder** removes the folder **and everything inside it**. The confirmation says so, and the action cannot be undone. If some objects cannot be deleted, the message tells you how many failed and how many were deleted.

## 10. Settings and updates

### 10.1 Settings

Click the **Settings** button (gear icon) at the top right (in S3 mode it is left of the download history button).

![Settings](images/02-settings.png)

- **Theme**: Light, Dark or Follow system.
- **Font**: SF Pro (Inter), Nunito, System UI, Segoe UI, Arial, Roboto, Be Vietnam Pro, Verdana, Meiryo UI, Monospace or JetBrains Mono.
- **Interface size**: a slider with Small, Medium or Large (default Medium); it scales the text and controls of the whole window.
- **Language**: English, Tiếng Việt, 日本語, 简体中文, 繁體中文, Русский or Deutsch. The whole interface changes, including messages.
- **Launch on Windows startup**: start S3Browser when you sign in to Windows. Only shown in the installed Windows version (not the portable one).
- **Automatically check for and download updates** and **Receive beta (pre-release) versions**: see [Updates](#102-updates). These two switches take effect as soon as you change them, without **Apply** or **Save**; only **Save** keeps them after you restart the app.

Every change is previewed immediately. Then choose:

- **Save**: keep the settings, also after restarting the app.
- **Apply**: keep the settings until you close the app, including the two update switches; the dialog stays open. Launch on Windows startup is written to Windows at once by Apply, and Cancel does not undo it.
- **Cancel**: undo the changes made since the last Apply or Save, including the two update switches. The dialog closes.
- **Reset to default**: put the form back to the defaults (Light, SF Pro (Inter), Medium, English, **Launch on Windows startup** off). The two update switches are also reset at once, like a manual change: **Automatically check for and download updates** on and **Receive beta (pre-release) versions** off. Click **Save** to keep the defaults; **Cancel** undoes the reset.

If you close the window with **X**, the Esc key or a click outside it while some changes are neither saved nor applied, the warning **Unsaved settings** appears ("You have settings that are not saved or applied. What do you want to do?"): **Go back** keeps the window open with your changes, **Discard changes** undoes them and closes the window, and **Save** saves them (the window stays open if saving fails). Without changes, the window just closes.

Settings are loaded when the app starts, before the window content appears.

### 10.2 Updates

The installed version can update itself from GitHub Releases. The **Update** section of the Settings window is shown there; the portable version does not update itself.

![Update section of the Settings window](images/34-settings-update.png)

- **Automatically check for and download updates**: when on, the application checks for a new version and downloads it in the background.
- **Receive beta (pre-release) versions**: also offers the versions marked Pre-release.
- **Check for updates** checks now. The line below **Current version** tells you the result (for example **Version ... is available.** or **You are on the latest version.**).
- **Download** downloads the new version, **Update now** installs it once it is downloaded, and **View on GitHub** opens the release page.

When a new version is available, a notice at the top of the window offers **Download**; while downloading it shows the progress, and once the download is finished it offers **Update**. The downloaded file is checked before it is installed.

![Downloading an update](images/35-update-downloading.png)

![Update ready to install](images/36-update-ready.png)

A real update cannot be shown in a screenshot: the images above show the notice with sample values.

## 11. SQL mode

SQL mode connects to databases and lets you browse them, run queries, edit table data and see diagrams. It supports **PostgreSQL**, **MySQL**, **MariaDB**, **SQL Server**, **SQLite**, **MongoDB** and **Redis**. S3 mode is not affected.

![SQL mode](images/sql-workspace.png)

The window has the **profile list** with the object tree on the left, and the **tabs** on the right: each SQL tab has a toolbar, an editor and, below it, the result.

### 11.1 Switch between S3 and SQL

Use the **Mode** switch in the header, next to the application name: **S3** or **SQL**. The application always starts in S3 mode. When you switch, the other mode keeps its tabs, connections and unsaved text, so you can go back at any time.

### 11.2 Create a database profile

Click the **Create database profile** button (the second button above the profile list). The **Create database profile** window opens.

![Create database profile](images/sql-profile-modal.png)

Start with **Database type**; the other fields change with it. For every type, **Profile name** and **Profile color** work as in S3 mode.

| Database type | Fields | Default port | When **Database** is empty | Username |
| --- | --- | --- | --- | --- |
| PostgreSQL | **Host**, **Port**, **Database**, **Username**, **Password (optional)**, **SSL mode** | 5432 | `postgres` | required |
| MySQL | same as PostgreSQL | 3306 | `information_schema` | required |
| MariaDB | same as PostgreSQL | 3306 | `information_schema` | required |
| SQL Server | same as PostgreSQL | 1433 | `master` | required |
| MongoDB | same as PostgreSQL | 27017 | `admin` | **Username (optional)** |
| Redis | same as PostgreSQL | 6379 | `0` | **Username (optional)** |
| SQLite | **Database file path** and **Open read-only** | none | none | none |

- **Database** is the database the application signs in to and opens when you connect. For MongoDB the sign-in always uses the `admin` database; **Database** is the database that opens on connect. For Redis it is the database number, from 0 to 65535.
- Changing the type changes the port to the default of the new type, unless you typed another port.
- **Password (optional)**: a password you type is saved, encrypted, with the profile. If you leave it empty, the **Connect to database** window opens when you connect. For a server that needs no password, leave the field in that window empty too: after a successful connection the application remembers this and connects directly the next time. When you edit a profile that has a saved password, leave the field empty to keep it.
- **SSL mode** (not for SQLite) is **Prefer** by default:

| SSL mode | Meaning |
| --- | --- |
| Disable | No encryption. |
| Allow | Tries without encryption first, then with encryption. |
| Prefer | Tries with encryption first, then without. |
| Require | Encrypted only; the certificate of the server is not checked. |
| Verify CA | Encrypted, and the certificate must come from a trusted certificate authority (CA). |
| Verify full | Like **Verify CA**, and the certificate must also match the host name. |

- With **Verify CA** or **Verify full**, the field **CA certificate file** appears. Click the folder icon (**Choose file**) and pick your CA certificate. Leave it empty to use the Windows certificate store. MySQL, MariaDB, SQL Server and MongoDB also check the host name with **Verify CA**.
- **SQLite**: click the folder icon to choose the database file, or type its path (for example `C:\data\shop.db`). Turn on **Open read-only** to reject every change, so the file stays untouched. You cannot change the file path, the read-only setting or the database type while the profile is connected.

Click **Create profile**. To change a profile later, disconnect it, right-click it and choose **Edit** (the button is then **Update profile**; you are asked to confirm).

**Connect without creating a profile first.** The first button above the list (**Connect**) opens the **Connect to database** window. It has the same fields, plus **Save password** and **Test connection**. **Test connection** tests the connection without saving anything. **Connect** connects and also adds the profile to the list; the password is saved only when **Save password** is ticked.

### 11.3 Connect and browse

- Double-click a profile, or right-click it and choose **Connect**. A network profile saved without a password opens the **Connect to database** window, so you can type the password (leave it empty if the server needs none; after a successful connection you are not asked again); SQLite profiles never ask for one. A connected profile shows a green plug icon, a disconnected one a red icon.
- Right-click menu of a profile: **Connect** or **Disconnect**, **Refresh** (reloads the object tree and the hints, connected profiles only), **Edit** (disconnected profiles only), **Export** and **Delete**. If some tables have edits that are not committed, you are asked before the profile is disconnected or deleted.
- The arrow on the card of a connected profile shows or hides its object tree.
- The four buttons above the list are **Connect**, **Create database profile**, **Import database profile** and **Refresh database profile list**.

The object tree depends on the database:

| Database | Tree |
| --- | --- |
| PostgreSQL, SQL Server | databases, then schemas, each with **Tables**, **Views**, **Indexes** and **Triggers** |
| MySQL, MariaDB | databases, each with **Tables**, **Views**, **Indexes** and **Triggers** |
| SQLite | the schema `main` with **Tables**, **Views**, **Indexes** and **Triggers** |
| MongoDB | databases, each with **Collections** and **Views** |
| Redis | the numbered databases `db0`, `db1`... (as many as the server reports) |

For databases with several databases, the tree lists every database of the server. The sign-in database opens by itself; the others are grey. Double-click a grey database, or right-click it and choose **Open database**, to load its objects. Right-click an open database and choose **Close database** to close it (you are asked first if its tables have edits that are not committed). Double-click a table or a collection to open its data (see [Table data](#118-table-data)). Redis keys cannot be browsed.

#### Export and import database profiles

**Export** copies a database profile to a file, for example to use it on another computer. Right-click the profile and choose **Export**.

![Export profile window](images/sql-export-profile.png)

- Leave **Include secrets** off to export the profile without its saved password. If the profile has a saved password, the application asks you to confirm first.
- Tick **Include secrets** to export the password too. Enter a **Password** of at least 8 characters and type it again in **Confirm password**; the saved password is encrypted with it. The option is disabled ("This profile has no saved secrets.") when there is nothing to include.

Click **Export** and choose where to save the `.json` file. Keep the file and the password safe: if you forget the password, the file cannot be imported.

To import, click **Import database profile** above the list and choose the file (at most 1 MiB). A file with secrets opens the **Import profile** window: enter the password used for the export and click **Import**. The profile is added as a new, disconnected profile; if the name is already used, a number is added, as in **name (2)**.

- A file that holds an S3 profile is refused: "This file contains an S3 profile. Import it in S3 mode."
- Another kind of file is refused: "The file is not a valid S3Browser database profile file."
- A wrong password gives "Wrong password, or the file is damaged."
- If the SQLite file or the CA certificate named in the file does not exist on this computer, the profile is still imported and a warning names it. Edit the profile and choose the file again.

### 11.4 Write and run queries

Click **+** (**Add tab**) to open a SQL tab; at most 100 SQL tabs can be open. Drag a tab to reorder it. The tabs and their text are restored the next time you start the application.

![SQL editor](images/sql-editor.png)

The toolbar of a tab has, from the left: **Open SQL file (Ctrl+O)**, **Save (Ctrl+S)** and **More save options**; the profile picker; for network databases the database picker (the database the tab works on; Redis shows `db0`, `db1`...); **Connect**; **Run SQL** (and **Cancel execution** while a query runs); the encoding of the file (see [Query files](#117-query-files)); and the **Editor font size** box.

1. Choose a profile in the first picker. If you click a node of the tree before, the tab takes the database of that node. Choose the database in the second picker if it is not the right one; it is opened in the tree too.
2. Type the query in the editor.
3. Click **Connect** if the profile is not connected yet (for a network profile saved without a password, the **Connect to database** window opens). Then press **Ctrl+E** or click **Run SQL** to run the selected text; without a selection the whole text runs. **Run SQL** is disabled while the profile is not connected, and **Ctrl+E** only tells you to connect it first. **Cancel execution** (the square button) stops a running query; a run that lasts more than 5 minutes is stopped with a time-out message.

| Shortcut | Action |
| --- | --- |
| Ctrl+E | Run the selection, or the whole text |
| Ctrl+Q | Format the selection, or the whole text (SQL databases only) |
| Ctrl+F | Find and replace |
| Ctrl+O, Ctrl+S, Ctrl+Shift+S | Open, save, save as |
| Tab or Enter | Accept the highlighted hint |
| Esc | Close the hint list |
| Ctrl++ (or Ctrl+=) | Make the editor text larger |
| Ctrl+- | Make the editor text smaller |
| Ctrl+0 | Return the editor text to the default size |
| Ctrl+mouse wheel | Change the editor text size |
| Ctrl+Space | Show the hint list |

**Editor font size.** In the box at the right end of the toolbar, choose a size or type one (8–32 px) and press **Enter**. The size applies to all SQL tabs and is remembered. Until you change it, it follows the **Interface size** setting: 12, 14 or 17 px for Small, Medium and Large.

- **Several statements.** Statements run one after another and stop at the first error. PostgreSQL, MySQL, MariaDB and SQLite statements end with `;` (MySQL and MariaDB understand `DELIMITER`). SQL Server batches are separated by a line that contains only `GO`. A statement that changes data takes effect at once: the query tab has no Commit button.
- **Result.** Each statement that returns rows has its own **Result 1**, **Result 2**... tab, and the **Messages** tab lists every statement with the rows returned or affected, the time or the error. The first 10,000 rows are loaded; more rows load as you scroll, and **Fetch all data** loads all of them. **Fit columns to data** adjusts the column widths. Right-click a selection to **Copy** it or **Copy with column names**.
- **Hints.** While you type, a list proposes names taken from the database of the tab: schemas and tables, and after `o.` in `from orders o` the columns of `orders` with their types. For MongoDB it proposes collections, methods and value helpers; for Redis it proposes the commands with their syntax. The hints are reloaded after a statement that changes the structure of the database.
- **Format** (**Ctrl+Q**) uses the dialect of the database; it does nothing for MongoDB and Redis. If the text cannot be formatted, a message tells you why.
- **Find and replace.** **Ctrl+F** opens the panel at the top right of the editor; a selected single line becomes the text to find. Press **Enter** in **Find** to go to the next match; the counter shows the match number and the total. Options: **Match case**, **Match whole word**, **Use regular expression**. Buttons: **Find**, **Replace**, **Replace all**. Press **Esc** to close the panel.

### 11.5 MongoDB commands

In a tab of a MongoDB profile you write commands, not SQL. A command is a JSON document or a call in the style of the MongoDB shell (mongosh); both work in the same tab. Several commands can follow each other, separated by spaces, new lines or `;`; they run in order. A syntax error reports its line and column; the commands before it still run. Anything else than a JSON document or a call that starts with `db.` (for example `use` or `show dbs`) is refused.

```
db.orders.find({ status: "paid" }).sort({ total: -1 }).limit(10)
{"find": "orders", "filter": {"status": "paid"}, "limit": 10}
```

Calls can use unquoted keys, single or double quotes, trailing commas, `//` and `/* */` comments, regular expressions such as `/^a/i` and `new` before a helper. These calls are supported:

| Call | Arguments |
| --- | --- |
| `db.<collection>.find(filter?, projection?)` | followed by `.sort(doc)`, `.limit(n)`, `.skip(n)`, `.batchSize(n)` and `.projection(doc)`, each at most once |
| `findOne` | `filter?`, `projection?` |
| `aggregate` | `pipeline`, `options?` |
| `countDocuments` | `filter?` |
| `estimatedDocumentCount` | none |
| `distinct` | `field`, `filter?` |
| `insertOne` | `document` |
| `insertMany` | `documents` (an array) |
| `updateOne`, `updateMany` | `filter`, `update`, `options?` (`upsert`, `arrayFilters`, `collation`, `hint`); `update` must use operators such as `$set` (or be a pipeline) |
| `replaceOne` | `filter`, `replacement` (no operators), `options?` |
| `deleteOne`, `deleteMany` | `filter` |
| `drop` | none |
| `db.getCollection("name")` | replaces `db.name`; useful for unusual names |
| `db.runCommand(command)` | a command document |
| `db.getCollectionNames()` | none |
| `db.createCollection(name, options?)` | |
| `db.dropDatabase()` | none |

Value helpers: `ObjectId(hex?)`, `ISODate(text?)` or `Date(text?)` (RFC 3339 text or `YYYY-MM-DD`), `NumberLong(n)`, `NumberInt(n)`, `NumberDecimal("n")`, `Double(n)` and `UUID("...")`. Other methods are refused with a message that lists the supported ones.

- **Numbers.** In a call, an integer that fits in 32 bits is saved as Int32, as in mongosh; any other number is a Double. Write `NumberLong(...)` for a 64-bit integer (quote it beyond 9007199254740991). In a JSON command, a plain integer is Int32 when it fits in 32 bits, otherwise Int64, and a number with a decimal point is a Double.
- **JSON commands** use Extended JSON for special values, for example `{"$oid": "..."}`, `{"$date": "..."}` or `{"$numberLong": "5"}`. Add `"$db": "name"` to a command to run it on another database than the one of the tab.
- **Result.** Documents are shown as **Grid**, **Tree** or **JSON** (the **View** switch at the bottom right); in the results of a query they are read-only. A write command shows the number of documents it affected. In **Grid** and **Tree**, the **Expand all** and **Collapse all** buttons next to the switch open or close all documents at once.

### 11.6 Redis commands

In a tab of a Redis profile, write one command per line, as in `redis-cli`: `GET key`, `HGETALL user:1`, `SET greeting "hello world"`. Words are separated by spaces; use `"..."` or `'...'` around values that contain spaces. In double quotes `\n`, `\t`, `\"`, `\\` and `\xHH` are understood.

- The tab runs on the database chosen in the database picker (`db0`, `db1`...). `SELECT n` in the editor changes it for the following commands.
- A reply is shown as a table, one result per command; the **Messages** tab shows the errors. Commands run in order and stop at the first error.
- The commands that never end are refused: `SUBSCRIBE`, `PSUBSCRIBE`, `SSUBSCRIBE`, `MONITOR`, `SYNC`, `PSYNC` and `CLIENT REPLY OFF` or `SKIP`.
- The hints list the commands of the server (Redis 7 or newer; otherwise a built-in list) with their syntax.
- Redis has no table data tab and no **Commit**: keys cannot be browsed or edited in a table.

### 11.7 Query files

A tab can be linked to a file, so you can keep your queries on disk.

- **Open**: **Ctrl+O** or the folder button opens a Windows dialog where you can select several files; each one opens in its own tab, and a file that is already open is just selected. The filters are **All query files**, **SQL files**, **MongoDB files** and **Redis files**. A file must be 10 MB or smaller.
- **Drag and drop**: drop files from your file manager on the SQL window. Other files than the query files are skipped, with a message.
- **Save**: **Ctrl+S** or the disk button saves the file of the tab. A new text asks for a name first. **Save as** (**Ctrl+Shift+S**) is in the menu next to the disk button (**More save options**).
- **Extensions**: SQL profiles use `.sql`; MongoDB uses `.js` and `.mongodb`; Redis uses `.redis` and `.txt`. The drop and the Open dialog accept all five. **Save as** proposes `query.sql`, `query.js` or `query.redis` for the type of the profile of the tab, and adds that extension when you type a name without one.
- A tab linked to a file shows the file name (point at it for the full path), and a dot after the name means unsaved changes. When you close such a tab, a window asks you to **Save** or **Don't save**.
- If another program changed the file after you opened it, **Save** asks you to **Overwrite** it or **Save as**. If the file was deleted or moved, you can **Save to same path** or **Save as**. When you start the application again, a message lists the files that no longer exist; their tabs keep the last text.

**Encoding.** The application detects the encoding of a file when it opens it; the button next to **Run SQL** on the toolbar shows it (for example `UTF-8`, or `UTF-8 with BOM`). If the text looks wrong, click the button and choose **Reopen with encoding** (UTF-8, UTF-16LE, UTF-16BE, Shift_JIS, EUC-JP, GBK, Big5, windows-1252 or windows-1258); you are asked before unsaved changes are discarded. **Save with encoding** saves the text in the encoding you choose. If a character cannot be saved in that encoding, a message offers to save a new file in UTF-8. Line endings and the BOM of an existing file are kept; a new file uses Windows line endings.

### 11.8 Table data

Double-click a table or a collection in the object tree. A tab opens with these sub-tabs: **Data**, **Column**, **Index**, **Constraint**, **FK** and **Source** (a MongoDB collection has only **Data**). Only the **Data** tab can be edited.

![Table data](images/sql-table-data.png)

The toolbar of the **Data** tab has icon buttons (point at one to see its name): **Refresh**, **Add row**, **Delete row**, **Commit**, **Rollback** and **Fit columns to data** (not for MongoDB). Then come the counters **Changed rows** and **Loaded rows**, and **Fetch all data**. The first 10,000 rows load at once; more load as you scroll.

1. **Edit a cell**: double-click it, press **F2**, or just start typing. **Enter** keeps the value, **Esc** cancels, **Tab** keeps it and moves to the next cell. **Delete** empties the selected cells; **Ctrl+0** (or **Set NULL** in the right-click menu) sets them to NULL. Date and time columns show a button (**Choose date or time**) while you edit the cell; it opens a calendar and a clock.
2. **Add a row**: click **Add row**; a new row appears at the top. Fill it in the same way.
3. **Delete rows**: click the numbers at the start of the rows to select them, then click **Delete row** (or choose it in the right-click menu). The rows are marked, not removed yet; for marked rows the button becomes **Restore row**. A new row that was not committed is simply removed.
4. Edited cells, new rows and rows to delete are highlighted, and **Changed rows** counts them. Nothing is written yet.
5. Click **Commit** to write the changes, or **Rollback** to discard them all. After a **Commit** a message says **Committed N change(s).** and the grid is reloaded. If rows will be deleted, you are asked to confirm first.

How **Commit** works:

| Database | Behaviour |
| --- | --- |
| SQLite, PostgreSQL, MySQL, MariaDB, SQL Server | One transaction per table: deletes, then updates, then inserts. If one change fails, nothing is written, your changes stay in the grid and the message names the row. |
| MongoDB replica set or sharded cluster | Same as above, in one transaction. |
| MongoDB standalone server | A standalone server cannot roll back: the changes run one by one and stop at the first error. The earlier changes are already saved; a warning says how many, and the data is reloaded. The failed change and the ones after it are discarded, so you must enter them again. |
| Redis | Not available: there is no table data. |

- A row is found by its primary key; a table without a primary key matches the row by all its values, and the change fails unless exactly one row matches. A MongoDB document is found by `_id`.
- **Commit** is disabled while rows are still loading, and for a SQLite profile opened read-only (point at it: "The profile is read-only.").
- **Refresh** reloads the first rows; if there are uncommitted changes you are asked to discard them. Closing the tab, disconnecting a profile or closing its database asks the same.
- In MongoDB the documents show as **Grid**, **Tree** or **JSON** (the **View** switch); in **Tree** you can also **Add field** and **Delete field**. The **Expand all** and **Collapse all** buttons next to the switch open or close all documents in **Grid** and **Tree**.

![MongoDB documents after Expand all](images/sql-mongo-expanded.png)

### 11.9 ERD

An entity-relationship diagram (ERD) shows the tables of a schema and their foreign keys. It is available for PostgreSQL, MySQL, MariaDB, SQL Server and SQLite, not for MongoDB or Redis.

Right-click a schema in the object tree (for SQLite, `main`) and choose **View ERD**. For MySQL and MariaDB, right-click an open database. The diagram opens in its own window, so you can keep it next to the main window.

![ERD window](images/sql-erd.png)

- **Tabs.** Each diagram is a tab named **ERD** and the schema; point at it to see the profile and the database. Click **+** (**Add tab**) for an empty tab (**New diagram**), then choose a profile, a database and, for PostgreSQL and SQL Server, a schema. The pickers of the toolbar switch the open tab to another diagram. Only profiles that are connected in the main window are listed (MongoDB and Redis are not). A database that is not open yet is opened for you.
- **Diagram.** Drag the background to move, scroll to zoom, drag a table to place it. The buttons at the bottom left are **Zoom out**, **Zoom in** and **Fit view**. A small map at the bottom right shows the whole diagram. Below 30% zoom a table shows only its frame and header; zoom in to read the columns.
- **Two panels.** The left panel (**Object list**) has the search box **Search tables and foreign keys** and lists the **Tables** and **Foreign keys**; click one to select it and move the diagram to it. The right panel (**Properties**) shows the schema, the columns, the types and the keys of the selected table, or the columns, the referenced table and columns, **ON DELETE** and **ON UPDATE** of a foreign key. Use the toolbar buttons **Object list** and **Properties** to hide or show them.
- **Refresh** reads the schema again and keeps the position of the tables.
- Double-click a table to open its data in the main window.
- **Connection lost.** If the connection is closed in the main window, the diagram stays visible with the message "The connection is closed. Open this database again in the main window to refresh or edit." **Refresh**, **New Foreign Key** and the double-click are unavailable until you connect again.

**Create a foreign key.**

1. Click the **New Foreign Key** button (the last button of the toolbar). It is unavailable for SQLite, which cannot add a foreign key to an existing table.
2. Click the column that will hold the foreign key, then the column it references. A line follows the pointer. Columns can only be picked at 30% zoom or more; below that a notice asks you to zoom in. **Esc** cancels the first click, and a second **Esc** leaves the mode.
3. In the window **New Foreign Key**, check **Constraint name** (proposed as `fk_<table>_<column>`), choose **ON DELETE** and **ON UPDATE** (**NO ACTION** by default) and read the **SQL preview**.
4. Click **Create**. The diagram reloads and shows the new foreign key. If the database accepts the command but does not create the key (for example a table engine without foreign keys), a warning tells you.

It works for PostgreSQL, MySQL, MariaDB and SQL Server, with one column pointing to one column. The two columns must have compatible types; otherwise the database refuses and the message appears in the window.

## 12. Troubleshooting

Messages appear at the top of the window. These are the ones you may meet most often.

| Message | Cause and what to do |
| --- | --- |
| Access key or secret key is not valid for this endpoint. | The keys are wrong or belong to another server. Check them in the profile and use **Test connection**. |
| Timed out reaching the endpoint, check the address and whether the server is running. | The endpoint is wrong, the server is stopped, a firewall or the network blocks it. Check the address (with `http://` or `https://`) and the port. |
| The endpoint rejected. / Error while connect to S3 bucket. | The server answered but refused the connection. Check the endpoint, the region and **Path style** (needed for MinIO). |
| Profile: {name} is not connected. | The connection was closed. Connect the profile again. |
| Get list bucket error / Get list object error | The account may not be allowed to list buckets or the bucket, or the connection was lost. Check the permissions of the keys and reconnect. |
| Access bucket is limited. | Your account cannot list all buckets. Ask for the missing permission, or open a bucket you are allowed to use. |
| Another upload is running, please wait until it finishes. | Only one upload runs at a time. Wait for it, or cancel it from the **Uploading** window. |
| Folder ... has more than 50 files to upload. / Upload at most 1000 files at a time. | See the limits in section 9.1. Split the upload or choose fewer files. |
| Profile [{name}] has uploads or downloads in progress, cannot delete. | Wait for the transfers to finish or cancel them, then delete the profile. |
| Please disconnect before action! | Disconnect the profile (right-click, **Disconnect**) before editing or deleting it. |
| Maximum item selected is 5! | Select at most 5 objects for download or delete. |
| Destination ... not exists. | The folder chosen for a download is not available. Choose another location. |

If a message is not listed here, it contains the name of the operation and the reason reported by the server. The reason (for example `AccessDenied` or `NoSuchBucket`) is the message of S3 itself and tells you what to fix on the server side.

The screenshots of the two connection errors below were taken with **Test connection**.

![Invalid credentials](images/21-error-invalid-credentials.png)

![Unreachable endpoint](images/22-error-endpoint.png)
