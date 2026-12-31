# Đóng task trước U28 (M4) — SP-23/erd_gpui_trial

Áp cho U25–U27 và mọi agent, tới khi U28 bắt đầu.

## Luật
Người dùng đã chốt (2026-12-31): test tự động gọi exe, kể cả khi exe thoát ngay và không hiện cửa sổ, **có tính là mở app**. Trước U28:
- Không chạy `erd-gpui-gallery.exe`, `erd-gpui-trial.exe`, `gallery.ps1` (chế độ nào cũng vậy).
- Không chạy `s3b-check verify --only ui`, `cargo test` không có `--test`, hay test nào ngoài danh sách dưới. Không dùng `--skip` để lách: log 156 đã lỡ chạy 22 test gọi exe vì danh sách `--skip` không khớp.
- Verify đầy đủ chạy ở U28, [dot-cuoi.md](dot-cuoi.md) §Kiểm tự động. Thiếu nó trước U28 không phải lỗi, log ghi `verify: dời sang U28`.

## Lệnh được chạy
Ở `gt/`:
```bash
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked --release --target x86_64-pc-windows-msvc --test gallery_glass --test gallery_tabs --test gallery_u6 --test gallery_u7 --test gallery_u8 --test gallery_u9 --test field_input_u6 --test component_style --test theme_kit --test theme_tokens
cargo build --release --locked --target x86_64-pc-windows-msvc
```
- Chạy ít file hơn được (chỉ `--test gallery_glass`), thêm file thì không.
- Trước lần chạy đầu của mỗi lượt: `grep -nE "CARGO_BIN_EXE|Command::new"` trên 10 file đó và các module chung chúng nạp bằng `mod`. Có file gọi exe, trực tiếp hay qua hàm chung → bỏ file đó khỏi lệnh, ghi vào log.

## Dời sang U28
- Có test gọi exe (log 153, 156): `cli`, `cli_inputs`, `ram`, `schema_sql`, `gallery_u5`. Bỏ cả file, kể cả các test khác trong đó.
- Các file test còn lại của crate: M4 không sửa phần chúng kiểm, chạy một lần ở U28.

## Task đóng khi
1. `fmt`, `clippy` sạch; 10 file test trên pass (trừ file đã bỏ theo dòng `grep`); build release không lỗi.
2. Chép `erd-gpui-gallery.exe` → `gt/out/glass/<bản>.exe`, `erd-gpui-trial.exe` → `gt/out/glass/erd-<bản>.exe` (`<bản>`: `u24`…`u27`). Chỉ chép, không chạy. Log ghi cỡ hai file.

U25 làm lại theo kiểu Solis: đóng lại từ đầu, chép đè hai exe bản `u25`. U27 làm nốt bước 3, 4: đóng lại, chép đè hai exe bản `u27`.
