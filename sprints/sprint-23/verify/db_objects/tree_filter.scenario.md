# Verify sprint-23 / db_objects: lọc bảng trên cây (R10)

Spec: `tree_filter.spec.mts`; hàm chung: `helpers.mts`. Viewport 1920x1080, locale `en`, cỡ giao diện Medium (hàng cây cao 28px).

Danh sách cây là danh sách ảo nên số bảng còn lại được đo bằng chiều cao danh sách: mỗi bảng bị ẩn làm giảm 28px.

## VF-DBO-01
- Yêu cầu: R10. Mode: `auto-ui`.
- Điều kiện trước: Docker profile `db` (container `s3b-test-postgres` healthy). Spec tự tạo database `e2e_dbo_tree` (60 bảng `misc_NN`, 60 bảng `ord_NN`, `customers`, `order_items`, `orders`) và hồ sơ `VF DBO Tree PG`; xoá cả hai khi xong.
- Bước:
  1. Kết nối hồ sơ, mở database `e2e_dbo_tree`, schema `public`, nhóm `Tables`.
  2. Gõ `ORD` vào ô `Filter by name`.
  3. Cuộn sidebar tới cuối, rồi cuộn về đầu.
  4. Bấm `Clear filter`.
  5. Gõ `zzz_khong_co`.
- Mong đợi:
  - Bước 2: danh sách bớt đúng 61 hàng (chỉ còn 62 bảng chứa `ord`); không còn `customers`, `misc_00`.
  - Bước 3: ở cuối thấy `orders`, ô lọc khuất; về đầu ô lọc còn `ORD`.
  - Bước 4: ô rỗng, chiều cao danh sách bằng trước khi lọc, `customers` hiện lại, nút xoá biến mất.
  - Bước 5: hiện `No matching names`, không còn bảng nào.
- Ảnh: `VF-DBO-01-01.png`, `VF-DBO-01-02.png`, `VF-DBO-01-03.png`, `VF-DBO-01-04.png`, `VF-DBO-01-04-zoom1.png`, `VF-DBO-01-05.png`.

## VF-DBO-02
- Yêu cầu: R10. Mode: `auto-ui`.
- Điều kiện trước: không cần Docker. Spec tự tạo `out/data/dbo_tree.db` với 10.000 bảng `t_00000`..`t_09999` và hồ sơ `VF DBO Tree SQLite`; xoá cả hai khi xong.
- Bước:
  1. Kết nối hồ sơ, mở schema `main`, nhóm `Tables`.
  2. Gõ liền `t_099` (từng phím, không chờ) vào ô lọc.
  3. Cuộn tới cuối.
- Mong đợi: ô lọc đúng `t_099` (không mất ký tự); còn đúng 100 bảng (`t_09900`..`t_09999`); không còn `t_00000`.
- Ảnh: `VF-DBO-02-01.png`, `VF-DBO-02-02.png`.

## Cách chạy

Từ gốc repo (tool: `go tool wails3 task tools:s3b-check` nếu thiếu exe):

```bash
tools/s3b-check/target/release/s3b-check.exe env up --profile db
bun run --cwd frontend e2e:build
tools/s3b-check/target/release/s3b-check.exe e2e --e2e-dir sprints/sprint-23/verify/db_objects
```

Vòng sửa: thêm `--grep "VF-DBO-01" --keep`, xong chạy `tools/s3b-check/target/release/s3b-check.exe e2e --stop`. VF-DBO-02 chạy được không cần Docker (chỉ cần `--grep "VF-DBO-02"`).

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-DBO-01 | ĐẠT | out/VF-DBO-01-01.png, out/VF-DBO-01-02.png, out/VF-DBO-01-03.png, out/VF-DBO-01-04.png, out/VF-DBO-01-05.png | vòng 3 |
| VF-DBO-02 | ĐẠT | out/VF-DBO-02-01.png, out/VF-DBO-02-02.png | vòng 3 |

Chạy ngày 2026-12-29, log: logs/db_objects/25-verifier.md
