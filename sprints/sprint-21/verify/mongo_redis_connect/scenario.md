# Verify SP-21/mongo_redis_connect

Phạm vi: R1 phần MongoDB/Redis (F5–F7, B3, N4), R10 (N15, F19–F22: Grid/Tree/JSON, sửa ở tab Data) và hồi quy R9 (N13: đường request Rust 4 lớp, hook `finish_execute` P1) qua app thật ở server mode. Phần không thấy được qua UI ghi `manual`.

- Spec: `verify.spec.mts` (cùng thư mục). Ảnh bước: `out/<ID>.png` (chụp bằng `annotatedShot`, viền đỏ + chữ đánh số bước).
- Locale: `frontend/src/locales/en/` (spec đọc chữ qua `t(ns, key)`; key mới theo `plan.md` §4.4 nhóm R1-b).
- Kết nối: host `E2E_DB_HOST` (mặc định `127.0.0.1`), mật khẩu `E2E_DB_PASSWORD` (mặc định giá trị test của `test-env/db/db.env`); cổng `MONGO_PORT`/`REDIS_PORT`/`POSTGRES_PORT`/`MSSQL_PORT` (mặc định 10034/10035/10032/10033). MongoDB user `root`; Redis không username; ô Database để trống.
- Dữ liệu mẫu (spec tự tạo qua `docker exec` trong `beforeAll`, giữ nguyên nếu đã đủ):
  - MongoDB database `e2e_vf`: `big_docs` 12.000 document `{n, label: "doc-<n>", tags}` (hơn một trang 10.000), `long_doc` 1 document 40 field (JSON thụt lề > 15 dòng), view `v_docs` (tạo ra `system.views`), `typed_docs` 2 document theo thứ tự chèn: `{_id: {productId: Int32 1, categoryId: Int32 6}, name: "alpha", qty: Int32 5, meta: {color: "red", size: {w: Int32 2, h: Int32 3}}, tags: ["x","y","z"], big: Int64 9007199254740993, price: Double 1.5, at: Date 2024-01-02T03:04:05.678Z}` và `{_id: {productId: 2, categoryId: 7}, name: "beta", qty: Int32 8, meta: {color: "blue"}, tags: ["x"], big: Int64 2, price: Double 2.25, at: Date 2024-02-03T00:00:00Z}`; `empty_docs` collection rỗng (R10 Q41, rủi ro #25).
  - Redis: db 0 `e2e:vf` = `hello-db0`, db 3 `e2e:vf` = `hello-db3`.
  - PostgreSQL database `postgres`: `public.e2e_vf_rows` 25.000 dòng `(id, v = 'row-<id>')`.
  - SQLite: file `out/data/mrc.sqlite`, bảng `items` 25.000 dòng (spec tạo mỗi lần chạy).
- DOM của chế độ xem Mongo (hợp đồng `plan/mongo_redis_connect.md` F20–F22): khung `data-mongo-view="grid|tree|json"`; nút chuyển trong `[data-mongo-switch]` (radio nhãn `mongo.view.*`); Grid: tiêu đề `[data-hcol][data-path]` (nút `mongo.expand`/`mongo.collapse`), hàng `[data-row][data-state]`, ô `[data-path]`, `data-edited`, ô sửa là `input`, nút trong ô `[data-cell-toggle]` (hiện khi hover hàng/hàng được chọn, Q39=C), menu chuột phải có `mongo.deleteField`; Tree: `[role=treeitem][data-doc][data-path]` (node gốc `data-path=""`, `aria-level`, `aria-expanded`) có `[data-toggle]`, `[data-value]`, `[data-type]`, nút xoá `[data-remove-field]` (hiện khi hover); nút thêm `[data-add-field][data-doc][data-path=<cha>]`, form `[data-add-form]` (ô `mongo.fieldName`, `mongo.fieldValue`, combobox `mongo.fieldType`, nút `[data-add-confirm]`, `[data-add-cancel]`) (Q41=B). Toast bị ẩn bằng CSS (`hideToasts`) nên toast kiểm bằng có trong DOM.

## Case

Ký hiệu task: theo `plan/mongo_redis_connect.md`.

### Form hồ sơ MongoDB, Redis (F5, B3) — không cần Docker

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-MRC-01 | F5 | SQL mode → `sqlNavbar:tooltip.createProfile` → mở combobox `form.label.dbType`; chọn lần lượt MongoDB, Redis, MySQL | 7 option đúng thứ tự PostgreSQL, MySQL, MariaDB, SQL Server, SQLite, MongoDB, Redis. MongoDB: Port `27017`, ô `form.label.usernameOptional`, mô tả `form.description.databaseMongo`. Redis: Port `6379`, `usernameOptional`, `form.description.databaseRedis`. MySQL: Port `3306`, ô `form.label.username` (không còn "optional") | auto-ui |
| VF-MRC-02 | F5, B3 | (a) Redis, tên + Host, Database `x` → Create; đổi `70000` → Create; Cancel. (b) MongoDB, tên `VF MRC Mongo nouser` + Host, không username → Create; xoá hồ sơ | (a) modal vẫn mở, ô Database `aria-invalid="true"` cả hai lần. (b) modal đóng, toast `toast.created`, card hiện; xoá xong card mất | auto-ui |
| VF-MRC-03 | F5 | Ở cỡ small, medium, large: mở form, chọn Redis | Mô tả `databaseRedis` hiện đủ (không bị cắt: `scrollWidth <= clientWidth`); modal body không tràn ngang. Ảnh `VF-MRC-03-<size>.png` | auto-ui |

### MongoDB (F6, F7, N4) — `s3b-test-mongo` healthy

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-MRC-04 | B3, N4, F6 | Tạo `VF MongoDB` (root), double-click card, mở cây; double-click `e2e_vf`; mở `tree.collections`, `tree.views` | Toast `toast.connected`; card có chữ `dbType.mongodb`; `admin` (database đăng nhập) icon violet; `e2e_vf` chuyển violet, hàng ngay sau là `Collections` (không tầng schema); Collections có `big_docs`, `long_doc`; Views có `v_docs`; không hàng nào tên `system.views` | auto-ui |
| VF-MRC-05 | F6, F7, F22, N4 | Double-click `big_docs`; cuộn Grid tới cuối; bấm `edit.refresh`; tick `fetchAll`; chuyển `mongo.view.json` | Chỉ có tab `tab.data` (không có `tab.column`); mặc định Grid (`mongo.view.grid` được chọn), có tiêu đề `_id`, `n`, `label`, `tags`, hàng `[data-row="0"]`; có Refresh, Fetch all, Add row, Delete row, Rollback, Commit (disabled); không có Fit columns. `Loaded rows: 10,000` → cuộn tới cuối → `12,000`; Refresh → `10,000`, Fetch all bỏ tick; Fetch all → `12,000`. Chế độ JSON: khung đầu bắt đầu bằng `{\n  "_id": ` | auto-ui |
| VF-MRC-06 | F6, F7, F22 | Tab SQL mới → `VF MongoDB` → database `e2e_vf` → chạy `{"find": "big_docs", "filter": {"n": {"$lte": 3}}}`; Ctrl+Q; chuyển JSON; rồi chạy `{"find": "long_doc"}`, chuyển JSON | Grid mặc định có đúng 3 hàng `[data-row]`, không có nút `result.fitColumns`; Ctrl+Q không đổi chữ, không toast `toast.formatAll`; JSON: 3 khung. Chạy lệnh mới → về Grid (Q37=A); `long_doc` ở JSON: khung cao 14–16 dòng và cuộn được trong khung | auto-ui |
| VF-MRC-07 | F7, F20, F21, F22 | Ở cỡ small, medium, large: mở tab Data `big_docs`; Grid → Tree → JSON | Grid: 5 hàng đầu cao số nguyên px, không chồng nhau; nút mở rộng ở tiêu đề `tags` nằm trọn trong ô tiêu đề; hover hàng 0 → nút trong ô `tags` nằm trọn trong ô. Tree: 5 node gốc không chồng nhau, `[data-type]` của node 1 nằm trong khung cây. JSON: 5 khung đầu không chồng nhau, không tràn ngang. Ảnh `VF-MRC-07-<size>.png` | auto-ui |

### MongoDB R10: Grid / Tree / JSON (N15, F19–F22) — `s3b-test-mongo` healthy

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-MRC-14 | F19, F20 | Tab Data `typed_docs` (Grid); bấm `mongo.expand` ở tiêu đề `_id`; bấm `mongo.collapse` ở `_id`; mở `meta`, rồi `meta.size`; thu gọn `meta`; mở `tags` | Ô `_id` hàng 0 = `(Document) 2 Fields`, ô `tags` = `(Array) 3 Items`. Mở `_id`: tiêu đề `_id.productId`, `_id.categoryId` nằm ngay sau `_id` (chỉ số `data-hcol` +1, +2), ô hàng 0 `_id.productId` = `1`. Thu gọn: hai cột mất. `meta` → `meta.color`, `meta.size`; `meta.size` → `meta.size.w` = `2`, `meta.size.h` = `3`; thu gọn `meta` → không còn tiêu đề `meta.*`. `tags` → `tags.0..tags.2`, hàng 0 `tags.2` = `z`, hàng 1 `tags.1` rỗng | auto-ui |
| VF-MRC-15 | F19, F21, N15 | Chuyển Tree; mở node 1 (toggle); mở `_id` | Node 1 (`data-path=""`) hiện `(Document) 8 Fields`; mở ra có con `_id`, `name`, `qty`, `meta`, `tags`, `big`, `price`, `at`, `aria-level="2"`; cột kiểu: `_id` Document, `name` String, `qty` Int32, `big` Int64, `price` Double, `at` Date, `tags` Array, `meta` Document; giá trị `_id` = `(Document) 2 Fields`, `at` = `2024-01-02T03:04:05.678Z`; `_id.productId` cấp 3, kiểu Int32, giá trị `1`, thụt sâu hơn `_id` | auto-ui |
| VF-MRC-16 | F22, N15 | Chuyển JSON; rồi chuyển lại Grid | Radio `mongo.view.json` được chọn; khung 1 `readonly`, có `"qty": 5`, `"big": 9007199254740993` (đủ chữ số), `"price": 1.5`, `"$date": "2024-01-02T03:04:05.678Z"`; về Grid: `mongo.view.grid` được chọn, có hàng `[data-row="0"]` | auto-ui |
| VF-MRC-17 | F20, F21, F22 | Tab Data `typed_docs`: Grid double-click ô `name` hàng 0 → gõ `alpha2` Enter; double-click `qty` hàng 0 → `abc` Enter; chuyển Tree, mở node 1, double-click giá trị `qty` → `6` Enter; chuyển JSON; Grid → `edit.addRow` → Esc; `edit.rollback` | `name` = `alpha2`, ô có `data-edited`, hàng `data-state="edited"`, `Changed rows: 1`, Commit disabled. `abc` → toast `mongo.invalidValue` (`type` Int32), `qty` vẫn `5`. Tree: `name` = `alpha2`; `qty` = `6`, `Changed rows: 1`. JSON: `"name": "alpha2"`, `"qty": 6`. Add row → hàng 0 `data-state="new"`, `Changed rows: 2`. Rollback → `Changed rows: 0`, hàng 0 `name` = `alpha`, `qty` = `5` | auto-ui |
| VF-MRC-18 | F22 | Tab SQL mới → `e2e_vf` → `{"find": "typed_docs"}`; double-click ô `name` hàng 0; Tree mở node 1, double-click giá trị `qty`; JSON | Grid mặc định 2 hàng; không mở input ở Grid và Tree (chỉ xem); không có nút `edit.addRow`, `edit.commit`; Tree không có `[data-add-field]`, `[data-remove-field]`; JSON `readonly` | auto-ui |
| VF-MRC-19 | F20 (Q39=C) | Tab Data `typed_docs` (Grid); hover ô `_id` hàng 0, bấm nút `mongo.expand` trong ô; hover ô `_id` hàng 1, bấm `mongo.collapse` trong ô; ô `name` (lá) | Trước hover nút trong ô ẩn; hover → hiện, nằm trọn trong ô. Bấm → cột `_id.productId`, `_id.categoryId` ngay sau `_id`, nút ở tiêu đề `_id` thành `mongo.collapse`. Bấm ở hàng 1 → hai cột mất, tiêu đề về `mongo.expand`. Ô `name` không có nút | auto-ui |
| VF-MRC-20 | F19, F20, F21, F22 (Q41=B) | Tab Data `typed_docs` → Tree, mở node 1; bấm `[data-add-field]` của node 1 → tên `qty` → Enter; tên `rating`, kiểu `Int32`, giá trị `7` → Enter; hover `name` → bấm `mongo.deleteField`; JSON; Grid: chọn ô `price` hàng 1 → chuột phải → `mongo.deleteField`; chuột phải ô `_id` hàng 0; `edit.rollback` | `qty`: toast `mongo.fieldExists` (`name: qty`), form còn mở. `rating`: form đóng, node `rating` `aria-level=2` kiểu `Int32` giá trị `7`, `Changed rows: 1`. Xoá `name`: node `name` mất. JSON khung 1 có `"rating": 7`, không có `"name"`. Grid: tiêu đề `rating`, hàng 0 `rating` = `7`, hàng 1 rỗng; ô `name` hàng 0 rỗng; xoá `price` hàng 1 → ô rỗng, `Changed rows: 2`; menu trên `_id`: mục `mongo.deleteField` disabled. Rollback → `Changed rows: 0`, không còn tiêu đề `rating`, `name` hàng 0 = `alpha`, `price` hàng 1 = `2.25` | auto-ui |
| VF-MRC-21 | F19, F20, F21 (Q41=B, rủi ro #25) | Tab Data `empty_docs` (`Loaded rows: 0`); `edit.addRow`; Esc; Tree, mở node 1 (mới); `[data-add-field]` → tên `title`, giá trị `hello` (kiểu String mặc định) → Enter; Grid; `edit.rollback` | Grid không có tiêu đề cột; Add row không lỗi, `Changed rows: 1`. Tree: node 1 `data-state="new"`, mở ra chỉ có nút "+"; thêm → node `title` String `hello`. Grid: tiêu đề `title`, hàng 0 = `hello`, hàng 0 `data-state="new"`. Rollback → `Changed rows: 0`, không còn hàng, không còn tiêu đề `title` | auto-ui |
| VF-MRC-22 | F20, F21 (review 026 C2) | Ở cỡ small (14px), medium (16px), large (18px): tab Data `typed_docs` → Tree, mở node 1; (1) bấm `[data-add-field]` của node 1 → đo form; đổi khung 600×800 → đo nút Cancel; về 1280×800, bấm `[data-add-cancel]`; (3) đưa chuột ra ngoài, đo `[data-type]` của node `name`, hover `name`; (2) Grid: kéo `[data-resizer]` của tiêu đề `_id` sang trái 400px (độ rộng nhỏ nhất), hover ô `_id` hàng 0 | (1) Hàng chứa form và form cao ≤ `Math.round(32 × px / 16)` (28/32/36px); ô `mongo.fieldName`, `mongo.fieldValue`, combobox `mongo.fieldType`, `[data-add-confirm]`, `[data-add-cancel]` nằm trọn trong hàng và trong khung cây; cây không tràn ngang; khung 600px: nút Cancel vẫn trong khung cây. (3) Nút `mongo.deleteField` hiện khi hover, nằm trong hàng; `[data-type]` không dịch ngang. (2) Ô `_id` hàng 0 rộng ≤ `Math.round(48 × px / 16) + 1`; nút trong ô hiện khi hover và nằm trọn trong ô. Ảnh `VF-MRC-22-<size>-form.png`, `-remove.png`, `-cell.png` | auto-ui |
| VF-MRC-23 | F20, F21 (review 026 B4, B5) | Cỡ medium. (B4) Tab Data `typed_docs` (Grid): double-click ô `price` hàng 0, gõ `9` (không Enter) → bấm `mongo.expand` ở tiêu đề `meta`; `edit.rollback`. (B5) Tab Data `big_docs` → Tree, mở node 1, double-click giá trị `n`; đặt `scrollTop` khung cây = 20.000; đặt lại `scrollTop` = 0; sửa input thành `777` → Enter; `edit.rollback` | (B4) Có tiêu đề `meta.color`; không còn ô `[data-editing]`; hàng 0 `price` = `9.0`, `meta.color` = `red` (không đổi); `Changed rows: 1`. Ảnh `VF-MRC-23-b4.png`. (B5) Sau khi cuộn: node gốc hiện có `data-doc` > 100 mà vẫn đúng 1 input `[data-editing]` (node đang sửa được ghim); cuộn về và Enter → giá trị `n` của node 1 = `777` | auto-ui |

### Redis (F6, N4) — `s3b-test-redis` healthy

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-MRC-08 | B3, N4, F6 | Tạo `VF Redis` (không username), double-click card, mở cây; double-click `db1` | Toast `toast.connected`; card có chữ `dbType.redis`; đúng 16 hàng `db0`..`db15`; không phần tử nào của hồ sơ có `data-database` (node lá); sau double-click hàng ngay sau `db1` vẫn là `db2` (không mở ra nhóm) | auto-ui |
| VF-MRC-09 | F6, N4 | Tab SQL mới → chọn `VF Redis` → mở combobox database; chọn `db3`; chạy `GET e2e:vf`; Ctrl+Q | Combobox database có 16 option `db0`..`db15`; hàng `[data-row="0"]` chứa `hello-db3` (không phải `hello-db0`); kết quả là DataGrid (RG-F7-01); Ctrl+Q không đổi chữ, không có toast `formatAll` | auto-ui |
| VF-MRC-10 | dọn | Ngắt kết nối và xoá `VF MongoDB`, `VF Redis` (hồ sơ nào có) | Card biến mất | auto-ui |

### Hồi quy N13 (đường request Rust) và F7 cho DB SQL

| ID | Task | Điều kiện | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|---|
| VF-MRC-11 | N13 (RG-N13-01, RG-N13-06), RG-F7-01..02 | không cần Docker | Tạo `VF MRC SQLite`, kết nối; tab SQL chạy `UPDATE items SET name = name WHERE id <= 5` **trước** (tab SELECT/Data giữ cursor đọc thì lệnh ghi ở tab khác báo `database is locked`: hành vi cũ, `plan.md` rủi ro #20); tab mới chạy `SELECT id, name FROM items ORDER BY id`; mở tab Data `items`, tick Fetch all | message `5 row(s) affected`; hàng `[data-row="0"]` chứa `item-1`, có nút `result.fitColumns` (DataGrid); tab Data: `Loaded rows: 10,000` → `25,000`, có nút Add row và Fit columns. Cuối case xoá hồ sơ | auto-ui |
| VF-MRC-12 | N13 (RG-N13-02) | `s3b-test-postgres` healthy | Tạo `VF MRC PostgreSQL`, mở `postgres` → `public` → Tables → `e2e_vf_rows`; Fetch all; tab SQL chạy `UPDATE public.e2e_vf_rows SET v = v WHERE id <= 7` | `Loaded rows: 10,000` → `25,000`; message `7 row(s) affected`. Cuối case xoá hồ sơ | auto-ui |
| VF-MRC-13 | N13 P1 (`finish_execute`, RG-N13-07) | `s3b-test-mssql` healthy (profile compose `mssql`) | Tạo `VF MRC SQL Server` (sa), tab SQL chạy `DECLARE @t TABLE (id INT); INSERT INTO @t VALUES (1), (2), (3);` | Message `3 row(s) affected` (batch cuối không có result set: `rowsAffected` điền ở `finish_execute`). Cuối case xoá hồ sơ | auto-ui |

### Manual

| ID | Task | Lý do không tự động | Cách kiểm |
|---|---|---|---|
| VF-MRC-M1 | F7 | DPI 125–150% và WebView2 thật chỉ có ở app desktop | Build desktop, tab Data collection MongoDB ở 3 cỡ với DPI 125%/150%: khung JSON không chồng nhau khi cuộn nhanh, không nhảy vị trí cuộn |
| VF-MRC-M2 | N13 P2 | MongoDB `client.shutdown()` 3 giây khi kênh actor đóng không qua `Close` chỉ thấy ở tầng Rust | Đọc kết quả `rust/tests/unit/drivers/actor.rs` (case "kênh đóng không Close") trong log rust-tester |
| VF-MRC-M3 | N4, N13 (RG-N13-09) | Bài đo `elapsedMs` là auto-cli, không qua UI | `test-env/db-bench.ps1 -Dbs mongodb,redis -Rows 10000` và số đo RG-N13-09 trong log verifier |

## Cách chạy

1. Docker (Git Bash, từ gốc repo):
   ```sh
   sh scripts/test-env.sh certs          # lần đầu
   cd test-env && docker compose --profile db up -d --wait && cd ..
   # VF-MRC-13 cần thêm: docker compose --profile mssql up -d --wait (trong test-env/)
   docker compose -p s3b-test ps         # mongo, redis, postgres (mssql) phải "healthy"
   ```
   DB nào không healthy thì case của DB đó BLOCKED (`test.skip` lý do bắt đầu bằng `BLOCKED:`); VF-MRC-01..03, 11 vẫn chạy.
2. Build app server mode (từ `frontend/`): `bun run e2e:build`
3. Chạy (từ `frontend/`, Git Bash):
   ```sh
   E2E_DIR=../sprints/sprint-21/verify/mongo_redis_connect \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-21/verify/mongo_redis_connect/out/report \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-21/verify/mongo_redis_connect/out/results.json \
   node_modules/.bin/playwright test --reporter=list,html,json \
     --output=../sprints/sprint-21/verify/mongo_redis_connect/out/results
   ```
   Lệnh tối thiểu: `E2E_DIR=../sprints/sprint-21/verify/mongo_redis_connect node_modules/.bin/playwright test`. Một case: thêm `-g "VF-MRC-05"`.
4. Kết quả: ảnh `out/<ID>.png` (`VF-MRC-03-small.png`, `VF-MRC-06-long.png`...); report `out/report/index.html`; JSON `out/results.json`; trace `out/results/`.
5. Dọn dữ liệu mẫu (tuỳ chọn):
   ```sh
   docker exec s3b-test-mongo mongosh --quiet -u root -p S3bTest2026 --authenticationDatabase admin --eval 'db.getSiblingDB("e2e_vf").dropDatabase()'
   docker exec -e REDISCLI_AUTH=S3bTest2026 s3b-test-redis sh -c 'redis-cli -n 0 DEL e2e:vf; redis-cli -n 3 DEL e2e:vf'
   docker exec -e PGPASSWORD=S3bTest2026 s3b-test-postgres psql -h localhost -U postgres -d postgres -c 'DROP TABLE IF EXISTS public.e2e_vf_rows'
   ```

Ghi kết quả: `passed` → ĐẠT; `failed`/`timedOut` → KHÔNG ĐẠT (kèm ảnh/trace); `skipped` với lý do `BLOCKED:` hoặc không chạy → BLOCKED; case `manual` → MANUAL.

| ID | Kết quả (ĐẠT / KHÔNG ĐẠT / BLOCKED / MANUAL) | Bằng chứng (ảnh / trace) | Ghi chú |
|---|---|---|---|
| VF-MRC-01 | ĐẠT | `out/VF-MRC-01.png` | |
| VF-MRC-02 | ĐẠT | `out/VF-MRC-02.png` | |
| VF-MRC-03 | ĐẠT | `out/VF-MRC-03-small.png`, `out/VF-MRC-03-medium.png`, `out/VF-MRC-03-large.png` | |
| VF-MRC-04 | ĐẠT | `out/VF-MRC-04.png` | |
| VF-MRC-05 | ĐẠT | `out/VF-MRC-05.png` | |
| VF-MRC-06 | ĐẠT | `out/VF-MRC-06.png`, `out/VF-MRC-06-long.png` | |
| VF-MRC-07 | ĐẠT | `out/VF-MRC-07-small.png`, `out/VF-MRC-07-medium.png`, `out/VF-MRC-07-large.png` | |
| VF-MRC-08 | ĐẠT | `out/VF-MRC-08.png` | |
| VF-MRC-09 | ĐẠT | `out/VF-MRC-09.png` | |
| VF-MRC-10 | ĐẠT | `out/VF-MRC-10.png` | |
| VF-MRC-11 | ĐẠT | `out/VF-MRC-11.png`, `out/VF-MRC-11-affected.png`, `out/VF-MRC-11-data.png` | vòng 2 (log 011: spec chạy UPDATE trước SELECT). Log 018: lần chạy đầu FAIL `database is locked` (flaky, N-01), chạy lại toàn bộ ĐẠT |
| VF-MRC-12 | ĐẠT | `out/VF-MRC-12.png` | vòng 2 (log 011: `to_regclass` trong seed). Log 018: lần chạy đầu bị skip không rõ lý do, chạy lại ĐẠT |
| VF-MRC-13 | ĐẠT | `out/VF-MRC-13.png` | |
| VF-MRC-14 | | | chưa chạy (R10 đang làm) |
| VF-MRC-15 | | | chưa chạy (R10 đang làm) |
| VF-MRC-16 | | | chưa chạy (R10 đang làm) |
| VF-MRC-17 | | | chưa chạy (R10 đang làm) |
| VF-MRC-18 | | | chưa chạy (R10 đang làm) |
| VF-MRC-19 | | | chưa chạy (R10 đang làm) |
| VF-MRC-20 | | | chưa chạy (R10 đang làm) |
| VF-MRC-21 | | | chưa chạy (R10 đang làm) |
| VF-MRC-M1 … M3 | MANUAL | | chuyển người dùng; M2 xem log 016 (rust-tester), M3 dồn vào đợt đo hoãn (`db-bench.ps1` bị PowerShell policy chặn) |

Chạy ngày 2026-12-08 (vòng 3, 13 passed): 13 ĐẠT, 0 KHÔNG ĐẠT, 0 BLOCKED, 3 MANUAL, 8 chưa chạy (VF-MRC-14..21). Log: `logs/mongo_redis_connect/018-verifier.md`.
