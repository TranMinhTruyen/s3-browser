# rust-ui — SP-23/erd_gpui_trial — U11 8b "Đo hai bên, thu hẹp" — 2026-12-30
- Trạng thái: BLOCKED
- Phản hồi log: logs/erd_gpui_trial/47-rust-ui.md
- Tiếp tục từ: không có
## Cần xử lý
- **BLOCKED**: PresentMon bị từ chối quyền (`failed to start trace session: access denied`). Kiểm chỉ đọc: tài khoản đang dùng **không** có trong nhóm "Performance Log Users" (S-1-5-32-559), token phiên đăng nhập cũng không có nhóm này. Người dùng cần thêm tài khoản vào nhóm rồi đăng xuất, đăng nhập lại (hoặc chạy phép đo từ terminal quyền admin), sau đó giao lại 8b. Agent không đổi nhóm hay quyền.
- Chưa có số đo nào; 8b điểm 3–5 chưa chấm. Không làm 8c.
## Kết quả
- Build lại release, cả hai `exit 0`: `tools:erd-gpui-trial` (exe 09:20) và `windows:build EXTRA_TAGS=devtools OUT_DIR=build/bin/bench` (exe 09:24), đều mới hơn commit cuối (2026-12-29 23:41).
- Môi trường DB: `s3b-check env up --profile db` đạt.
- Máy đo: i7-13700H, Intel Iris Xe, 1920x1200, 60 Hz, cắm điện; không có S3Browser, S3Browser-dev, erd-gpui-trial đang chạy. PresentMon 2.6.1 (`out/tools/PresentMon.exe`).
- Lệnh: `measure-smooth.ps1 -Runs 1 -PresentMon out/tools/PresentMon.exe` dừng ở ô đầu (bản thử, zoom 0,1 `pan`), mã 2. Thư mục `out/smooth/20261230-092506/` (chỉ có vị trí và log PresentMon).
- Kiểm kèm của 6c: kiểm tần số 60 Hz chạy thật và cho qua; nhánh `BLOCKED` vì quyền chạy đúng. Không có cảnh báo "Không giữ được màn hình sáng", không có thư mục `invalid/` (chưa đo ô nào, nên điểm đo lại cặp vẫn chưa kiểm được).
- Sau khi dừng: không còn app, bản thử hay PresentMon do script mở.
- File production đã sửa: không. Không sửa code vẽ; không chạy fmt, clippy, test.
- Giao diện: chưa xem tay.
