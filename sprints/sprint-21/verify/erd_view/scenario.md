# Verify SP-21/erd_view

Phạm vi: R6 sơ đồ ERD ở cửa sổ riêng (F13, F14, F15, F26, F27, F28, N21, B9, B10): mở từ menu chuột phải "View ERD", nhiều tab, chọn/tìm, tạo khoá ngoại (PostgreSQL, MySQL, MariaDB, SQL Server; SQLite tắt), mất/nối lại kết nối, mở bảng ở cửa sổ chính, đồng bộ theme/cỡ/ngôn ngữ. App thật ở server mode.

- Spec: `verify.spec.mts` (cùng thư mục). Ảnh bước: `out/<ID>-NN.png` (chụp bằng `annotatedShot`), viewport 1920x1080.
- Server mode không mở cửa sổ thật: spec bấm "View ERD" ở trang chính (yêu cầu chờ chỉ lấy được một lần qua `TakeErdRequests`), rồi mở trang thứ hai `/?window=erd` trong cùng context; các lần View ERD sau đi qua event tới trang này. Console của trang ERD cũng bị kiểm: warning, error hay pageerror làm case fail (bỏ banner "Browser Environment Detected").
- Locale: `frontend/src/locales/en/` qua `t(ns, key)`: `pages/erd/erd` (`erd.*`), `pages/sql/sqlNavbar` (`contextMenu.viewErd|connect|disconnect`, `tree.*`), `pages/sql/tableStructure` (`tab.data`), `components/modals/settingModal`, `common` (`button.cancel`). Không có key i18n mới ngoài hợp đồng của plan.
- Chỗ UI thật khác mô tả cũ của plan (theo mục "Điều chỉnh sau khi code" và log 007): nút zoom/fit nằm trên thanh nổi ở sơ đồ (spec không dùng); tên khoá ngoại chỉ hiện trên đường nối đang chọn nên spec đọc tên ở danh sách trái và panel phải; bảng ngoài schema hiện `schema.table`; font mặc định `sf-pro`.
- Selector DOM không có role: bảng `.react-flow__node`, cột `[data-column]`, đường nối `.react-flow__edge`, hàng danh sách trái `button.ds-row`, bảng đang chọn `[data-selected]`, cây `[data-database]`/`[data-schema]`/`[data-schema-database]`, thẻ hồ sơ `.mantine-Card-root[data-profile-key]`. Phần còn lại theo role và chuỗi i18n.
- Dữ liệu (tạo bằng `docker exec` trong `beforeAll`, tạo lại mỗi lần chạy, DROP trong `afterAll`): database `e2e_erd`. PostgreSQL: schema `public` có `customers`, `orders`, `order_items`, `order_notes`, `employees`, `log_refs`, `shipments` và 5 khoá ngoại (`fk_orders_customer` ON DELETE CASCADE, `fk_items_order`, `fk_notes_item` 2 cột, `fk_employees_manager` tự tham chiếu, `fk_logrefs_log` sang `audit.logs`); schema `audit` có `logs`. MySQL, MariaDB, SQL Server: `parent(id)`, `child(id, parent_id)` (SQL Server schema `dbo`), chưa có khoá ngoại. SQLite: file `out/data/erd.sqlite` (gitignored) tạo bằng `node:sqlite`, `parent` và `child` có 1 khoá ngoại. Mật khẩu, cổng lấy từ `test-env/db/db.env` (mặc định của repo), đổi bằng biến môi trường `E2E_DB_PASSWORD`, `E2E_DB_HOST`, `E2E_*_CONTAINER`, `*_PORT`. Container chưa healthy hoặc tạo dữ liệu lỗi → case `test.skip` với lý do `BLOCKED: ...`.
- F29: toolbar không còn chữ tiêu đề schema mà là các ô chọn (hồ sơ, database, schema); spec dùng `.ds-bar button[aria-haspopup="listbox"]`, nút + theo `common:tab.add`. 10 case cũ không đổi selector (tab vẫn là `role=tab` tên `erd.title`).
- Hồ sơ `VF ERD PostgreSQL|MySQL|MariaDB|SQL Server|SQLite` được tạo nếu chưa có và dùng lại giữa các lần chạy (không có case dọn).
- Các case PostgreSQL không dùng `serial` (case fail không làm case sau bị skip), nhưng dùng chung database và chạy theo thứ tự file với 1 worker: VF-ERD-04 tạo `fk_vf_shipments_customer` trên `shipments` (sau VF-ERD-01 là case đếm khoá ngoại; chạy lẻ VF-ERD-01 sau VF-ERD-04 trên cùng database sẽ đếm 6, không có `-g` thì database được tạo lại ở đầu mỗi lần chạy); VF-ERD-05 dùng cột `shipments.label` (text) nên không bị ảnh hưởng.

## Case

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-ERD-01 | F13, F26 (PG) | Cây PG: mở database `e2e_erd`, chuột phải schema `public` → View ERD; mở trang ERD. Chọn lần lượt `fk_notes_item`, `fk_employees_manager`, `fk_logrefs_log` ở danh sách trái | 1 tab `ERD public`; 8 bảng (7 bảng + `audit.logs`); 6 đường nối (một đường mỗi cặp cột: 4 khoá ngoại 1 cột + 2 cặp của `fk_notes_item`), nhóm "Foreign keys (5)" ở danh sách trái (đếm theo khoá ngoại). Panel phải: 2 cột `order_notes.order_id, order_notes.line_no` tham chiếu `public.order_items` (`order_id, line_no`); tự tham chiếu `employees.manager_id` → `public.employees`; `log_refs.log_id` → `audit.logs`. Ảnh `VF-ERD-01-01..04` | auto-ui |
| VF-ERD-02 | F26 (PG) | View ERD `public` lần nữa; View ERD `audit`; về tab `public`, kéo bảng `orders` sang phải-dưới, chuyển tab `audit`, quay lại `public` | Mở lại `public`: vẫn 1 tab; mở `audit`: 2 tab, thấy bảng `logs`; vị trí `orders` sau khi quay lại bằng vị trí sau khi kéo (lệch tối đa 3 px). Ảnh `VF-ERD-02-01..02` | auto-ui |
| VF-ERD-03 | F27 (PG) | Gõ `orders` ở ô tìm, click dòng `orders`; gõ `fk_orders_customer`, click dòng đó | Danh sách chỉ còn `orders` (không có `customers`); đúng 1 bảng được chọn (`orders`); panel phải "Columns (3)" và Schema `public`; chọn khoá ngoại: ON DELETE chứa `CASCADE`, bảng tham chiếu `public.customers`. Ảnh `VF-ERD-03-01..02` | auto-ui |
| VF-ERD-04 | F28, N21 (PG) | Bấm New Foreign Key, click cột `shipments.customer_ref` rồi `customers.id`; đặt tên `fk_vf_shipments_customer`; xem trước; bấm Create | Dải hướng dẫn đổi `pickSource` → `pickTarget`; hộp thoại có `ALTER TABLE` (khối xem trước là `<pre>`), chưa có constraint trong DB; sau Create hộp thoại đóng, thêm 1 đường nối và 1 dòng khoá ngoại; `pg_constraint` có `fk_vf_shipments_customer`. Ảnh `VF-ERD-04-01..02` | auto-ui |
| VF-ERD-05 | F28, N21 (PG) | Chọn `shipments.label` (text) → `customers.id` (integer), đặt tên `fk_vf_bad_type`, Create; Cancel; New Foreign Key, click `shipments.customer_ref`, Esc hai lần | Lỗi hiện trong hộp thoại (`role=alert`), hộp thoại còn mở, ô tên vẫn là `fk_vf_bad_type`; sau Cancel DB không có constraint đó. Esc: thoát chế độ nối (không còn dải hướng dẫn, nút New Foreign Key `aria-pressed=false`, không hộp thoại). Ảnh `VF-ERD-05-01..02` | auto-ui |
| VF-ERD-06 | F28, N21 (MySQL, MariaDB, SQL Server) | Mỗi engine: View ERD ở database `e2e_erd` (SQL Server: schema `dbo`); New Foreign Key `child.parent_id` → `parent.id`, tên `fk_vf_child_parent`, ON DELETE = CASCADE, Create | Khoá ngoại có trong danh sách trái; truy vấn catalog trả `CASCADE`. Ảnh `VF-ERD-06-01` (MySQL), `-02` (MariaDB), `-03` (SQL Server). Chạy thành 3 test `VF-ERD-06 <engine>` | auto-ui |
| VF-ERD-07 | F14, F28 (SQLite) | Hồ sơ SQLite: chuột phải schema `main` → View ERD | 2 bảng, 1 đường nối; New Foreign Key tắt; rê chuột vào nút thấy tooltip "SQLite cannot add a foreign key to an existing table.". Ảnh `VF-ERD-07-01` | auto-ui |
| VF-ERD-08 | F26 (PG) | Mở ERD `public`; ở trang chính chuột phải thẻ hồ sơ → Disconnect; Connect; mở lại database `e2e_erd` trên cây (double click) | Sau Disconnect: sơ đồ còn, dải `role=status` chứa chữ mất kết nối, Refresh và New Foreign Key tắt. Sau Connect (database `e2e_erd` còn đóng trên cây, vì Connect chỉ mở database chính): dải vẫn còn, hai nút vẫn tắt. Sau khi mở lại `e2e_erd`: dải biến mất, hai nút bật. Ảnh `VF-ERD-08-01..03` | auto-ui |
| VF-ERD-09 | F15 (PG) | Đặt trang chính ở chế độ S3; double click header bảng `orders` trong ERD | Trang chính sang chế độ SQL, hiện tab bảng `orders` (tabpanel Data). Ảnh `VF-ERD-09-01` (trang chính) | auto-ui |
| VF-ERD-10 | F26, F27 (PG) | Mở ERD; ở trang chính mở Settings: Theme Dark → Apply; Interface size (slider, đổi bằng phím mũi tên: Small, Medium, Large; Apply mỗi lần); Language Tiếng Việt → Apply | Trang ERD: `data-mantine-color-scheme` `light` → `dark`; font-size gốc 14, 16, 18 px; mỗi cỡ không có chữ nào bị cắt (bỏ qua tên khoá ngoại và kiểu dữ liệu); sang Tiếng Việt: tab và nút New Foreign Key, Refresh theo bản dịch `vi`. Ảnh `VF-ERD-10-01..04` (small, medium, large, vi) | auto-ui |
| VF-ERD-12 | F29 (PG) | Hồ sơ PG đã kết nối; mở thẳng `/?window=erd` (không có yêu cầu View ERD); bấm nút + (`tab.add`); chọn hồ sơ ở ô đầu rồi database `e2e_erd` ở ô thứ hai (`.ds-bar button[aria-haspopup="listbox"]`, mở ra có `role=option`); bấm + lần nữa, chọn lại cùng hồ sơ và database | Chưa yêu cầu nào: không tab, hiện `erd.noTab`, không ô chọn. Sau +: 1 tab `erd.newTab`, chữ `erd.picker.hint`, chỉ 1 ô (hồ sơ). Sau khi chọn hồ sơ (database đăng nhập để trống): 3 ô, sơ đồ chưa mở, phải chọn database. Chọn `e2e_erd` (chưa chắc đã mở: ERD tự mở database; trước đó đóng `e2e_erd` bằng chuột phải → Close database (chỉ khi đang mở) và chờ cây trang chính mờ, rồi luôn gọi thêm `CloseDatabase` ở backend (trang chính tải lại làm cây mờ dù backend còn mở `e2e_erd` từ case trước, `OpenDatabase` của ERD không phát event); sau khi chọn, cây trang chính cũng mở database đó (chờ có retry, icon chuyển màu sẵn sàng)): tab `ERD public`, đủ bảng, ô schema `public`. Chọn lại sơ đồ đã mở ở tab trống thứ hai: còn 1 tab, `ERD public` đang chọn, tab trống đóng. Ảnh `VF-ERD-12-01..03` | auto-ui |
| VF-ERD-13 | F29 (PG, MySQL, MariaDB) | PG: mở ERD `public`; ô schema gõ `aud` chọn `audit`; ô database chọn `postgres`; ngắt kết nối hồ sơ ở trang chính, bấm +, mở ô hồ sơ. MySQL/MariaDB: + → chọn hồ sơ → chọn `e2e_erd` | PG: ô tìm lọc còn `audit`, tab chuyển tại chỗ sang `ERD audit` (vẫn 1 tab, có bảng `logs`); đổi sang `postgres`: vẫn 1 tab `ERD public`, bảng `orders` biến mất; sau Disconnect hồ sơ không còn trong danh sách. MySQL/MariaDB: chỉ 2 ô (không ô schema), tab `ERD e2e_erd` có bảng `child`. Ảnh `VF-ERD-13-01..03` (PG), `-04` (MySQL), `-05` (MariaDB). Chạy thành 3 test (PG, MySQL, MariaDB) | auto-ui |
| VF-ERD-11 | R6 | App thật: mở ERD, đưa lên trước, thu nhỏ rồi mở lại; đóng ERD thì app còn chạy; đóng cửa sổ chính thì thoát app; worker ELK chạy ở bản dev và bản build | Như plan | manual: cửa sổ native, không làm được ở server mode |

Mọi case `auto-ui` (trừ VF-ERD-07) cần Docker; VF-ERD-11 người dùng xác nhận.

## Cách chạy

1. Bật Docker test-env (từ gốc repo): `docker compose -f test-env/docker-compose.yml --env-file test-env/db/db.env --profile db --profile mssql up -d --wait`
2. Build app server mode (từ `frontend/`): `bun run e2e:build`
3. Chạy (từ `frontend/`, Git Bash):
   ```sh
   E2E_DIR=../sprints/sprint-21/verify/erd_view \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-21/verify/erd_view/out/report \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-21/verify/erd_view/out/results.json \
   node_modules/.bin/playwright test --reporter=list,html,json \
     --output=../sprints/sprint-21/verify/erd_view/out/results
   ```
   Một case: thêm `-g "VF-ERD-04"`.
4. Kết quả: ảnh `out/VF-ERD-*.png`; report `out/report/index.html`; JSON `out/results.json`; trace `out/results/`.

## Kết quả

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-ERD-01 | ĐẠT | out/VF-ERD-01-01.png, out/VF-ERD-01-02.png, out/VF-ERD-01-03.png, out/VF-ERD-01-04.png | vòng 8 |
| VF-ERD-02 | ĐẠT | out/VF-ERD-02-01.png, out/VF-ERD-02-02.png | vòng 8 |
| VF-ERD-03 | ĐẠT | out/VF-ERD-03-01.png, out/VF-ERD-03-02.png | vòng 8 |
| VF-ERD-04 | ĐẠT | out/VF-ERD-04-01.png, out/VF-ERD-04-02.png | vòng 8 |
| VF-ERD-05 | ĐẠT | out/VF-ERD-05-01.png, out/VF-ERD-05-02.png | vòng 8 |
| VF-ERD-06 | ĐẠT | out/VF-ERD-06-01.png, out/VF-ERD-06-02.png, out/VF-ERD-06-03.png | vòng 8 (MySQL, MariaDB, SQL Server) |
| VF-ERD-07 | ĐẠT | out/VF-ERD-07-01.png | vòng 8 |
| VF-ERD-08 | ĐẠT | out/VF-ERD-08-01.png, out/VF-ERD-08-02.png, out/VF-ERD-08-03.png | vòng 8 |
| VF-ERD-09 | ĐẠT | out/VF-ERD-09-01.png | vòng 8 |
| VF-ERD-10 | ĐẠT | out/VF-ERD-10-01.png, out/VF-ERD-10-02.png, out/VF-ERD-10-03.png, out/VF-ERD-10-04.png | vòng 8 (ô hồ sơ rộng 12.5rem; large không tràn toolbar, không chữ bị cắt) |
| VF-ERD-12 | ĐẠT | out/VF-ERD-12-01.png, out/VF-ERD-12-02.png, out/VF-ERD-12-03.png | vòng 8 (spec đóng `e2e_erd` ở backend trước khi ERD mở; cây trang chính tự mở database) |
| VF-ERD-13 | ĐẠT | out/VF-ERD-13-01.png, out/VF-ERD-13-02.png, out/VF-ERD-13-03.png, out/VF-ERD-13-04.png, out/VF-ERD-13-05.png | vòng 8 (PG, MySQL, MariaDB; không còn hỏng dây chuyền) |
| VF-ERD-11 | MANUAL | | |

Chạy ngày 2026-12-16 (vòng 8, chạy đủ 16 test trong một lần: 16 passed), log: logs/erd_view/030-verifier.md
