# Verify SP-21/sql_editor_hints

Phạm vi: R7 (Q10, Q12, Q77) gợi ý trong editor tab SQL: SQL theo dialect (schema, bảng/view, cột kèm kiểu), MongoDB (collection, method, method con trỏ, hàm giá trị), Redis (tên lệnh + cú pháp), nạp lại khi Refresh/DDL, đóng database trên cây. Phủ F11, F12 và mục "Tiêu chí xong của branch" của `plan/sql_editor_hints.md`. App thật ở server mode, gõ từng phím để popup tự mở.

- Spec: `verify.spec.mts` (cùng thư mục). Ảnh bước: `out/<ID>-NN.png` (chụp bằng `annotatedShot`, viền đỏ + chữ đánh số bước), viewport 1920x1080.
- Locale: `frontend/src/locales/en/` qua `t(ns, key)`: `pages/sql/sqlNavbar` (`contextMenu.closeDatabase`, `contextMenu.refresh`, `tree.expand`, `tree.collapse`, `tooltip.createProfile`), `pages/sql/sqlTab` (`tooltip.execute`), `pages/sql/modals/dbProfileModal` (`form.*`), `common` (`tab.add`). Không có key i18n mới. Chữ gợi ý (tên bảng, cột, method, lệnh Redis) không qua i18n.
- Popup gợi ý: `.cm-tooltip-autocomplete`, dòng `[role="option"]`, nhãn `.cm-completionLabel`, kiểu/cú pháp `.cm-completionDetail` (DOM của CodeMirror, không có role/label khác để chọn). Chấp nhận gợi ý bằng bấm chuột vào dòng (Enter chỉ xuống dòng).
- Metadata nạp bất đồng bộ nên mỗi bước "gõ → thấy popup" gõ lại tới 45 giây (`toPass`); bước "không có popup" chờ 1,5 giây rồi kiểm.
- Dữ liệu (tạo bằng `docker exec` trong `beforeAll`, tạo lại mỗi lần chạy): database `e2e_seh` trên PostgreSQL (`customers`, `orders` có `id integer`, `customer_id integer`, `total numeric(10,2)`; schema `audit` có `logs`; bảng `"Order Items"`), MySQL và SQL Server (`customers`, `orders`; SQL Server schema `dbo`), MongoDB (`items` có 2 document `_id` ObjectId `...0001` qty 1, `...0002` qty 2; `a`; `a.b`). SQLite: file `out/data/seh.sqlite` (gitignored) tạo bằng `node:sqlite`. Mật khẩu và cổng lấy từ `test-env/db/db.env` (mặc định của repo), đổi bằng biến môi trường `E2E_DB_PASSWORD`, `E2E_DB_HOST`, `E2E_*_CONTAINER`. Container chưa healthy hoặc lệnh tạo dữ liệu lỗi → case `test.skip` với lý do `BLOCKED: ...`.
- Hồ sơ `VF SEH PostgreSQL`, `VF SEH MySQL`, `VF SEH SQL Server`, `VF SEH MongoDB`, `VF SEH Redis`, `VF SEH SQLite` được tạo nếu chưa có và dùng lại giữa các lần chạy (không có case dọn).
- Lỗi toast: kiểm `[data-sonner-toast][data-type="error"]` bằng 0.

## Case

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-SEH-01 | F11, F12 (PG) | Tab PostgreSQL trên `e2e_seh`. (1) Gõ `select * from orders o where o.` (2) Gõ `select * from audit.` (3) Gõ `select * from Order`, bấm dòng `Order Items` | (1) Popup có `id`, `customer_id`, `total`, kiểu `integer`, `integer`, `numeric(10,2)`. (2) Có `logs`. (3) Editor chứa `"Order Items"`. Ảnh `VF-SEH-01-01..04` | auto-ui |
| VF-SEH-02 | F11, F12 (SQLite, DDL nạp lại) | Tab SQLite: chạy `CREATE TABLE t_hint (id INTEGER, note TEXT)`; gõ `select * from t_hi`; gõ `select t_hint.` | Popup có `t_hint`; có `note` kiểu `TEXT`, không Refresh. Ảnh `VF-SEH-02-01..02` | auto-ui |
| VF-SEH-03 | F12 (MySQL, SQL Server) | MySQL tab `e2e_seh`: gõ `select * from orders o where o.`. SQL Server tab `e2e_seh`: gõ `select * from dbo.` | MySQL: `id`, `customer_id`, `total` kèm kiểu (`id` khớp `/int/i`, `total` khớp `/decimal/i`). SQL Server: `customers`, `orders`. Ảnh `VF-SEH-03-01..02` | auto-ui |
| VF-SEH-04 | F12 (Mongo, Q10, Q12) | Tab MongoDB `e2e_seh`: gõ `db.`; gõ `db.items.`; gõ `db.a.`, chọn `find`, gõ `({})`, Execute | `db.`: `items`, `a`, `runCommand`. `db.items.`: `find`, `insertOne`, `drop`, không có `function`. `db.a.`: `b`, `find`. Execute chạy không lỗi, có hàng đầu tiên, không toast lỗi. Ảnh `VF-SEH-04-01..03` | auto-ui |
| VF-SEH-05 | F12 (Redis) | Tab Redis chọn `db1`: gõ `HS`; gõ `CONFIG ` (có dấu cách); gõ `GET de` | `HSET` kèm cú pháp chứa `HSET key field value`; `CONFIG GET`; `GET de` không có popup, không toast lỗi. Ảnh `VF-SEH-05-01..03` | auto-ui |
| VF-SEH-06 | F11, F12, RG-F12-04 (C2) | Tab PG trên `e2e_seh`; gõ `select * from ord` (có `orders`); chuột phải database `e2e_seh` trên cây → Close database | Sau đóng và chờ 3 giây database vẫn đóng (không mở lại); gõ `sel` vẫn có `select`; không toast lỗi. Mở lại (double-click) → gõ `select * from ord` có `orders`. Ảnh `VF-SEH-06-01..02` | auto-ui |
| VF-SEH-07 | F11 (Refresh) | Tab PG; có `orders`; `docker exec psql` tạo `made_outside`; gõ `select * from made`; chuột phải hồ sơ → Refresh; gõ lại | Trước Refresh không có option `made_outside` (popup vẫn có thể hiện keyword khớp mờ "made", không kiểm popup rỗng); sau Refresh có. Ảnh `VF-SEH-07-01..02` | auto-ui |
| VF-SEH-08 | F12 (UI 3 cỡ) | Với cỡ small/medium/large × theme light/dark (lưu qua `SaveSettings`, tải lại): tab PG, gõ `select * from orders o where o.` | Popup nằm trọn khung nhìn (`toBeInViewport` ratio 1); với `id`, `customer_id`, `total`: mép phải nhãn không vượt mép trái kiểu (không đè). Ảnh `VF-SEH-08-01..06` theo thứ tự small-light, medium-light, large-light, small-dark, medium-dark, large-dark | auto-ui |
| VF-SEH-09 | F12 (Q77) | Tab Mongo: gõ `db.items.find({ qty: { $gt: 0 } }).`; chọn `sort`, gõ `({ qty: -1 })`, Enter, gõ `.li`, chọn `limit`, gõ `(1)`, Execute; xoá hết, gõ `db.items.findOne({}).` | Popup đúng 5 mục `sort`, `limit`, `skip`, `projection`, `batchSize`; có `limit` ở dòng sau; Grid 1 document `qty` = 2; `findOne(...).` không có popup. Ảnh `VF-SEH-09-01..03` | auto-ui |
| VF-SEH-10 | F12 (Q77) | Tab Mongo: gõ `db.items.find({ _id: Obj`; chọn `ObjectId`, gõ `("65a000000000000000000001") })`, Execute; xoá hết, gõ `db.items.find({ Obj`; xoá hết, gõ `db.items.find({ a: "Obj` | Popup có `ObjectId`; Grid 1 document `qty` = 1; hai lần gõ sau không có popup. Ảnh `VF-SEH-10-01..03` | auto-ui |

Không có case `manual`.

## Cách chạy

1. Bật Docker test-env (từ gốc repo): `docker compose -f test-env/docker-compose.yml --env-file test-env/db/db.env --profile db --profile mssql up -d --wait`
2. Build app server mode (từ `frontend/`): `bun run e2e:build`
3. Chạy (từ `frontend/`, Git Bash):
   ```sh
   E2E_DIR=../sprints/sprint-21/verify/sql_editor_hints \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-21/verify/sql_editor_hints/out/report \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-21/verify/sql_editor_hints/out/results.json \
   node_modules/.bin/playwright test --reporter=list,html,json \
     --output=../sprints/sprint-21/verify/sql_editor_hints/out/results
   ```
   Một case: thêm `-g "VF-SEH-09"`.
4. Kết quả: ảnh `out/VF-SEH-*.png`; report `out/report/index.html`; JSON `out/results.json`; trace `out/results/`.

## Kết quả

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-SEH-01 | ĐẠT | out/VF-SEH-01-04.png | vòng 3 |
| VF-SEH-02 | ĐẠT | out/VF-SEH-02-02.png | vòng 3 |
| VF-SEH-03 | ĐẠT | out/VF-SEH-03-02.png | vòng 3 |
| VF-SEH-04 | ĐẠT | out/VF-SEH-04-03.png | vòng 3 |
| VF-SEH-05 | ĐẠT | out/VF-SEH-05-03.png | vòng 3 |
| VF-SEH-06 | ĐẠT | out/VF-SEH-06-02.png | vòng 3 |
| VF-SEH-07 | ĐẠT | out/VF-SEH-07-02.png | vòng 3 |
| VF-SEH-08 | ĐẠT | out/VF-SEH-08-06.png | vòng 3 |
| VF-SEH-09 | ĐẠT | out/VF-SEH-09-03.png | vòng 3 |
| VF-SEH-10 | ĐẠT | out/VF-SEH-10-03.png | vòng 3 |

Chạy ngày 2026-12-14, log: logs/sql_editor_hints/016-verifier.md
