# code-reviewer — SP-20/sql_file_native — N6 — vòng 2 — 2026-12-02
- Trạng thái: XONG
- Phản hồi log: `005-code-reviewer.md`, `006-rust-native.md`, `007-rust-tester.md`, `008-verifier.md`

## Cần xử lý

Phạm vi: `git diff --no-index review-1.diff review-2.diff` (chỉ `rust/crates/s3b_file/src/{text,file_io}.rs`, `tests/perf.rs`, `tests/unit/text.rs`), nơi gọi `detect_encoding` (chỉ `text::decode`) và `read_file` (chỉ `dispatch::route`, test). Đối chiếu `plan/sql_file_native.md` N6 bước 6, 7, 10 và case N6 (Q38), `plan.md` D6, §11.4.1. Không có `critical` có sẵn.

### 0. Kết quả review lại
- P1: đã sửa đúng. `detect_encoding` khớp từng bước của plan N6 bước 6 (Q38=A): `first` theo `>= 0x80 || == 0x1B`, lùi tối đa 4096 byte tìm `\n`, `end = min(len, start + 1 MiB)`, `feed(.., end == len)`; giải mã vẫn trên cả `bytes[bom_len..]`. Không panic: `floor <= first <= len`, `start <= first`, `end >= start`. `first = 0` khi không tìm thấy là nhánh không xảy ra (chỉ tới đây khi `from_utf8` lỗi, tức có byte `>= 0x80`), vô hại. Perf release: rust-tester 77/87/80 ms, verifier 139/141/138 ms (mục tiêu ≤ 200).
- B1: đã sửa đúng. `take(MAX_READ_BYTES + 1)` rồi `bytes.len() > MAX_READ_BYTES` → `fileTooLarge`, message cùng dạng plan §11.4.1; `Vec::with_capacity(meta.len())` giữ nguyên nên đường thường không cấp phát thêm.
- Q1: đã sửa đúng (doc `encoding_for` nêu `replacement`, khớp `output_encoding()` của encoding_rs 0.8.44 lib.rs:2992).
- Q2: đã sửa đúng (comment phòng thủ ở vòng lặp `encode`; test đổi tên `encode_large_input_in_shift_jis`, thân giữ nguyên).
- C1: đã sửa đúng (`///` cho `lookup`).

Test case (a)–(f) của N6 (Q38) đủ và phân biệt được cách sửa: (a) và (e) sẽ fail nếu cửa sổ bắt đầu từ đầu file (phương án B) hoặc không giới hạn lùi 4096 byte; (b) assert nội dung giải mã cả file 3 MiB; (d) giữ thứ tự D6 (7-bit ISO-2022-JP → `UTF-8`). `perf.rs` có thêm `assert_eq!(d.encoding, "Shift_JIS")`.

writeFile 10 MB (verifier 281–356 ms so với vòng 1 ~205 ms): **không do thay đổi vòng 2**. Đường ghi (`text::encode`, `normalize_eol`, `file_io::write_file`) chỉ thêm một dòng comment; `perf.rs` đo `write_file` trước `read_file` nên thay đổi đọc không ảnh hưởng số ghi. Cùng vòng 2, rust-tester đo 169/208/190 ms trên cùng code khi không chạy Docker nền; readFile của verifier cũng chậm gần gấp đôi rust-tester (139 so với ~80 ms), khớp với giả thuyết máy bị nhiễu. Không phải phát hiện; nếu cần số chắc chắn, chạy lại `perf.rs` 3 lần sau khi `test-env.sh down`.

### 1. Phát hiện mới
- T1 [low] [tests/unit/text.rs:248](rust/crates/s3b_file/tests/unit/text.rs#L248) (`iso_2022_jp_lines`) và log 007: doc/log nói "encoding_rs không mã hoá được ISO-2022-JP, `ISO_2022_JP.encode` trả UTF-8" là sai: encoding_rs 0.8.44 `output_encoding()` chỉ đổi sang UTF-8 cho `replacement`/UTF-16 (lib.rs:2992-2998), `Encoding::encode` dùng encoder ISO-2022-JP (lib.rs:3328-3343). Dữ liệu dựng tay vẫn đúng nên test vẫn có giá trị → thay helper bằng `enc_bytes(ISO_2022_JP, &repeat("日本語のテキスト", n))` như plan case (c), hoặc ít nhất sửa doc thành "dựng tay: JIS X 0208 = EUC-JP bỏ bit cao". Agent: `rust-tester`.

### 2. Kế hoạch sửa
1. rust-native: không có.
2. rust-tester: T1 (không chặn).
Bỏ qua được (low, không chặn): T1.

## Kết quả

### Vấn đề có sẵn
- (đã ghi vòng 1) [ok_response](rust/crates/s3b_ffi/src/lib.rs#L71): `Vec::with_capacity(256)` cho response ~13 MB.
- [file_io.rs:67](rust/crates/s3b_file/src/file_io.rs#L67): `stamp` lấy từ `metadata` trước khi đọc; file bị sửa giữa hai bước thì stamp cũ đi với nội dung mới (lần lưu sau báo `conflict` thừa, không mất dữ liệu).

### Kết luận
ĐẠT: P1, B1, Q1, Q2, C1 đã sửa đúng; chỉ còn T1 (low). Lệnh của verifier đều PASS trừ dòng perf writeFile, không do thay đổi vòng 2 (xem trên).
<!-- end -->
