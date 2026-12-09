# Verify SP-21/mysql_mssql_connect (PR #66)

Phạm vi: R1–R3 của sprint-21 (MySQL, MariaDB, SQL Server nối Go/FE), Q14=A, ô "Database type" đổi sang Select. Chỉ hành vi thấy được ở server mode; phần native ghi `manual`.

- Spec: `verify.spec.mts` (cùng thư mục). Ảnh: `out/<ID>.png`.
- Locale: `frontend/src/locales/en/` (spec đọc chữ qua `t(ns, key)`, không ghi cứng).
- Dữ liệu mẫu: database `e2e_vf`, spec tự tạo qua `docker exec` trong `beforeAll` mỗi DB. Nếu `e2e_vf.big_rows` đã đủ 25.000 dòng thì giữ nguyên.
  - MySQL/MariaDB: `parent(a,b,label)` PK (a,b), `uq_parent_label`, `ck_parent_a`; `child` + `fk_child_parent` ON DELETE CASCADE; `idx_child_pa`; view `v_child`; trigger `trg_child_bi`; `big_rows` 25.000 dòng (`v` = `row-<id>`).
  - SQL Server: như trên, nhưng `parent`, `big_rows` ở `dbo`; `child`, `v_child`, `idx_child_pa`, trigger `trg_child_ins` ở schema `sales`.
- Hồ sơ dùng host `E2E_DB_HOST` (mặc định `127.0.0.1`), mật khẩu `E2E_DB_PASSWORD` (mặc định giá trị test của `test-env/db/db.env`), cổng `MYSQL_PORT`/`MARIADB_PORT`/`MSSQL_PORT`/`POSTGRES_PORT` (mặc định 10030/10031/10033/10032), ô Database để trống (dùng database đăng nhập mặc định).

## Case

Ký hiệu task: theo `plan/mysql_mssql_connect.md`.

### Form loại database (F3, Q14)

| ID | Task | Điều kiện | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|---|
| VF-MMC-01 | F3 | không cần Docker | SQL mode → nút `sqlNavbar:tooltip.createProfile` → mở combobox `dbProfileModal:form.label.dbType` | Giá trị đầu = `form.dbType.postgresql`, Port = `5432`; 7 option theo thứ tự PostgreSQL, MySQL, MariaDB, SQL Server, SQLite, MongoDB, Redis (MongoDB, Redis thêm ở branch #3) | auto-ui |
| VF-MMC-02 | F3, B2 | không | Lần lượt chọn MySQL, MariaDB, SQL Server, PostgreSQL | Port 3306/3306/1433/5432; mô tả `form.description.database` với `{{database}}` = `information_schema`/`information_schema`/`master`/`postgres` | auto-ui |
| VF-MMC-03 | F3 | không | MySQL, gõ Port `13306` → MariaDB → SQL Server → PostgreSQL | Port giữ `13306` | auto-ui |
| VF-MMC-04 | F3 (Q14=A) | không | (a) MySQL → SQLite → SQL Server; (b) PostgreSQL, Port `15432` → SQLite → MySQL; (c) tạo hồ sơ SQLite `VF Q14 SQLite` (file rỗng `out/data/mmc.sqlite`), menu chuột phải `contextMenu.edit` → chọn MySQL; sau đó Cancel và xoá hồ sơ | (a) `1433`; (b) `15432`; (c) `3306` | auto-ui |
| VF-MMC-05 | F3 | không | Ở cỡ small, medium, large: mở form, mở dropdown loại | Modal body không tràn ngang (`scrollWidth <= clientWidth`); đủ 7 option, mỗi option nằm trong listbox và chữ không bị cắt. Ảnh `VF-MMC-05-<size>.png` | auto-ui |
| VF-MMC-06 | F3 | không | MySQL, chỉ nhập tên, bấm `form.button.create` | Modal vẫn mở; ô Host `aria-invalid="true"` | auto-ui |

### Hồi quy SQLite / PostgreSQL

| ID | Task | Điều kiện | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|---|
| VF-MMC-07 | F3, F4 (hồi quy) | không | Tạo hồ sơ `VF SQLite` qua Select, kết nối, mở cây; tab SQL chọn hồ sơ | Hàng schema `main` (div class `_row_`, chữ đúng `main`; SQLite không có `data-database` vì `main` là node schema) hiện, ngay sau có nhóm `tree.tables`; thanh tab SQL chỉ có 1 combobox (không có ô chọn database). Cuối case: ngắt và xoá hồ sơ | auto-ui |
| VF-MMC-08 | B2 (hồi quy) | `s3b-test-postgres` healthy | Tạo `VF PostgreSQL` (user `postgres`), kết nối, mở cây | Hàng `[data-database="postgres"]` có icon `stroke="var(--mantine-color-violet-6)"` (đã mở). Cuối case: xoá hồ sơ | auto-ui |

### MySQL (11–19), MariaDB (21–29), SQL Server (31–39)

Mỗi DB một bộ 9 case, cùng bước; `x` = 1 (MySQL), 2 (MariaDB), 3 (SQL Server). Điều kiện: container tương ứng (`s3b-test-mysql`, `s3b-test-mariadb`, `s3b-test-mssql`) healthy và tạo được `e2e_vf`; nếu không, cả bộ `test.skip` với lý do bắt đầu bằng `BLOCKED:`. `beforeEach` tự tạo hồ sơ (`VF MySQL` / `VF MariaDB` / `VF SQL Server`, user `root`/`root`/`sa`) nếu chưa có.

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-MMC-x1 | B2, F3 | Kiểm badge trên card rồi double-click card | Card có chữ `sqlNavbar:dbType.<kind>`; toast `toast.connected` ("Connected to <tên>") | auto-ui |
| VF-MMC-x2 | B2, F4 | Mở cây (`tree.expand`) | Database đăng nhập (`information_schema` / `master`) có icon violet; `e2e_vf` hiện, double-click thì chuyển violet. MySQL/MariaDB: hàng ngay sau `e2e_vf` là `Tables` (cây phẳng). SQL Server: sau `e2e_vf` có hàng `dbo` và `sales`, hàng ngay sau không phải `Tables` | auto-ui |
| VF-MMC-x3 | N2, F4 | Mở các nhóm | Tables: `big_rows`, `parent`, `child`; Views: `v_child`; Indexes: `idx_child_pa`; Triggers: `trg_child_bi` (SQL Server: `trg_child_ins`). SQL Server tìm theo schema: `dbo` có `big_rows`, `parent`; `sales` có các object còn lại | auto-ui |
| VF-MMC-x4 | N3, B2 | Double-click `big_rows` → tab Data; tick `tableStructure:fetchAll`; bấm `edit.refresh` | `Loaded rows: 10,000` và ô `row-1`; sau Fetch all: `Loaded rows: 25,000`; sau Refresh: `Loaded rows: 10,000` và checkbox bỏ tick | auto-ui |
| VF-MMC-x5 | N2 | Bảng `parent`: tab Column, Constraint, Source; bảng `child`: tab FK, Index | Column có `label`; Constraint có `uq_parent_label`, `ck_parent_a`; Source: MySQL/MariaDB chứa ``CREATE TABLE `parent` ``, SQL Server hiện `noSource`; FK: bảng tham chiếu `parent` (SQL Server `dbo.parent`) và `CASCADE`; Index có `idx_child_pa` | auto-ui |
| VF-MMC-x6 | B2, F4 | `common:tab.add` → chọn hồ sơ → combobox thứ 2 chọn `e2e_vf` → chạy `SELECT DATABASE()` (SQL Server `DB_NAME()`) cùng `COUNT(*)` của `big_rows` | Thanh tab có 2 combobox; hàng `[data-row="0"]` chứa `e2e_vf` và `25000` | auto-ui |
| VF-MMC-x7 | F4 | Tab mới chọn hồ sơ, gõ câu có định danh `` `v` `` (SQL Server `[v]`), Ctrl+Q | Toast `sqlTab:toast.formatAll`; editor có hơn 1 `.cm-line`, vẫn chứa định danh; không có `toast.formatError` | auto-ui |
| VF-MMC-x8 | B2, F4 | Chuột phải hàng `e2e_vf` → `contextMenu.closeDatabase` | Icon về `var(--mantine-color-dimmed)`; hàng ngay sau không còn là `Tables` (SQL Server: `dbo`) | auto-ui |
| VF-MMC-x9 | dọn | Ngắt kết nối (nếu có) rồi `contextMenu.delete` → OK | Card biến mất | auto-ui |

### Manual

| ID | Task | Lý do không tự động | Cách kiểm |
|---|---|---|---|
| VF-MMC-M1 | F4 | Màu cú pháp theo dialect (MySQL/MariaSQL/MSSQL) cần mắt người | Gõ `` SELECT `a` `` (MySQL), `SELECT [a]` (SQL Server): định danh tô màu như chuỗi định danh, không báo lỗi |
| VF-MMC-M2 | F3 | DPI 125–150% và WebView2 thật chỉ có ở app desktop | Build desktop, mở form ở 3 cỡ với DPI 125% và 150%: ô Select và dropdown không bị cắt |
| VF-MMC-M3 | N3 | Bài đo `elapsedMs` đọc dòng là auto-cli (db-bench), không qua UI | Theo mục Driver của `docs/conventions/rust.md`, so với số đo trong log sprint |
| VF-MMC-M4 | C2 (low) | Comment Go còn mở, chỉ đọc code | Reviewer đọc lại comment theo checkpoint |

## Cách chạy

1. Docker (Git Bash, từ gốc repo):
   ```sh
   sh scripts/test-env.sh certs          # lần đầu: compose mount chứng chỉ TLS
   cd test-env && docker compose --profile db --profile mssql up -d --wait && cd ..
   docker compose -p s3b-test ps         # mysql, mariadb, postgres, mssql phải "healthy"
   ```
   Chỉ có vài DB thì chỉ bộ case của DB đó chạy; DB thiếu cho kết quả BLOCKED.
2. Build app server mode (từ `frontend/`): `bun run e2e:build`
3. Chạy (từ `frontend/`, Git Bash):
   ```sh
   E2E_DIR=../sprints/sprint-21/verify/mysql_mssql_connect \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-21/verify/mysql_mssql_connect/out/report \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-21/verify/mysql_mssql_connect/out/results.json \
   node_modules/.bin/playwright test --reporter=list,html,json \
     --output=../sprints/sprint-21/verify/mysql_mssql_connect/out/results
   ```
   Lệnh tối thiểu (report về chỗ mặc định `frontend/e2e/.run/`): `E2E_DIR=../sprints/sprint-21/verify/mysql_mssql_connect node_modules/.bin/playwright test`. Chạy một case: thêm `-g "VF-MMC-14"`.
4. Kết quả:
   - Ảnh: `out/<ID>.png` (`VF-MMC-05-small.png`, `VF-MMC-x5-parent.png`...).
   - Report HTML: `out/report/index.html`; JSON: `out/results.json`; trace/ảnh lỗi/video: `out/results/`.
   - `out/` đã nằm trong `.gitignore` (`sprints/*/verify/*/out/`).
5. Dọn dữ liệu mẫu (tuỳ chọn):
   ```sh
   docker exec s3b-test-mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -e "DROP DATABASE IF EXISTS e2e_vf"'
   docker exec s3b-test-mariadb sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -uroot -e "DROP DATABASE IF EXISTS e2e_vf"'
   docker exec s3b-test-mssql sh -c '/opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -Q "ALTER DATABASE e2e_vf SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE e2e_vf"'
   ```

Ghi kết quả: `passed` → ĐẠT; `failed`/`timedOut` → KHÔNG ĐẠT (kèm ảnh/trace); `skipped` với lý do `BLOCKED:` hoặc không chạy → BLOCKED; case `manual` → MANUAL (người kiểm điền).

| ID | Kết quả (ĐẠT / KHÔNG ĐẠT / BLOCKED / MANUAL) | Bằng chứng (ảnh / trace) | Ghi chú |
|---|---|---|---|
| VF-MMC-01 | ĐẠT | out/VF-MMC-01.png | |
| VF-MMC-02 | ĐẠT | out/VF-MMC-02.png | |
| VF-MMC-03 | ĐẠT | out/VF-MMC-03.png | |
| VF-MMC-04 | ĐẠT | out/VF-MMC-04.png | |
| VF-MMC-05 | ĐẠT | out/VF-MMC-05-{small,medium,large}.png | |
| VF-MMC-06 | ĐẠT | out/VF-MMC-06.png | |
| VF-MMC-07 | ĐẠT | out/VF-MMC-07.png | ĐẠT ở vòng 3, sau khi planner sửa selector hàng `main` SQLite trong spec |
| VF-MMC-08 | ĐẠT | out/VF-MMC-08.png | |
| VF-MMC-11 … 19 (MySQL) | ĐẠT | out/VF-MMC-1x.png (kèm 15-parent) | 9/9 |
| VF-MMC-21 … 29 (MariaDB) | ĐẠT | out/VF-MMC-2x.png (kèm 25-parent) | 9/9 |
| VF-MMC-31 … 39 (SQL Server) | ĐẠT | out/VF-MMC-3x.png | 9/9 |
| VF-MMC-M1 … M4 | MANUAL | | Chuyển người dùng kiểm tay |

Chạy ngày 2026-12-07 (vòng 3): 35 ĐẠT, 0 KHÔNG ĐẠT, 0 BLOCKED, 4 MANUAL. Log: `logs/mysql_mssql_connect/020-verifier.md`.
