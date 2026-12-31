# rust-ui — SP-23/erd_gpui_trial — U24 bước 1 — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- U24 b1: `gallery.ps1 -Ram -Label <tên> [-Glass] [-Runs 3] [-Sections a,b]` (thêm) — vào: nhãn, kính, số lần, mục; ra: bảng trung vị và `out/gallery-ram-<Label>-<Glass>.csv`; lỗi: thiếu `-Label`, thiếu exe, màn hình khoá (`BLOCKED`).
  Vì sao: dùng lại `Use-Gallery`; `Read-Pws` chép từ `measure-ram.ps1` (script kia chạy ngay khi nạp nên không nạp lại được). `-Label before` chạy `out/glass/before.exe` để đo lại mốc được (`kinh.md` §Ngân sách RAM) mà không thêm cờ ngoài hợp đồng; `-Glass off` không truyền `--glass` vì bản mốc không có cờ đó. Ước lượng: +65 dòng, 2 hàm mới.

## Kết quả
- File đổi: `tools/erd-gpui-trial/scripts/gallery.ps1`. Không đổi gì trong `src/`, `tests/`.
- Exe mốc: `tools/erd-gpui-trial/out/glass/before.exe` (sha256 `9c5211e4ee2860991fc4352f0c120e59451172e75cf954d6f318e0444981869b`), build release từ cây làm việc trước U24 (`cargo build --release --locked --target x86_64-pc-windows-msvc`, không lỗi, không warning).
- `-Glass` mới chỉ áp cho `-Ram`; phần chụp ảnh kính vào `out/gallery-glass/` để bước sau (chưa có cờ `--glass` trong exe).
- `-Sections buttons,modals -Runs 1` đã chạy thử, lọc đúng (file CSV thử đã xoá).

### RAM mốc `before` (PWS, MB; sáng, medium, đọc sau 15 s, 3 process mỗi mục)
| mục | lần 1 | lần 2 | lần 3 | trung vị |
|---|---|---|---|---|
| buttons | 44.2 | 42.0 | 41.5 | 42.0 |
| display | 39.9 | 40.0 | 40.0 | 40.0 |
| inputs | 41.0 | 41.0 | 41.0 | 41.0 |
| combobox | 41.4 | 41.3 | 41.2 | 41.3 |
| modals | 38.2 | 38.2 | 38.2 | 38.2 |
| tabs | 42.1 | 41.8 | 41.7 | 41.8 |
| data_grid | 67.8 | 66.6 | 66.5 | 66.6 |
| mongo | 40.4 | 40.5 | 40.4 | 40.4 |

`data_grid` 66,6 MB, dưới trần 70 MB.

### Ảnh ERD gốc
- `tools/erd-gpui-trial/out/glass/erd-before/erd-200-light.png`, `erd-200-dark.png`: `erd-gpui-trial.exe --tables 200 --seed 1 --theme light|dark`, chụp bằng `PrintWindow` sau 15 s, 1920x1152 (cỡ cửa sổ mặc định, DPI aware). Đã mở xem cả hai.

### Bảng `gallery.ps1 -TabDrag` (trước U24)
| ảnh | scale | dải | vùng chân khác | vùng nút đóng khác |
|---|---|---|---|---|
| 1-held-light-small | 1 | 1 | 0 | 48 |
| 1-held-light-medium | 1 | 1 | 0 | 52 |
| 1-held-light-large | 1 | 1 | 0 | 60 |
| 1-held-dark-small | 1 | 1 | 0 | 48 |
| 1-held-dark-medium | 1 | 1 | 0 | 52 |
| 1-held-dark-large | 1 | 1 | 0 | 60 |
| 2-held-light-small | 1 | 2 | 0 | 48 |
| 2-held-light-medium | 1 | 2 | 0 | 52 |
| 2-held-light-large | 1 | 2 | 0 | 60 |
| 2-held-dark-small | 1 | 2 | 0 | 48 |
| 2-held-dark-medium | 1 | 2 | 0 | 52 |
| 2-held-dark-large | 1 | 2 | 0 | 60 |

### Bảng `gallery.ps1 -MongoRow` (trước U24)
| ảnh | scale | phần tử | hở trên | hở dưới | nền ô lệch hàng | viền lệch hàng |
|---|---|---|---|---|---|---|
| mongo_add-light-small | 1 | name | 2 | 2 | 0 | 255 |
| mongo_add-light-small | 1 | value | 2 | 2 | 0 | 94 |
| mongo_add-light-small | 1 | type | 2 | 2 | 0 | 94 |
| mongo_add-light-small | 1 | ok | 6 | 6 | - | - |
| mongo_add-light-small | 1 | x | 6 | 6 | - | - |
| mongo_add_selected-light-small | 1 | name | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-small | 1 | value | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-small | 1 | type | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-small | 1 | ok | 6 | 6 | - | - |
| mongo_add_selected-light-small | 1 | x | 6 | 6 | - | - |
| mongo_add-light-medium | 1 | name | 2 | 2 | 0 | 255 |
| mongo_add-light-medium | 1 | value | 2 | 2 | 0 | 94 |
| mongo_add-light-medium | 1 | type | 2 | 2 | 0 | 94 |
| mongo_add-light-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add-light-medium | 1 | x | 7 | 7 | - | - |
| mongo_add_selected-light-medium | 1 | name | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-medium | 1 | value | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-medium | 1 | type | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add_selected-light-medium | 1 | x | 7 | 7 | - | - |
| mongo_add-light-large | 1 | name | 2 | 2 | 0 | 255 |
| mongo_add-light-large | 1 | value | 2 | 2 | 0 | 94 |
| mongo_add-light-large | 1 | type | 2 | 2 | 0 | 94 |
| mongo_add-light-large | 1 | ok | 8 | 8 | - | - |
| mongo_add-light-large | 1 | x | 8 | 8 | - | - |
| mongo_add_selected-light-large | 1 | name | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-large | 1 | value | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-large | 1 | type | 2 | 2 | 31 | 83 |
| mongo_add_selected-light-large | 1 | ok | 8 | 8 | - | - |
| mongo_add_selected-light-large | 1 | x | 8 | 8 | - | - |
| mongo_add-dark-small | 1 | name | 2 | 2 | 3 | 163 |
| mongo_add-dark-small | 1 | value | 2 | 2 | 3 | 83 |
| mongo_add-dark-small | 1 | type | 2 | 2 | 3 | 83 |
| mongo_add-dark-small | 1 | ok | 6 | 6 | - | - |
| mongo_add-dark-small | 1 | x | 6 | 6 | - | - |
| mongo_add_selected-dark-small | 1 | name | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-small | 1 | value | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-small | 1 | type | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-small | 1 | ok | 6 | 6 | - | - |
| mongo_add_selected-dark-small | 1 | x | 6 | 6 | - | - |
| mongo_add-dark-medium | 1 | name | 2 | 2 | 3 | 163 |
| mongo_add-dark-medium | 1 | value | 2 | 2 | 3 | 83 |
| mongo_add-dark-medium | 1 | type | 2 | 2 | 3 | 83 |
| mongo_add-dark-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add-dark-medium | 1 | x | 7 | 7 | - | - |
| mongo_add_selected-dark-medium | 1 | name | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-medium | 1 | value | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-medium | 1 | type | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-medium | 1 | ok | 7 | 7 | - | - |
| mongo_add_selected-dark-medium | 1 | x | 7 | 7 | - | - |
| mongo_add-dark-large | 1 | name | 2 | 2 | 3 | 163 |
| mongo_add-dark-large | 1 | value | 2 | 2 | 3 | 83 |
| mongo_add-dark-large | 1 | type | 2 | 2 | 3 | 83 |
| mongo_add-dark-large | 1 | ok | 8 | 8 | - | - |
| mongo_add-dark-large | 1 | x | 8 | 8 | - | - |
| mongo_add_selected-dark-large | 1 | name | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-large | 1 | value | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-large | 1 | type | 2 | 2 | 23 | 83 |
| mongo_add_selected-dark-large | 1 | ok | 8 | 8 | - | - |
| mongo_add_selected-dark-large | 1 | x | 8 | 8 | - | - |
| mongo_edit-light-small | 1 | editor | 3 | 3 | - | - |
| mongo_edit-light-medium | 1 | editor | 4 | 4 | - | - |
| mongo_edit-light-large | 1 | editor | 4 | 4 | - | - |
| mongo_edit-dark-small | 1 | editor | 3 | 3 | - | - |
| mongo_edit-dark-medium | 1 | editor | 4 | 4 | - | - |
| mongo_edit-dark-large | 1 | editor | 4 | 4 | - | - |

### Kiểm tra
- Không chạy `s3b-check verify --only ui`: bước này không đổi file Rust.
- Đã rà lại: 1/1 file (diff phần thêm của `gallery.ps1`); không tìm thấy lỗi.
- Giao diện: đã xem ảnh ERD sáng, tối (cỡ medium). Không đổi giao diện.
