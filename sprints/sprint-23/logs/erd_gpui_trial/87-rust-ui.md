# rust-ui — SP-23/erd_gpui_trial — U19 — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/86-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý
1. Báo cho planner: `tests/ram.rs` import symbol của U20 (`MINOR_GRID_MIN_ZOOM`, `HEADER_TEXT_MIN_PX`, `shows_header_text`) nên chưa biên dịch được tới khi xong U20. `verify --only ui` vì vậy FAIL ở clippy và test (E0432).
2. Báo cho planner: plan bảo gắn `cfg_attr(not(feature = "measure"), expect(dead_code))` cho `Screen::measure`, nhưng field này vẫn được đọc ở bản thường (`screen.rs`, nhánh lỗi của relayout). Gắn vào sẽ sinh cảnh báo `unfulfilled_lint_expectations` nên không gắn.

## Thiết kế
- `cli::check_measure(args: &Args, can_measure: bool) -> Result<(), String>` (thêm): từ chối `--bench`, `--ready-file` khi không phải bản đo; `main` gọi ngay sau `parse`, `parse` không đổi.
- `erd/screen/measure_run.rs` (tạo): chuyển nguyên văn phần chạy đo; `measure.rs` còn `Measure`, `fail`. `mod` và chỗ gọi `start_measure` gắn `cfg(feature = "measure")`.
- `Cargo.toml`: feature `measure = ["gpui-kit/profiler"]`, không nằm trong default. Không thêm crate.
- `scripts/measure-ram.ps1`: mỗi lần đo một process mới, chỉ đo và tắt process đó.
- Nền để kéo: ở fit 2000 bảng lưới cách nhau khoảng 10 px nên không có ô 13x13 một màu; ô trống là ô chỉ gồm màu `page`, `grid`, `grid_major` của theme sáng.

## Kết quả
- Task: U19 xong. U20 để lượt sau.
- File (trong `tools/erd-gpui-trial/`): sửa `Cargo.toml`, `src/cli.rs`, `src/main.rs`, `src/erd/screen.rs`, `src/erd/screen/measure.rs`, `scripts/measure.ps1` (build sạch thêm `--features measure`), `scripts/README.md`, `README.md`; tạo `src/erd/screen/measure_run.rs`, `scripts/measure-ram.ps1`.
- Hàm đã sửa: `check_measure` (`src/cli.rs`, mới); `main` (`src/main.rs`): bản thường gặp `--bench`/`--ready-file` thì in lý do, thoát mã 1, trước khi đọc schema và mở cửa sổ.

### Chạy exe thật
- Bản thường, `--ready-file`: mã 1, stderr `This build cannot measure. Rebuild with --features measure.`, không sinh file.
- Bản thường, `--bench pan --out`: mã 1, cùng câu, không sinh file.
- Bản đo, `--tables 2000 --seed 1 --bench pan --out`: mã 0.
  `{"tables":2000,"columns":75000,"scenario":"pan","zoom":0.1,"frames":600,"avgMs":22.627151000000005,"p95Ms":34.83030000000144,"maxMs":40.11019999999917,"visibleTables":375}`

### RAM (PWS, MB; trung vị 3 lần; 2000 bảng; 1920x1200 60 Hz; N = 20)
| Ca | before PWS | before đỉnh | u19 PWS | u19 đỉnh |
|---|---|---|---|---|
| fit | 108.9 | | 104.5 | |
| zoom 0.3 | 152.1 | | 148.4 | |
| zoom 1 | 90.4 | | 86.5 | |
| pan | 112.1 | 121.9 | 105.0 | 116.3 |
| zoom-through | 128.2 | 142.2 | 123.0 | 134.8 |

- `before` = `-Features measure`; `u19` = bản thường. `fit` giảm 4.4 MB (đạt tiêu chí). Số từng lần ở `out/ram-before.csv`, `out/ram-u19.csv` (không commit).
- Ảnh giữa lượt kéo: sơ đồ có dịch, tức `PostMessage` có tác dụng; ảnh nấc phóng to cuối thấy cột, giữ N = 20.
- Truy vấn CIM mất khoảng 250 ms nên nhịp lấy đỉnh thực tế chậm hơn 200 ms một chút, như nhau ở hai bản.
- Lần chạy `before` đầu dừng ở ca `pan` (`không tìm được vùng nền trống để kéo`); sửa cách tìm nền rồi đo lại toàn bộ.

### Kiểm tra
- `cargo check` hai kiểu: không lỗi, không cảnh báo. `cargo tree`: bản thường không có `profiler`, bản đo có.
- `cargo fmt --check`: PASS. `clippy --locked -D warnings --lib --bins`, hai kiểu: PASS.
- `cargo test --locked --release --lib --bins` + mọi `--test` trừ `ram`, hai kiểu: 345/345 PASS.
- Test U19 trong `ram.rs`, chạy trên bản sao đã lược test U20: bản thường 6/6, bản đo 5/5 (`u19_b3` chỉ có ở bản thường) PASS. Trên bản sao này `theme_tokens` fail 3 test do thiếu `design.css`; trên crate thật thì pass.
- `s3b-check verify --only ui`: FAIL ở clippy và test do mục 1; fmt PASS. Cảnh báo "Test cũ không bị sửa" nêu `erd_canvas.rs`, `erd_selection.rs`, `erd_style.rs`: lượt này không sửa file test nào.
- Đã rà lại: diff của các file U19, `measure_run.rs` (đối chiếu `measure.rs` cũ), `measure-ram.ps1`. Tự tìm và sửa: import `Bench` thừa ở bản đo; cách tìm nền để kéo.
- Giao diện: không đổi. Đã thấy cửa sổ thật qua ảnh, theme sáng, cỡ medium.
- Dòng chưa có test: `measure-ram.ps1` và các dòng `cfg` (đã kiểm bằng chạy thật).
