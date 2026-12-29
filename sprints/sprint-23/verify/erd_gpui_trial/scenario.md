# Verify sprint-23 / erd_gpui_trial: mục menu "View ERD (Rust)" (R1)

Spec: `verify.spec.mts` (chỉ có VF-ERG-01). Viewport 1920x1080, locale `en`, cỡ giao diện Medium.

## VF-ERG-01
- Yêu cầu: R1 (Q20). Mode: `auto-ui`.
- Điều kiện trước: Docker profile `db` (PostgreSQL của `test-env`). Server e2e chạy trong `frontend/e2e/.run/app`, nơi không có `erd-gpui-trial.exe`. Spec tự tạo hồ sơ `VF ERG PG` (database `postgres`) và xoá khi xong.
- Bước:
  1. Kết nối hồ sơ, mở database `postgres` tới khi thấy schema `public`.
  2. Chuột phải vào schema `public`, chờ app nhận câu trả lời của `HasErdRust`.
- Mong đợi: `HasErdRust` trả `result` true, `body` false; menu có mục `View ERD`, không có mục `View ERD (Rust)`; console sạch.
- Ảnh: `VF-ERG-01-01.png`.

## VF-ERG-02
- Yêu cầu: R1 (Q21–Q23). Mode: `manual`.
- Lý do: cửa sổ ERD Rust là cửa sổ native của process riêng, Playwright ở chế độ server không quan sát được; đóng app desktop rồi xem cửa sổ còn hay không cũng nằm ngoài trang.
- Điều kiện trước: Docker profile `db`; đã chạy `go tool wails3 task tools:erd-gpui-trial` (exe nằm ở `build/bin/`, cạnh exe của app).
- Bước:
  1. Mở app desktop, kết nối hồ sơ PostgreSQL, mở database tới khi thấy schema.
  2. Chuột phải vào schema.
  3. Bấm `View ERD (Rust)`; chuột phải lại và bấm lần nữa.
  4. Đóng app.
- Mong đợi: `View ERD (Rust)` nằm ngay dưới `View ERD`; hai lần bấm mở hai cửa sổ, mỗi cửa sổ có đúng bảng của schema đã chọn; đóng app thì cả hai cửa sổ còn.

## VF-ERG-03
- Yêu cầu: R1 (Q24). Mode: `manual`.
- Lý do: theme và cỡ chữ của cửa sổ native không đọc được từ trang.
- Điều kiện trước: như VF-ERG-02.
- Bước:
  1. Đặt theme tối trong app, chuột phải vào schema, bấm `View ERD (Rust)`.
  2. Đặt theme sáng, làm lại.
- Mong đợi: app tối thì cửa sổ ERD Rust tối, cỡ medium; app sáng thì cửa sổ sáng, cỡ medium.

## Cách chạy

Từ gốc repo (tool: `go tool wails3 task tools:s3b-check` nếu thiếu exe):

```bash
tools/s3b-check/target/release/s3b-check.exe env up --profile db
bun run --cwd frontend e2e:build
tools/s3b-check/target/release/s3b-check.exe e2e --e2e-dir sprints/sprint-23/verify/erd_gpui_trial
```

Vòng sửa: thêm `--grep "VF-ERG-01" --keep`, xong chạy `tools/s3b-check/target/release/s3b-check.exe e2e --stop`.

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-ERG-01 | | | |
| VF-ERG-02 | | | |
| VF-ERG-03 | | | |

Chạy ngày ..., log: ...
