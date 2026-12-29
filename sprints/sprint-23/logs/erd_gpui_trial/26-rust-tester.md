# rust-tester — SP-23/erd_gpui_trial — U11 b6a, U12, RG-U11-01, RG-U12-01 — vòng 1 — 2026-12-29

- Trạng thái: XONG (viết trước; test mới đang FAIL, RG đã PASS)
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/25-planner.md
- Tiếp tục từ: không có

## Cần xử lý
- Orchestrator/planner: plan §Thứ tự chạy ghi "Chưa viết test hay code U12, U5–U10 khi mục tiêu này chưa đạt", và §Task U12 "Phụ thuộc: U11 đạt mục tiêu mượt hơn React". Lời giao việc yêu cầu viết cả U12 và rust-ui làm cả hai trong một lượt. Đã viết test U12 theo lời giao; cần xác nhận thứ tự này trước khi rust-ui code U12.
- rust-ui, tên mà test giả định (plan không ghi `pub`): mọi field của `Positions`, `FrameTimes`, `TraceFrame`, `FrameTrace` là `pub`; module `erd::positions`, `erd::trace`, `schema::metadata`; `FrameTrace` và `TraceFrame` là `Serialize` (camelCase), ghi bằng `bench::write_json`.
- rust-ui: `tests/cli_inputs.rs` chạy binary thật. File vị trí thiếu, hỏng, hay `view` lớn hơn chỗ còn lại phải thoát mã 1 với đúng một dòng stderr, kể cả khi không có `--bench`/`--ready-file`. Stdin rỗng, JSON cụt, không phải UTF-8 cũng vậy.

## Kết quả

### Test viết trước
| File / tên test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `tests/cli.rs` `rg_u11_01_every_combination_of_old_flags_keeps_the_other_fields` (256 tổ hợp cờ cũ) | RG-U11-01 | PASS cũ |
| `tests/cli.rs` `rg_u12_01_no_args_and_emit_sql_alone_are_read_as_before` | RG-U12-01 | PASS cũ |
| `tests/cli.rs` `u11_b6a_*` (5 test) | U11 b6a | FAIL mới (E0560, E0609: `positions`, `frames`) |
| `tests/cli.rs` `u12_b1_*` (5 test) | U12 b1 | FAIL mới (E0560, E0609: `schema_stdin`) |
| `tests/positions.rs` `u11_b6a_*` (14 test) | U11 b6a | FAIL mới (E0432 `erd::positions`) |
| `tests/trace.rs` `u11_b6a_*` (3 test) | U11 b6a | FAIL mới (E0432 `erd::trace`) |
| `tests/metadata.rs` `u12_b2_*` (11 test) | U12 b2 | FAIL mới (E0432 `schema::metadata`) |
| `tests/metadata.rs` `perf_u12_01_2000_tables_and_75000_columns_within_1_second` (chỉ release) | PERF-U12-01 | FAIL mới (cùng file) |
| `tests/cli_inputs.rs` `u11_b6a_a_bad_positions_file_exits_1` | U11 b6a | FAIL mới (thoát 2: unknown flag) |
| `tests/cli_inputs.rs` `u12_b3_bad_stdin_exits_1_without_a_window` | U12 b3 | FAIL mới (thoát 2: unknown flag) |

- RG chạy trước khi thêm field: `cargo test --locked --release -q --test cli` → 22 passed (20 test cũ + 2 RG). Sau khi thêm field mới, `cli.rs` không biên dịch cho tới khi code xong.
- Sửa test cũ theo plan: hai literal `Args` trong `tests/cli.rs` thêm `positions`, `frames`, `schema_stdin` = `None`; không đổi assert.
- Thân test đã kiểm kiểu bằng `cargo check --tests` trên bản chép crate có stub trong scratchpad (exit 0, đã xoá); crate thật không bị sửa ngoài `tests/`.
- Không chạy `verify` (pha viết trước). `rustfmt --check tests/*.rs` sạch. `s3b-check recheck` đã chạy.

### File test
- Sửa: `tools/erd-gpui-trial/tests/cli.rs`
- Mới: `tools/erd-gpui-trial/tests/{positions,trace,metadata,cli_inputs}.rs`

### Không test được (kiểm bằng đọc code hoặc chạy thật)
- `erd/screen.rs` khi có vị trí: `relayout` không gọi `layout_graph`, khung cố định đúng `view`, `flex_none`, sát sidebar.
- `erd/screen/measure.rs`: đưa bảng `center` vào giữa và `drag` kéo đúng bảng đó; gom khung từ journal; đổi mốc sang epoch; ghi `--frames` cùng JSON bench.
- `main.rs`: đường đầu vào đúng (mở cửa sổ), gồm `--schema-stdin` đọc hết stdin trước khi mở cửa sổ và dùng schema đó (U12 b5).
- `Taskfile.yml` `tools:erd-gpui-trial` (U12 b4).
