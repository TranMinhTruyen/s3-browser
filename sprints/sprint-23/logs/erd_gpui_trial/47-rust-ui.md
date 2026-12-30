# rust-ui — SP-23/erd_gpui_trial — U11 6c "Sửa script theo 60 Hz" (Q29) — vòng 2 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: logs/erd_gpui_trial/46-planner.md
- Tiếp tục từ: không có
## Cần xử lý
- Dòng chưa có test: kiểm `CurrentRefreshRate` (59–61 Hz) và thông báo `BLOCKED` đi kèm chưa chạy thật (`-Analyze` thoát trước đoạn này); chạy ở lần 8b.
## Thiết kế
- U11 6c: chỉ đổi hằng và chuỗi trong `measure-smooth.ps1` (nhịp 1000/60, `drawMs` 16.7, tần số 59–61, hai thông báo) và README §So độ mượt; không thêm hàm hay tham số.
  Vì sao: `Measure-Run` đã dùng `$frameMs`. Ước lượng: 8 dòng đổi, 0 hàm mới.
## Kết quả
- File đã sửa: `tools/erd-gpui-trial/scripts/measure-smooth.ps1`, `tools/erd-gpui-trial/scripts/README.md`.
- File tạo (`out/`, git ignore): `tools/erd-gpui-trial/out/selftest-60/` gồm `{react,trial}-z1-pan-1.{csv,run.json}`, và `runs.csv`, `summary.csv` do `-Analyze` sinh.
- Tự kiểm bằng `-Analyze out/selftest-60`:

| Kiểm | Kỳ vọng | Kết quả |
|---|---|---|
| React: 16,7; 24,9; 33,3; 50,0; NA; 16,7 | 3 khung lỡ, chậm nhất 50,0 | 3, 50 (trung bình 28,3; NA 14,3%) |
| Bản thử toàn 16,7, `drawMaxMs` 16,7 | 0 khung lỡ, `ĐẠT` | 0, `ĐẠT` |
| `drawMaxMs` 16,8 (đã trả lại 16,7) | `KHÔNG ĐẠT: drawMs` | đúng |
| `grep -nE` mẫu 120 Hz trên hai file | rỗng | rỗng |

- Đã rà lại: đọc `git diff` 2/2 file đã đổi; không có lỗi. BOM UTF-8 của script còn nguyên.
- fmt, clippy, test, `cargo check`: không chạy, lượt này không đổi file Rust.
- Giao diện: không đổi.
- Không đo thật, không chạy PresentMon, không sửa code vẽ.
