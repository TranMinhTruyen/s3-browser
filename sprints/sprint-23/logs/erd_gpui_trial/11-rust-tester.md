# rust-tester — SP-23/erd_gpui_trial — U4 (viết trước) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `10-rust-ui.md` (và `06-planner.md`)
- Tiếp tục từ: không có

## Cần xử lý
### Test cần lưu ý (rust-ui)
- `tests/bench.rs` import `erd_gpui_trial::bench::{BENCH_FRAMES, BenchReport, FrameSummary, ReadyReport, frame_intervals, scenario_name, summarize, write_json}`; cần `pub mod bench;` trong `lib.rs`. `BenchReport`, `ReadyReport` được dựng bằng struct literal nên mọi field phải `pub`; `FrameSummary`, `ReadyReport` phải `Copy`; cả ba `Debug, Clone, PartialEq`.

### Dòng chưa có test
- `10-rust-ui.md` không có mục "Dòng chưa có test" hay "Hàm đã sửa". Phần "Chưa làm/chưa kiểm" (nút xoá trong ô tìm, kéo/cuộn minimap, minimap có hiện không) và `erd/screen.rs`, `main.rs` cần cửa sổ GPUI: bỏ qua. Hàm thuần của `erd/canvas.rs` đã có test ở `erd_canvas.rs`; `ActionIcon`, `ListRow` đổi kiểu icon chỉ ảnh hưởng phần vẽ.
- U4 b1, cần cửa sổ GPUI nên không có test: vòng `request_animation_frame`, đọc journal `ForegroundEvent::Present`, journal không có sự kiện → stderr và mã thoát 1, `write_json` lỗi → `main` thoát mã 1, giá trị `frames`/`visibleTables`/`startToReadyMs`/`layoutMs` do app điền. Chỉ kiểm được phần hàm thuần: dưới 2 thời điểm → `summarize` lỗi.
- U4 b2–9: kiểm bằng CSV, ảnh, báo cáo (theo plan).

### Cần hỏi người dùng
- không có

## Kết quả
- Chế độ: viết trước, task U4. Không có RG (không symbol nào của app bị sửa). Không có case PERF cho U4.
- File thêm: `tools/erd-gpui-trial/tests/bench.rs` (11 test). Không sửa test U1–U3.
- Chạy hẹp: `cargo test --locked --release -q --test bench` → exit 101, `error[E0432]: unresolved import erd_gpui_trial::bench` (`tests\bench.rs:6:21`). Cả 11 test FAIL vì không biên dịch; vì chưa có module nên thân test chưa được trình biên dịch kiểm kiểu.
- `rustfmt --check` trên file mới: đạt. Không chạy `verify` (viết trước), không chạy lại test cũ.
- `s3b-check recheck`: đã chạy.

### Test viết trước
| Test (`bench.rs`) | Mã | Cũ | Mới |
|---|---|---|---|
| `u4_b1_frame_intervals_are_differences_of_adjacent_times`, `u4_b1_601_present_times_give_600_frames` | U4 b1 | không có | FAIL |
| `u4_b1_one_slow_frame_in_600_moves_avg_and_max_but_not_p95`, `u4_b1_p95_is_the_ceil_095_n_th_smallest_value`, `u4_b1_summarize_one_value_and_empty` | U4 b1 | không có | FAIL |
| `u4_b1_scenario_names`, `u4_b1_reports_derive_the_contract_traits` | U4 b1 | không có | FAIL |
| `u4_b1_bench_json_has_the_keys_in_contract_order`, `u4_b1_ready_json_has_the_keys_in_contract_order` | U4 b1 | không có | FAIL |
| `u4_b1_write_json_replaces_a_longer_old_file`, `u4_b1_write_json_reports_an_unwritable_path` | U4 b1 | không có | FAIL |
