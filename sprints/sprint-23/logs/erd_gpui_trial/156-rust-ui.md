# rust-ui — SP-23/erd_gpui_trial — U25 — vòng 1 — 2026-12-31
- Trạng thái: XONG (code và test); phần kiểm script của bước 7 chưa làm
- Phản hồi log: `153-rust-tester.md`, `155-rust-tester.md`
- Tiếp tục từ: không có
## Cần xử lý
### Sai ràng buộc khi chạy test
- Yêu cầu: bỏ qua test nào chạy exe. Thực tế: chỉ 1/23 test được bỏ qua (`zero_tables_is_usage_error`), 22 test còn lại **đã chạy exe**: danh sách tên skip ghi bằng python trên Windows có ký tự `\r` nên `--exact --skip` không khớp.
- Exe đã chạy: `erd-gpui-trial.exe` (test CLI trong `cli`, `cli_inputs`, `ram`, `schema_sql`: tham số sai, `--emit-sql`, stdin hỏng) và `erd-gpui-gallery.exe` một lần với `--section nope` (`u5_b1_gallery_exe_...`, exit 2).
- Các test đều PASS, tức exe thoát đúng mã và không mở cửa sổ; `tasklist` sau đó không còn process `erd-gpui*`. Không chạy `gallery.ps1`, không chụp ảnh, không đo RAM/CPU. Không chạy lại test.
### Báo cho planner
- `SPRING_RESPONSE` 280 ms, `SPRING_DAMPING` 0.7 đang là const ở `gc/buttons/mod.rs`, trong khi `kinh.md` ghi số chỉ ở `theme/glass.rs` (file này không nằm trong "File (sửa)" của U25). U26/U27 cần cùng lò xo thì nên cho chuyển sang `theme/glass.rs`.
- Plan ghi mỗi nút kính thêm 1 entity; thực tế 3: `Press` và hai state của `spring()` (`use_keyed_state` trong kit). Khi kính tắt vẫn là 0.
- Bước 7, kiểm thông báo lỗi của `gallery.ps1` phải chạy script, trái ràng buộc "không gallery.ps1": chưa kiểm, mới chỉ parse (0 lỗi). Đưa vào đợt kiểm cuối.
## Thiết kế
- U25: `glass_style(variant, state, theme) -> Option<GlassStyle>` (thêm, hàm thuần); `Press` (state chuột, phím), `Pane { style, press, enabled }` với `motion`, `watch`; `ButtonShell.variant`, `Built.scale`; `GalleryArgs.still`; `gallery.ps1` thêm `-Exe`, `-Motion`, `cpuPct`.
- Vì sao: mọi nút đi qua `ButtonShell` nên chỉ sửa một chỗ; `None` giữ đường cũ. Bề rộng nút (`reach`) lấy bằng `on_children_prepainted`, không thêm phần tử. Ước lượng: khoảng 160 dòng Rust, 45 dòng script.
## Kết quả
### File đã sửa (trong `tools/erd-gpui-trial/`)
- `src/gallery/look.rs`, `src/bin/erd-gpui-gallery.rs`, `src/cli.rs`, `src/gc/display/update_progress.rs` (comment)
- `src/gc/buttons/mod.rs`, `action_icon.rs`, `button.rs`
- `scripts/gallery.ps1` (giữ BOM), `scripts/README.md`
- Không sửa `close_button.rs`, `loading.rs`, `gc/glass.rs`. Không thêm crate, không sửa test.
### Exe mốc (chỉ chép, không chạy), `out/glass/`
| file | byte |
|---|---|
| `u24.exe` (build và chép trước khi sửa `src/`) | 29.781.504 |
| `erd-u24.exe` | 36.673.536 |
| `u25.exe` | 29.863.424 |
| `erd-u25.exe` | 36.711.424 |
### Kiểm
- Không dùng `s3b-check verify --only ui` vì nó chạy toàn bộ test, gồm test chạy exe; dùng lệnh cargo gốc.
- `cargo fmt --check`: sạch. `cargo clippy --locked --all-targets -- -D warnings`: sạch.
- `cargo test --locked --release --target x86_64-pc-windows-msvc`: 539 PASS, 0 FAIL, 1 bỏ qua. `gallery_glass`: 37/37.
- `cargo build --release --locked --target x86_64-pc-windows-msvc`: exit 0, không warning.
- PowerShell `Parser::ParseFile(gallery.ps1)`: 0 lỗi.
- Rà lại: đọc lại toàn bộ diff của 9/9 file đã sửa (diff còn gồm phần U24 chưa commit); thân hàm mới, đã sửa không quá 50 dòng; không tìm thấy lỗi.
### Giao diện
Chưa xem tay (không mở app).
### Dòng chưa có test
- Bước 0a, 0b (nối công tắc giảm chuyển động, `--still` vào kit).
- `Pane::motion`, `Pane::watch`, `measured`, `ButtonShell::pane/build`, lớp kính của `GroupSection`, icon co ở `ActionIcon`: kiểm ở đợt cuối (`dot-cuoi.md`).
- `gallery.ps1`: `-Exe`, `-Motion`, `--still`, `Read-Cpu`.
### Hàm đã sửa
- `set_look` (`gallery/look.rs`): đặt chế độ giảm chuyển động của kit theo `theme.reduced_motion`, cả khi kính tắt.
- `open` (`bin/erd-gpui-gallery.rs`): gọi `set_look` trước khi mở cửa sổ; `--still` ép `Reduce`.
- `parse_gallery` (`cli.rs`): thêm `--still`.
- `glass_style` (mới, `gc/buttons/mod.rs`): mặt kính theo variant và state; `None` thì vẽ như cũ.
- `ButtonShell::pane` (mới), `ButtonShell::build`, `Pane::motion`, `Pane::watch`, `set`, `measured` (mới): nút kính co, nổi, vầng sáng theo chuột và phím.
- `GroupSection::render`: kính bật thì nền là lớp kính `Panel`.
- `ActionIcon::content`: kính bật thì icon co theo lò xo.
- `gallery.ps1`: `Use-Gallery` (thêm `--still`), `Measure-Ram` (thêm `cpuPct`), `Read-Cpu` (mới), kiểm tham số đầu script.
### API thiếu trong plan
`Div::on_children_prepainted`, `on_key_down`/`on_key_up`, `FocusHandle::is_focused`.
### Log đã đọc
`153-rust-tester.md`, `155-rust-tester.md`.
