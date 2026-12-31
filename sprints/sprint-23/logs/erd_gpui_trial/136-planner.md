# 136 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: người dùng yêu cầu ghi lại các bài đo sẽ làm sau vào cuối plan

## Cần xử lý
Không có.

## Kết quả
- `plan/erd_gpui_trial.md`: thêm §Bài đo người dùng làm sau ở cuối file, gồm bảng tổng quan, chuẩn bị, bài 1 (8b), bài 2 (8c), bài 3 (kiểm tay cổng 3, `REPORT.md` §9), việc sau khi đo, phần của agent, lỗi thường gặp.
- `plan/history.md`: thêm một dòng. `plan.md` không sửa.
- Không đổi quyết định, phạm vi, ngưỡng hay mã nào.

## Đã kiểm và chưa kiểm
- Đã đọc: tham số, thông báo lỗi, cột `verdict` của `measure-smooth.ps1`; `OUT_DIR`, `EXTRA_TAGS` trong `build/windows/Taskfile.yml`; `env up|down --profile db` của `s3b-check`; cờ `--tables` trong `cli.rs`. `PresentMon.exe --help` in `PresentMon 2.6.1`.
- Chưa chạy: build hai bên, `measure-smooth.ps1` với các lệnh trong mục mới, lệnh `net localgroup`.
- Cột "Đạt khi" của bài 3 do planner diễn giải từ tên bước; `REPORT.md` §9 chỉ có tên bước. Lăn chuột trên minimap không có kết quả mong đợi đã chốt nên chỉ ghi lại điều nhìn thấy.
- Thời gian bài 3 là ước chừng, chưa đo.
- RAM của `data_grid` trong gallery không nằm trong mục mới: checkpoint giao `rust-ui` đo (log 134), lúc viết log này chưa có file đó.
