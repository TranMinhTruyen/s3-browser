# Verify sprint-23 / db_objects: tab Objects (R11)

Spec: `objects.spec.mts`; hàm chung: `helpers.mts`. Viewport 1920x1080, locale `en`, cỡ giao diện Medium.

Dữ liệu do spec tạo và xoá: database `e2e_dbo` (PostgreSQL, MySQL, SQL Server, MongoDB), `out/data/dbo_objects.db` (SQLite, không ANALYZE), hồ sơ tên bắt đầu `VF DBO Obj`. Thiếu container thì case dùng nó bị skip với lý do `BLOCKED: ...`.

## VF-DBO-03
- Yêu cầu: R11. Mode: `auto-ui`.
- Điều kiện trước: Docker profile `db` và `mssql`.
- Bước:
  1. PostgreSQL (`public`: `customers`, `orders`; `sales`: `invoices`, `refunds`): chọn database `e2e_dbo`, mở tab `Objects`.
  2. Chọn schema `public`.
  3. SQL Server (`dbo`: `items`, `stock`): mở database `e2e_dbo`, chọn schema `dbo`.
- Mong đợi:
  - Bước 1: có cột `Schema`, 4 bảng, `Tables: 4 / 4`.
  - Bước 2: không có cột `Schema`, chỉ `customers`, `orders`, `Tables: 2 / 2`.
  - Bước 3: danh sách `items`, `stock`.
- Ảnh: `VF-DBO-03-01.png`, `VF-DBO-03-01-zoom5.png`, `VF-DBO-03-02.png`, `VF-DBO-03-03.png`.

## VF-DBO-04
- Yêu cầu: R11. Mode: `auto-ui`.
- Điều kiện trước: Docker profile `db`. MySQL: `customers` (2000 dòng, comment `Khách hàng`), `events` (20000 dòng, comment `Sự kiện`), `tags` (2 dòng, không comment), đã `ANALYZE TABLE`.
- Bước:
  1. Chọn database `e2e_dbo`, mở `Objects`.
  2. Bấm tiêu đề `Size` hai lần.
  3. Gõ `EVE` vào ô `Search tables`.
  4. Double click bảng `events`.
- Mong đợi:
  - Bước 1: `events` có số dòng, dung lượng (đơn vị `bytes`, `KiB`, `MiB` hoặc `GiB`) và comment `Sự kiện`; `tags` comment `—`.
  - Bước 2: lần 1 `ascending`: `tags, customers, events`; lần 2 `descending`: `events, customers, tags`.
  - Bước 3: chỉ còn `events`, `Tables: 1 / 3`.
  - Bước 4: mở và chọn tab của `events`, có tab `Data`, `Column`.
- Ảnh: `VF-DBO-04-01.png`, `VF-DBO-04-01-zoom4.png`, `VF-DBO-04-02.png`, `VF-DBO-04-02-zoom1.png`, `VF-DBO-04-03.png`, `VF-DBO-04-03-zoom1.png`, `VF-DBO-04-04.png`, `VF-DBO-04-04-zoom3.png`, `VF-DBO-04-05.png`.

## VF-DBO-05
- Yêu cầu: R11. Mode: `auto-ui`.
- Điều kiện trước: không cần Docker. SQLite: `items` (1234 dòng), `nothing` (rỗng), không ANALYZE.
- Bước:
  1. Chọn schema `main`, mở `Objects`.
  2. Bấm nút đếm của `items` rồi của `nothing`.
  3. Rê chuột vào số của `items`.
- Mong đợi: trước khi đếm cả hai là `—`; không có cột `Size`, `Comment`; sau khi đếm `items` = `1,234`, `nothing` = `0`; tooltip `Exact count`.
- Ảnh: `VF-DBO-05-01.png`, `VF-DBO-05-01-zoom1.png`, `VF-DBO-05-01-zoom2.png`, `VF-DBO-05-02.png`.

## VF-DBO-06
- Yêu cầu: R11. Mode: `auto-ui`.
- Điều kiện trước: Docker profile `db` (PostgreSQL).
- Bước:
  1. Kết nối, thêm tab SQL mới, chọn hồ sơ, chạy `SELECT pg_sleep(5)`.
  2. Khi nút `Cancel execution` đang hiện: chọn database `e2e_dbo` trên cây, mở `Objects`.
  3. Quay lại tab SQL, chờ query xong.
  4. Mở `Objects`, chuột phải thẻ hồ sơ, chọn `Disconnect`.
- Mong đợi:
  - Bước 2: `Objects` hiện 4 bảng.
  - Bước 3: chữ SQL còn nguyên; kết quả 1 hàng; `Run SQL` bấm được, không còn nút huỷ.
  - Bước 4: không còn bảng danh sách, hiện thông báo chưa chọn (`objects.noSelection`).
- Ảnh: `VF-DBO-06-01.png`, `VF-DBO-06-02.png`, `VF-DBO-06-03.png`.

## VF-DBO-07
- Yêu cầu: R11. Mode: `auto-ui`.
- Điều kiện trước: Docker profile `db` (MongoDB, Redis). MongoDB: `logs` (5 document), `users` (3 document).
- Bước:
  1. MongoDB: chọn database `e2e_dbo`, mở `Objects`.
  2. Redis: chọn `db0`, mở `Objects`.
- Mong đợi: bước 1 có 2 collection `logs` (5 dòng), `users` (3 dòng), đều có dung lượng (đơn vị `bytes`, `KiB`, `MiB` hoặc `GiB`), không có cột `Comment`; bước 2 hiện `Redis has no tables.`, không có bảng danh sách.
- Ảnh: `VF-DBO-07-01.png`, `VF-DBO-07-02.png`.

## Cách chạy

Từ gốc repo (tool: `go tool wails3 task tools:s3b-check` nếu thiếu exe):

```bash
tools/s3b-check/target/release/s3b-check.exe env up --profile db
tools/s3b-check/target/release/s3b-check.exe env up --profile mssql
bun run --cwd frontend e2e:build
tools/s3b-check/target/release/s3b-check.exe e2e --e2e-dir sprints/sprint-23/verify/db_objects
```

Vòng sửa: thêm `--grep "VF-DBO-04" --keep`, xong chạy `tools/s3b-check/target/release/s3b-check.exe e2e --stop`.

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-DBO-03 | ĐẠT | out/VF-DBO-03-01.png, out/VF-DBO-03-02.png, out/VF-DBO-03-03.png | vòng 3 |
| VF-DBO-04 | ĐẠT | out/VF-DBO-04-01.png, out/VF-DBO-04-02.png, out/VF-DBO-04-03.png, out/VF-DBO-04-04.png, out/VF-DBO-04-05.png | vòng 4 |
| VF-DBO-05 | ĐẠT | out/VF-DBO-05-01.png, out/VF-DBO-05-02.png | vòng 4 |
| VF-DBO-06 | ĐẠT | out/VF-DBO-06-01.png, out/VF-DBO-06-02.png, out/VF-DBO-06-03.png | vòng 3 |
| VF-DBO-07 | ĐẠT | out/VF-DBO-07-01.png, out/VF-DBO-07-02.png | vòng 4 |

Chạy ngày 2026-12-29, log: logs/db_objects/33-verifier.md
