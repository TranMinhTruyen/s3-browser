# rust-tester — SP-20/sql_file_native — N6 (Q38, Q2) — vòng 2 — 2026-12-01
- Trạng thái: XONG
- Phản hồi log: `006-rust-native.md`
## Cần xử lý
Lỗi cho rust-native: không có. Cần hỏi: không.
## Kết quả
- Test thêm trong `rust/crates/s3b_file/tests/unit/text.rs`: (a) `detect_window_skips_long_ascii_prefix_to_shift_jis`, (b) `detect_window_cut_mid_file_still_decodes_whole_file` (~3 MiB), (c) `detect_window_finds_iso_2022_jp_after_ascii_prefix` (gọi `detect_encoding`), (d) `seven_bit_iso_2022_jp_data_decodes_as_utf8`, (e) `detect_window_single_long_ascii_line_looks_back_at_most_4096`; (f) test dò cũ pass nguyên trạng.
- ISO-2022-JP: `ISO_2022_JP.encode` của encoding_rs trả UTF-8 (output_encoding), nên dữ liệu dựng tay: EUC-JP bỏ bit cao, bọc `ESC $ B ... ESC ( B`.
- Q2: đổi tên thành `encode_large_input_in_shift_jis`, thân giữ nguyên.
- B1: không thêm case (đúng plan); `read_over_limit_is_file_too_large_and_exact_limit_reads` pass.
- `perf.rs`: thêm `assert_eq!(d.encoding, "Shift_JIS")`.
- Perf release 3 lần (ms): readFile 77 / 87 / 80 (mục tiêu <= 200, đạt); writeFile 169 / 208 / 190 (<= 300, đạt); encoding Shift_JIS.
- Lệnh: `cargo test --workspace` toàn bộ pass (s3b_file lib 40, ffi 8, perf 1 ignored); `cargo fmt --check` OK (sau `cargo fmt` trên file test); clippy `--workspace --all-targets -D warnings` OK.
<!-- end -->
