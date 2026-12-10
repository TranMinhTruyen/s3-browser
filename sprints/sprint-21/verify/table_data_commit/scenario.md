# Verify SP-21/table_data_commit

Phạm vi: N14 (SQLite bật WAL, rủi ro #20, Q26–Q28), Commit R2 (N5, N6, N7, B4, F8, F9; Q4–Q7) và hộp chọn ngày giờ R11 (F23–F25; Q59–Q63) qua app thật ở server mode. Phủ mục "Tiêu chí xong của branch" của `plan/table_data_commit.md`; phần không dựng được bằng test-env ghi `manual`.

- Spec: `verify.spec.mts` (cùng thư mục). Ảnh bước: `out/<ID>.png` (chụp bằng `annotatedShot`, viền đỏ + chữ đánh số bước), viewport 1920x1080.
- Locale: `frontend/src/locales/en/` qua `t(ns, key)`: key mới `plan.md` §4.4 nhóm R2 (`tableStructure:edit.commitReadOnly`), §4.3 (`messages/ipcMessage:db.DBS001`, `db.DBE024`, `db.DBW001`; `components/modals/confirmModal:confirmCode.C000018`). Toast bị ẩn bằng CSS (`hideToasts`), kiểm chữ trong khung `[data-sonner-toaster]`.
- DOM lưới SQL (`DataGrid`): hàng `[data-row=N]` theo chỉ số trong lưới (dòng mới đứng trước dòng đã tải), ô `[data-col=M]`, cột số dòng `[data-col="-1"]` (bấm để chọn hàng, Ctrl để chọn thêm), ô đang sửa `[data-editing] input`. DOM MongoDB: như `verify/mongo_redis_connect/scenario.md` (Grid `[data-path]`, Tree `[role=treeitem][data-doc][data-path]`, `[data-type]`, nút `[data-add-field]`, form `[data-add-form]`).
- Kết nối DB mạng: host `E2E_DB_HOST` (mặc định `127.0.0.1`), mật khẩu `E2E_DB_PASSWORD` (mặc định giá trị test của `test-env/db/db.env`), cổng `POSTGRES_PORT`/`MYSQL_PORT`/`MARIADB_PORT`/`MSSQL_PORT`/`MONGO_PORT` (mặc định 10032/10030/10031/10033/10034). Ô Database để trống.
- Dữ liệu (spec tạo lại mỗi case, sau khi đã xoá hồ sơ của case để ngắt connection còn giữ bảng):
  - SQLite `out/data/tdc.sqlite`: `items` 25.000 dòng `(id, name = 'item-<id>')` (VF-TDC-01).
  - SQLite `out/data/tdc_commit.sqlite`: `people (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, note TEXT)` = `(1,'ann',NULL), (2,'bob','b'), (3,'cid','c'), (4,'dan','d')` (VF-TDC-02..05; đọc lại bằng `node:sqlite` read-only).
  - PostgreSQL database `postgres`: `public.e2e_tdc_people (id INT PRIMARY KEY, name TEXT NOT NULL UNIQUE, qty INT, data BYTEA)`; MySQL/MariaDB database `e2e_tdc`: `people (id INT PRIMARY KEY, name VARCHAR(30) NOT NULL UNIQUE, qty INT)`; SQL Server database `e2e_tdc`: `dbo.people` cùng cột (NVARCHAR). Cả bốn: `(1,'ann',1), (2,'bob',2), (3,'cid',3)`. Kiểm lại bằng client trong container (`docker exec`).
  - MongoDB (standalone) database `e2e_tdc`: `commit_docs` = `{_id: Int32 1, name: 'alpha', qty: Int32 5, big: Int64 9007199254740993, price: Double 1.5, at: Date 2024-01-02T03:04:05.678Z}`, `{_id: 2, name: 'beta', qty: Int32 8}`, `{_id: 3, name: 'gamma', qty: Int32 9}`; `commit_uniq` (unique index `name`) = `{_id: 1, name: 'a'}`, `{_id: 2, name: 'b'}`, `{_id: 3, name: 'c'}`. Kiểm lại bằng `mongosh`.
- R11 (VF-TDC-12..19): key `plan.md` §4.4 nhóm R11 (`tableStructure:edit.pickDateTime` = tên nút "...", `picker.today`, `picker.hours|minutes|seconds` = label ô giờ), `common:button.OK|cancel`. Hộp = `role=dialog` có `[data-date-time-picker]`; nút "..." chỉ có trong ô đang sửa `[data-editing]` (Grid SQL/Mongo) hoặc `[data-value][data-editing]` (Tree). Lịch tiếng Anh: tiêu đề tháng `January 2024`, ngày là nút trong `table` có chữ là số ngày (tên truy cập dạng `15 January 2024` theo locale nên spec không khớp theo tên), bỏ nút `[data-outside]`/`[data-hidden]` của tháng kề, sau khi bấm nút có `data-selected` (spec chỉ chọn ngày 7–24). VF-TDC-12, 13, 19 độc lập (không serial), mỗi case tự tạo lại `tdc_dates.sqlite` và hồ sơ. Dữ liệu (spec tự tạo, không sửa `test-env/`):
  - SQLite `out/data/tdc_dates.sqlite`: `moments (id INTEGER PRIMARY KEY, d DATE, dt DATETIME, ts TIMESTAMP, iso DATETIME, note TEXT, t TIME)` = `(1,'2024-01-02','2024-01-02 03:04:05','2024-01-02 03:04:05.123','2024-01-02T03:04:05Z','n','03:04:05')`, `(2,NULL,NULL,NULL,NULL,'m',NULL)`, `(3,'not-a-date',1704164645,NULL,NULL,'u',NULL)`; hồ sơ `VF TDC Dates`.
  - PostgreSQL `public.e2e_tdc_dates (id INT PK, d DATE, t TIME, tz TIMETZ, ts TIMESTAMP, tstz TIMESTAMPTZ)` = `(1,'2024-01-02','03:04:05','03:04:05+07','2024-01-02 03:04:05.5','2024-01-02 03:04:05+00')`. MySQL/MariaDB `e2e_tdc.dates (id INT PK, d DATE, t TIME, dt DATETIME, ts TIMESTAMP NULL, y YEAR)` = `(1,'2024-01-02','03:04:05','2024-01-02 03:04:05','2024-01-02 03:04:05',2024)`. SQL Server `e2e_tdc.dbo.dates (id INT PK, d DATE, t TIME(0), dt DATETIME, sdt SMALLDATETIME, dt2 DATETIME2(3), dto DATETIMEOFFSET(0))` = `(1,'2024-01-02','03:04:05','2024-01-02 03:04:05.123','2024-01-02 03:04:00','2024-01-02 03:04:05.123','2024-01-02 03:04:05 +07:00')`. Hồ sơ dùng chung với VF-TDC-06..09.
  - MongoDB: `commit_docs` như trên (`at` Date `2024-01-02T03:04:05.678Z`).
- Một case dừng giữa chừng có thể để hồ sơ còn kết nối và giữ bảng (DROP chờ khoá): khởi động lại app server mode rồi chạy lại.

## Case

Ký hiệu task: theo `plan/table_data_commit.md`.

### SQLite WAL (N14) — không cần Docker

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-TDC-01 | N14 (Q26, Q28; RG-N14-04) | Tạo hồ sơ `VF TDC SQLite` trỏ `tdc.sqlite`, kết nối. Tab SQL 1 chạy `SELECT id, name FROM items ORDER BY id` (trang đầu 10.000: cursor còn giữ). Tab SQL 2 chạy `UPDATE items SET name = 'changed-' \|\| id WHERE id <= 5`. Xoá hồ sơ | Tab 1 có `[data-row="0"]` chứa `item-1`. Tab 2: `5 row(s) affected` trong **4,5 giây** kể từ lúc bấm Execute (trước N14: 5 giây rồi `database is locked`); không có chữ `database is locked`. Sau khi xoá hồ sơ: `tdc.sqlite-wal` mất trong 15 giây; `PRAGMA journal_mode` = `wal`; `id = 1` có `name = 'changed-1'` | auto-ui |

### Commit SQLite (N5, B4, F8) — không cần Docker

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-TDC-02 | N5, B4, F8 (Q6, Q7) | Hồ sơ `VF TDC Commit` → tab Data `people`. Sửa name hàng 0 `ann2`, note hàng 1 `b2`; Add row, Esc, nhập id `10`, name `eve` → Commit | Trước Commit `Changed rows: 3`. Commit **không** mở dialog; toast `db.DBS001` "Committed 3 change(s)."; `Changed rows: 0`; `Loaded rows: 5`; ô name hàng 0 `ann2`. File: `1:ann2:NULL,2:bob:b2,3:cid:c,4:dan:d,10:eve:NULL`. Ảnh `VF-TDC-02.png`, `VF-TDC-02-done.png` | auto-ui |
| VF-TDC-03 | F8 (Q7), N5 | Chọn hàng 2, Ctrl+hàng 3 (cột số dòng) → Delete row → Commit → Cancel → Commit → OK | Dialog chữ `C000018` "Commit 2 change(s)? 2 row(s) will be deleted.". Cancel: dialog đóng, `Changed rows: 2`, file không đổi. OK: toast "Committed 2 change(s).", `Changed rows: 0`, `Loaded rows: 2`; file `1:ann:NULL,2:bob:b`. Ảnh `VF-TDC-03.png`, `VF-TDC-03-done.png` | auto-ui |
| VF-TDC-04 | N5, B4, F8 | Sửa name hàng 0 `zed`, hàng 1 `cid` (trùng UNIQUE) → Commit → Rollback | Toast bắt đầu `Cannot update row [id=2]` (`db.DBE024`), có chữ `UNIQUE`; `Changed rows: 2`, ô hàng 0 vẫn `zed`, Commit bật; file không đổi (rollback cả câu 1). Rollback → `Changed rows: 0`. Ảnh `VF-TDC-04.png` | auto-ui |
| VF-TDC-05 | F8 (Q5), §4.4 `edit.commitReadOnly` | Ở từng cỡ small, medium, large: hồ sơ `VF TDC ReadOnly` (tick `form.label.readOnly`) → tab Data `people` → sửa 1 ô → hover nút Commit → Rollback → xoá hồ sơ; cuối case đặt lại medium | Commit `disabled` dù `Changed rows: 1`; tooltip "The profile is read-only." hiện, nằm trong khung nhìn theo chiều ngang. File không đổi. Ảnh `VF-TDC-05-small.png`, `-medium.png`, `-large.png` | auto-ui |

### Commit DB mạng SQL (N5, N6, B4, F8) — Docker test-env

Cùng kịch bản cho 4 DB: sửa name hàng 0 (id 1) `ann2`; sửa qty hàng 1 (id 2); chọn hàng 2 (id 3) → Delete row; Add row, Esc, id `10`, name `dan` → Commit → dialog `C000018` "Commit 4 change(s)? 1 row(s) will be deleted." (ảnh `<ID>.png`) → OK → toast "Committed 4 change(s).", `Changed rows: 0`, `Loaded rows: 3` (ảnh `<ID>-done.png`) → so dữ liệu server dạng `id:name:qty` theo id.

| ID | Task | Điều kiện | Khác biệt | Mong đợi server | Chế độ |
|---|---|---|---|---|---|
| VF-TDC-06 | N5, N6b (PG, Q52), F8 | `s3b-test-postgres` healthy (profile `db`) | qty `2.0` (cột INT; trước N6b: failure "invalid input syntax for type integer"); thêm sửa ô `data` (bytea) hàng 0 thành `0x0aff` | `1:ann2:1:0aff,2:bob:2:,10:dan:NULL:` (cột 4 = hex của `data`) | auto-ui |
| VF-TDC-07 | N6 (MySQL), F8 | `s3b-test-mysql` healthy (profile `db`) | qty `2.0` (cùng giá trị, chữ khác): N6 đếm dòng khớp, không báo "matched 0" | `1:ann2:1,2:bob:2,10:dan:NULL` | auto-ui |
| VF-TDC-08 | N6 (MariaDB), F8 | `s3b-test-mariadb` healthy (profile `db`) | như VF-TDC-07 | `1:ann2:1,2:bob:2,10:dan:NULL` | auto-ui |
| VF-TDC-09 | N6, N6b (SQL Server, Q51), F8 | `s3b-test-mssql` healthy (profile `mssql`) | qty `2.0` (trước N6b: Msg 245 "Conversion failed"); schema `dbo`. NULL vào cột nhị phân (Q50) chỉ kiểm ở Rust (`mssql_commit.rs`) | `1:ann2:1,2:bob:2,10:dan:NULL` | auto-ui |

### Commit MongoDB (N7, B4, F9; Q4) — `s3b-test-mongo` healthy (profile `db`, standalone)

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-TDC-10 | N7, F9 (§4.1.6) | Collection `commit_docs` (Grid): qty hàng 0 `5` → `6`; chọn hàng 2 (gamma) → Delete row; Add row, Esc; Tree: mở document 0 (mới), "+" thêm `name` String `delta` → Commit → OK | Dialog "Commit 3 change(s)? 1 row(s) will be deleted.". Toast "Committed 3 change(s).", `Changed rows: 0`, `Loaded rows: 3`, Grid qty hàng 0 `6`; Tree: `qty` kiểu `Int32`, `big` kiểu `Int64`. Server: qty Int32 = 6, big Int64 = 9007199254740993, price Double, at Date, không còn `_id 3`, document `delta` có `_id` ObjectId (`[1,1,1,0,1]`). Ảnh `VF-TDC-10.png`, `VF-TDC-10-done.png` | auto-ui |
| VF-TDC-11 | N7, B4, F8 bước 3 (Q4 standalone) | Collection `commit_uniq` (Grid): name hàng 0 `a` → `a2`, hàng 1 `b` → `c` (trùng unique index) → Commit | Toast bắt đầu `Cannot update row [_id=` (`db.DBE024`) và toast `db.DBW001` "1 change(s) before it were already saved …"; lưới nạp lại: `Changed rows: 0`, name hàng 0 `a2`, hàng 1 `b`. Server: `a2` đã ghi, `_id 2` vẫn `b` (`[1,1]`). Ảnh `VF-TDC-11.png` | auto-ui |
| VF-TDC-M1 | N7 (replica set) | test-env MongoDB là standalone, không dựng replica set ở server mode | Với replica set 1 node: kịch bản VF-TDC-11 cho toast DBE024 **không** có DBW001, `Changed rows` giữ 2, server không đổi document nào. Phủ ở Rust: `rust/tests/mongo_commit.rs` (case mới N7, container replica set riêng) | manual |

### Hộp chọn ngày giờ (R11: F23–F25)

| ID | Task | Điều kiện / Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-TDC-12 | F23, F24 (Q59, Q61=A, Q62=B) | Không Docker; case độc lập (tự tạo lại `tdc_dates.sqlite` + hồ sơ qua `freshDatesTable`). Chọn ngày bằng `dayButton` (nút trong `table` có chữ là số ngày, bỏ `[data-outside]`/`[data-hidden]`, sau khi bấm có `data-selected`). Tab Data `moments`: double-click ô `dt` hàng 0 → "..." → chọn ngày 15, giờ 10:20:30 → OK; ô `iso` hàng 0 → ngày 20; ô `ts` hàng 0 → ngày 12; ô `d` hàng 0 → ngày 18; ô `d` hàng 1 (NULL) → "..." → Cancel; ô `dt` hàng 1 (NULL) → "..." → Today → OK; mở editor ô `note`, `t` hàng 0 → Esc; ô `d` hàng 2 (`not-a-date`) → "..." → OK; ô `dt` hàng 2 (`1704164645`) → "..." → OK; Commit | Ô `dt` có nút "..." (ảnh `VF-TDC-12.png`); hộp có lịch `January 2024` + 3 ô giờ (giờ `03`) (`VF-TDC-12-dialog.png`); ô hiện `2024-01-15 10:20:30`, `2024-01-20T03:04:05Z` (giữ `T`, `Z`), `2024-01-12 03:04:05.123` (giữ `.123`); hộp của ô DATE không có ô giờ, ô hiện `2024-01-18`; Cancel: ô vẫn `NULL`, `Changed rows: 1`; Today: ô `<hôm nay> HH:MM:SS`, `Changed rows: 2`; ô TEXT, SQLite TIME không có nút; Q62=B: ô `d` = `not-a-date` và ô `dt` = `1704164645` (hàng 2) **có** nút, hộp mở ở tháng hiện tại (`VF-TDC-12-unparsed.png`), OK không chọn gì → ô thành `<hôm nay>` và `<hôm nay> HH:MM:SS`, `Changed rows: 3` (`VF-TDC-12-edited.png`). Commit: toast "Committed 3 change(s)."; file: hàng 1 `[1,'2024-01-18','2024-01-15 10:20:30','2024-01-12 03:04:05.123','2024-01-20T03:04:05Z']`, hàng 2 `d` NULL + `dt` hôm nay, hàng 3 `d` hôm nay + `dt` hôm nay (ghi đè) | auto-ui |
| VF-TDC-13 | F23, F24 (3 cỡ) | Không Docker; case độc lập (tự tạo lại dữ liệu ở mỗi cỡ qua `freshDatesTable`). Ở small, medium, large: tab Data `moments` → double-click ô `dt` hàng 0 → "..." → Cancel; cuối case đặt lại medium | Nút nằm trong khung ô đang sửa, input vẫn `2024-01-02 03:04:05` (`VF-TDC-13-<cỡ>-cell.png`); hộp nằm trọn trong viewport 1920x1080, Today, ô giây, Cancel, OK đều trong khung nhìn (`VF-TDC-13-<cỡ>.png`); Cancel không đổi ô | auto-ui |
| VF-TDC-14 | F23, F24 (PostgreSQL) | `s3b-test-postgres` healthy. Chọn ngày bằng `dayButton`. Tab Data `e2e_tdc_dates`: ô `id` không nút; `d` → ngày 9; `t` → giờ 11; `tz` → giờ 11; `ts` → ngày 9; `tstz` → ngày 9 → Commit | Hộp mở ở giá trị ô (lịch `January 2024`, giờ `03`); `d` chỉ lịch, `t`/`tz` chỉ giờ, `ts`/`tstz` cả hai; ô: `2024-01-09`, `11:04:05`, `11:04:05+07`, `2024-01-09 03:04:05.5`, `2024-01-09 03:04:05+00`; toast "Committed 1 change(s)."; server `2024-01-09\|11:04:05\|11:04:05+07\|2024-01-09 03:04:05.5\|2024-01-09 03:04:05` (`tstz` đọc theo UTC) | auto-ui |
| VF-TDC-15 | F23, F24 (MySQL) | `s3b-test-mysql` healthy. Chọn ngày bằng `dayButton`. Tab Data `e2e_tdc.dates`: `id`, `y` (YEAR) không nút; `d` → ngày 9; `t` → giờ 11; `dt`, `ts` → ngày 9 → Commit | Hộp đúng loại; ô `2024-01-09`, `11:04:05`, `2024-01-09 03:04:05` ×2; server `2024-01-09\|11:04:05\|2024-01-09 03:04:05\|2024-01-09 03:04:05` | auto-ui |
| VF-TDC-16 | F23, F24 (MariaDB) | `s3b-test-mariadb` healthy; như VF-TDC-15 | như VF-TDC-15 | auto-ui |
| VF-TDC-17 | F23, F24 (SQL Server) | `s3b-test-mssql` healthy (profile `mssql`). Chọn ngày bằng `dayButton`. Tab Data `dbo.dates`: `id` không nút; `d` → ngày 9; `t` → giờ 11; `dt`, `sdt`, `dt2`, `dto` → ngày 9 → Commit | Ô `2024-01-09`, `11:04:05`, `2024-01-09 03:04:05.123`, `2024-01-09 03:04:00`, `2024-01-09 03:04:05.123`, `2024-01-09 03:04:05 +07:00` (giữ offset); server cùng giá trị (`dto` = style 120 + `DATENAME(TZOFFSET)`) | auto-ui |
| VF-TDC-18 | F23, F25 (Q60, Q63=A) | `s3b-test-mongo` healthy. Chọn ngày bằng `dayButton`. `commit_docs` Grid: ô `name` hàng 0 không nút; ô `at` → "..." → ngày 9; Tree: node 0 `name` không nút; `at` → "..." → giờ 10 → Commit | Hộp tháng `January 2024`, giờ `03` (UTC như ô); Grid `at` = `2024-01-09T03:04:05.678Z`, `data-edited="true"` (`VF-TDC-18.png`); Tree `at` = `2024-01-09T10:04:05.678Z` (`VF-TDC-18-tree.png`); toast "Committed 1 change(s)."; server `at` kiểu date = `ISODate('2024-01-09T10:04:05.678Z')` | auto-ui |
| VF-TDC-19 | F24 (RG-F23-01..03) | Không Docker; case độc lập (tự tạo lại dữ liệu qua `freshDatesTable`). Tab Data `moments`: double-click ô `note` hàng 0, gõ `n2`, bấm ô khác (blur) → Rollback. Tab SQL mới `SELECT id, dt FROM moments ORDER BY id` → double-click ô `dt` hàng 0 | Ô `note` không có nút; blur lưu `n2`, `Changed rows: 1`, không mở hộp (`VF-TDC-19.png`); kết quả tab SQL không có `[data-editing]`, không có nút "..." (`VF-TDC-19-result.png`) | auto-ui |

## Cách chạy

1. Docker (case 06–11): `docker compose -f test-env/docker-compose.yml --profile db --profile mssql up -d --wait` (chỉ `--profile db` khi không chạy VF-TDC-09). Container không healthy thì case đó `BLOCKED` (spec `test.skip` kèm lý do).
2. Build app server mode (từ `frontend/`): `bun run e2e:build`
3. Chạy (từ `frontend/`, Git Bash):
   ```sh
   E2E_DIR=../sprints/sprint-21/verify/table_data_commit \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-21/verify/table_data_commit/out/report \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-21/verify/table_data_commit/out/results.json \
   node_modules/.bin/playwright test --reporter=list,html,json \
     --output=../sprints/sprint-21/verify/table_data_commit/out/results
   ```
   Một case: thêm `-g "VF-TDC-02"`; nhóm không Docker: `-g "VF-TDC-0[1-5]"`; R11: `-g "VF-TDC-1[2-9]"` (không Docker: `-g "VF-TDC-1[239]"`; 14–16, 18 cần `--profile db`, 17 cần `--profile mssql`).
4. Kết quả: ảnh `out/VF-TDC-*.png`; report `out/report/index.html`; JSON `out/results.json`; trace `out/results/`.

## Kết quả

Ngày chạy: 2026-12-10. Log: logs/table_data_commit/037-verifier.md (chạy lại toàn bộ VF-TDC-01..19 vòng 6 sau R12, 3 cỡ).

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-TDC-01 | ĐẠT | out/VF-TDC-01.png | vòng 6 |
| VF-TDC-02 | ĐẠT | out/VF-TDC-02.png, out/VF-TDC-02-done.png | vòng 6 |
| VF-TDC-03 | ĐẠT | out/VF-TDC-03.png, out/VF-TDC-03-done.png | vòng 6 |
| VF-TDC-04 | ĐẠT | out/VF-TDC-04.png | vòng 6 |
| VF-TDC-05 | ĐẠT | out/VF-TDC-05-small.png, -medium.png, -large.png | vòng 6 |
| VF-TDC-06 | ĐẠT | out/VF-TDC-06.png, out/VF-TDC-06-done.png | vòng 6 |
| VF-TDC-07 | ĐẠT | out/VF-TDC-07.png, out/VF-TDC-07-done.png | vòng 6 |
| VF-TDC-08 | ĐẠT | out/VF-TDC-08.png, out/VF-TDC-08-done.png | vòng 6 |
| VF-TDC-09 | ĐẠT | out/VF-TDC-09.png, out/VF-TDC-09-done.png | vòng 6 |
| VF-TDC-10 | ĐẠT | out/VF-TDC-10.png, out/VF-TDC-10-done.png | vòng 6 |
| VF-TDC-11 | ĐẠT | out/VF-TDC-11.png | vòng 6 |
| VF-TDC-M1 | MANUAL | | chuyển người dùng (replica set) |
| VF-TDC-12 | ĐẠT | out/VF-TDC-12-dialog.png, out/VF-TDC-12.png, out/VF-TDC-12-edited.png, out/VF-TDC-12-unparsed.png | vòng 6 |
| VF-TDC-13 | ĐẠT | out/VF-TDC-13-small.png, -medium.png, -large.png (+ `-cell`) | vòng 6 |
| VF-TDC-14 | ĐẠT | out/VF-TDC-14.png, out/VF-TDC-14-done.png | vòng 6 |
| VF-TDC-15 | ĐẠT | out/VF-TDC-15.png, out/VF-TDC-15-done.png | vòng 6 |
| VF-TDC-16 | ĐẠT | out/VF-TDC-16.png, out/VF-TDC-16-done.png | vòng 6 |
| VF-TDC-17 | ĐẠT | out/VF-TDC-17.png, out/VF-TDC-17-done.png | vòng 6 |
| VF-TDC-18 | ĐẠT | out/VF-TDC-18.png, out/VF-TDC-18-tree.png | vòng 6 |
| VF-TDC-19 | ĐẠT | out/VF-TDC-19.png, out/VF-TDC-19-result.png | vòng 6 |
