# code-reviewer — SP-20/sql_file_native — N5, N6, B11 — vòng 1 — 2026-12-01
- Trạng thái: XONG
- Phản hồi log: `001-rust-native.md`, `002-rust-tester.md`, `003-go-backend.md`, `004-verifier.md`

## Cần xử lý

Phạm vi: `git diff HEAD` (build/Taskfile.yml, build/windows/Taskfile.yml, build/windows/nsis/project.nsi, rust/Cargo.toml, rust/Cargo.lock, rust/src/{ffi,dispatch}.rs, rust/src/protocol/mod.rs) và `rust/crates/**` (untracked), đối chiếu `plan.md` §11.3 D1–D7/D24/D25/D31, §11.4.1 và `plan/sql_file_native.md`. Không có `critical` có sẵn.

Checklist review của branch: mọi dòng đạt.
- `#[unsafe(no_mangle)]` chỉ ở `rust/src/ffi.rs` và `rust/crates/s3b_file/src/ffi.rs`; `s3b_ffi` không export; thân `s3b_call`/`s3b_free` hai DLL là một lời gọi `s3b_ffi::call`/`free`.
- Mọi khối `unsafe` có `// SAFETY:`; không `unwrap`/`expect` ngoài test; `[profile.release] panic = "unwind"` còn ở gốc (áp cho cả workspace).
- `s3b_file` chỉ phụ thuộc `s3b_ffi`, `serde`, `serde_json`, `encoding_rs`, `chardetng` (Cargo.lock chỉ thêm `chardetng 0.1.17`, `s3b_ffi`, `s3b_file`); không thread/tokio/mimalloc.
- `write_file`: mã hoá trước, `unmappable` trả ngay không chạm đĩa; kiểm `notAFile` và xung đột trước `fs::write`; `message` lỗi chỉ là `io::Error::to_string()` hoặc chuỗi cố định.
- `s3b_db::protocol` re-export (`pub use s3b_ffi::{ApiError as DbError, ...}`) giữ mọi đường dẫn cũ; `ffi.rs` giữ 4 hàm, mã trả về 0/1/2/-1; `#[cfg(test)] use RawValue/missing_field` trong `dispatch.rs` là cần thiết vì test cũ dùng `use super::*` và plan cấm sửa test cũ.
- Rủi ro được nêu: `normalize_eol` đúng cho `\r\n`, `\r` đơn, `\r` cuối chuỗi, ký tự nhiều byte (cắt chuỗi chỉ ở vị trí byte ASCII); `line` của `unmappable` đếm `\n` trên văn bản đã đổi CRLF, số `\n` không đổi nên khớp hợp đồng (chỉ lệch khi `content` có `\r` đơn, CodeMirror không sinh); UTF-16BE dùng `to_be_bytes`; BOM chỉ cho UTF-8/UTF-16 (`bom_bytes`).
- Không đổi `rust/src/drivers/**`, `registry.rs`, `runtime.rs`, `rust/tests/**`, `rust/examples/**`, `.github/workflows/**`, Go, `frontend/**`.
- `cargo fmt --check` (không `--all`, như CI `quality.yml`) đã phủ cả `crates/s3b_ffi`, `crates/s3b_file` (kiểm bằng `cargo fmt --check -v`), nên RG-N5-05 đúng trên CI.
- Lệch plan được chấp nhận: `copy:dll` dùng hai `Copy-Item` thay `foreach ($n ...)` vì Task (mvdan/sh) expand `$n` trong chuỗi nháy kép; hành vi như plan.
- Đã thử: ghi đè file có thuộc tính Hidden bằng `write_file` trên Windows (rustc 1.100) → `Saved` (không dính lỗi `CREATE_ALWAYS` + hidden).

### P1 [medium] `readFile` tự dò tốn ~95% thời gian ở `chardetng` quét cả 10 MB; trong khuôn plan không giảm được đáng kể — Cần người dùng quyết
- Vị trí: [text.rs:596-600](rust/crates/s3b_file/src/text.rs#L596) (`det.feed(bytes, true)` trên toàn bộ file).
- Vấn đề: đo từng pha bằng script tạm (bản release, file Shift_JIS 10 MB, chép đúng mẫu `tests/perf.rs`): `from_utf8` < 5 µs (dừng ở byte lỗi đầu tiên), `chardetng` cả file **550–760 ms**, `decode_without_bom_handling` 16–22 ms, `normalize_eol` 12–14 ms, `serde_json` ghi `content` 12–17 ms. `chardetng` tốn theo mọi byte, kể cả ASCII (file gần như toàn ASCII còn chậm hơn: 694 ms). Phần ngoài `chardetng` chỉ ~30–50 ms, nên mọi tối ưu không đổi hợp đồng `feed(&bytes, true)` (bỏ copy ở `normalize_eol`, cấp sẵn buffer JSON) chỉ bớt được vài % và không đưa về 300 ms. "Mở lại với encoding" (có nhãn, không dò) chỉ 15–22 ms.
- Kịch bản: mở file `.sql` 10 MB Shift_JIS → Go chặn ~470 ms (verifier) trước khi tab hiện nội dung; tăng tuyến tính theo kích thước file, chặn ở 10 MB.
- Đo cho phương án: `chardetng` chỉ nạp 1 MiB → 52–72 ms (vẫn ra `Shift_JIS`), tức `readFile` 10 MB ước ~100–130 ms.
- Cần người dùng quyết (đổi hợp đồng §11.4.1 "`feed(&bytes, true)`"):
  - **A (đề xuất)**: chỉ đưa vào `chardetng` một cửa sổ tối đa 1 MiB bắt đầu từ đầu dòng chứa byte "không phải ASCII thường" đầu tiên (`b >= 0x80` hoặc `b == 0x1B` để không bỏ sót escape của ISO-2022-JP); file nhỏ hơn cửa sổ vẫn dò đủ như cũ. ~100–130 ms cho 10 MB; vẫn đúng khi tiếng Nhật chỉ xuất hiện sau 1 MiB ASCII đầu file.
  - B: cửa sổ 1 MiB tính từ đầu file. Đơn giản nhất, cùng tốc độ, nhưng file có hơn 1 MiB ASCII rồi mới tới ký tự Nhật/Trung sẽ bị dò thành `windows-1252` (mojibake, không mất dữ liệu: người dùng "Mở lại với").
  - C: giữ nguyên (dò cả file), chấp nhận ~470 ms và sửa mục tiêu plan thành ≤ 500 ms.
- Phương án sửa (nếu chọn A), chỉ trong `decode` nhánh `None`:
  ```rust
  // trước
  None => {
      let mut det = chardetng::EncodingDetector::new();
      det.feed(bytes, true);
      (det.guess(None, false), 0)
  }
  // sau
  None => (detect(bytes), 0),

  /// Dò bằng `chardetng` trên tối đa `DETECT_WINDOW` byte: dò cả file 10 MB tốn ~500 ms, 1 MiB đủ để
  /// phân biệt encoding. Cửa sổ bắt đầu từ đầu dòng chứa byte non-ASCII (hoặc ESC của ISO-2022-JP)
  /// đầu tiên, để file có phần đầu toàn ASCII vẫn dò theo phần chữ thật.
  fn detect(bytes: &[u8]) -> &'static Encoding {
      const DETECT_WINDOW: usize = 1 << 20;
      let first = bytes.iter().position(|&b| b >= 0x80 || b == 0x1B).unwrap_or(0);
      let start = bytes[..first].iter().rposition(|&b| b == b'\n').map_or(0, |i| i + 1);
      let end = bytes.len().min(start + DETECT_WINDOW);
      let mut det = chardetng::EncodingDetector::new();
      det.feed(&bytes[start..end], end == bytes.len());
      det.guess(None, false)
  }
  ```
  `chardetng` nhận dữ liệu theo luồng nên cắt giữa ký tự nhiều byte với `last=false` vẫn đúng; `guess` gọi được sau `feed(.., false)`. Sửa luôn §11.4.1/D6 của plan (planner) cho khớp.
- Test cần thêm (rust-tester, nếu chọn A): `text.rs`: file > 1 MiB toàn ASCII rồi mới tới đoạn Shift_JIS ≥ 200 byte → `Shift_JIS`; file ISO-2022-JP > 1 MiB → `ISO-2022-JP`; giữ nguyên các case dò 9 encoding hiện có. Chạy lại `tests/perf.rs` (release, 3 lần) ghi số.
- Tiêu chí xong: A/B: `readFile` 10 MB Shift_JIS tự dò ≤ 300 ms ở `perf.rs` bản release; C: plan ghi mục tiêu mới và đóng mã.
- Agent sửa: `rust-native` (+ `rust-tester`); planner sửa hợp đồng §11.4.1 trước khi giao.

### Phát hiện low (không chặn)
- B1 [low] [file_io.rs:340-343](rust/crates/s3b_file/src/file_io.rs#L340): giới hạn 10 MiB chỉ kiểm trên `metadata` lấy trước khi mở; file bị ghi thêm giữa `metadata` và `read_to_end` thì đọc vượt giới hạn không chặn (biên hiếm, ví dụ file đang được tool khác append) → đọc bằng `f.take(MAX_READ_BYTES + 1).read_to_end(&mut bytes)` rồi `bytes.len() as u64 > MAX_READ_BYTES` → `fileTooLarge` như nhánh trên. Agent: `rust-native` (+ `rust-tester`: không cần case mới, giữ `read_over_limit_is_file_too_large_and_exact_limit_reads`).
- Q1 [low] [text.rs:552-553](rust/crates/s3b_file/src/text.rs#L552): doc `encoding_for` nói ISO-2022-JP bị từ chối khi ghi, thực tế `encoding_rs` có encoder ISO-2022-JP, chỉ encoding `replacement` (nhãn `iso-2022-kr`, `replacement`...) có `output_encoding() != self` → sửa doc thành "nhãn lạ hoặc nhãn trỏ tới `replacement` (chỉ giải mã được) bị từ chối". Agent: `rust-native`.
- Q2 [low] [text.rs:679-691](rust/crates/s3b_file/src/text.rs#L679): buffer cấp theo `max_buffer_length_from_utf8_without_replacement` (cận trên worst-case) nên nhánh `OutputFull`/`resize` không bao giờ chạy; test `encode_large_input_exercises_output_growth` ([unit/text.rs:219](rust/crates/s3b_file/tests/unit/text.rs#L219)) đặt tên theo nhánh mà nó không chạm → giữ vòng lặp theo plan nhưng thêm comment "phòng thủ: cap là cận trên nên thường một lượt" và đổi tên test thành `encode_large_input_in_shift_jis`. Agent: `rust-native` (comment) + `rust-tester` (tên test).
- C1 [low] [text.rs:562](rust/crates/s3b_file/src/text.rs#L562): `fn lookup` thiếu `///` (rust.md: mọi fn có `///`) → thêm `/// Tra encoding theo nhãn cho việc đọc: chỉ nhãn lạ mới lỗi.` Agent: `rust-native`.

### Kế hoạch sửa
1. Cần người dùng quyết trước: P1 (A đề xuất / B / C). Planner cập nhật §11.4.1, D6 và mục tiêu perf theo lựa chọn.
2. rust-native: P1 (nếu A/B), B1, Q1, Q2 (comment), C1.
3. rust-tester: test cho P1 (nếu A/B), đổi tên test Q2, chạy lại `perf.rs` release 3 lần, `cargo test` workspace.
4. go-backend: không có.
Bỏ qua được (low, không chặn): B1, Q1, Q2, C1.

## Kết quả

### Vấn đề có sẵn
- [ok_response](rust/crates/s3b_ffi/src/lib.rs#L71): `Vec::with_capacity(256)` cho response ~13 MB (readFile 10 MB) → ~16 lần realloc và `into_boxed_slice` ở `call` có thể copy thêm một lần; code chuyển nguyên văn từ `s3b_db`, chi phí đo được ~15 ms.

### Cần cập nhật plan (không phải CLAUDE.md)
- Checklist verifier và RG-B11-01 ghi `go tool wails3 task common:build:dll` → `build/bin` có 2 DLL, nhưng `build:dll` không chép; `copy:dll` là `internal` và chỉ chạy qua `windows:build`/`build:portable`/`package`. Đổi bước kiểm thành `windows:build` (theo `004-verifier.md`).
- Cần cập nhật `docs/conventions/rust.md`, `go.md`, `.claude/agents/rust-native.md`, `rust-tester.md`: đã liệt kê ở D24 của plan, không có lệch mới.

### Kết luận
CHƯA ĐẠT: đang chặn P1 (Cần người dùng quyết). Chọn C thì branch ĐẠT ngay (các mã còn lại đều low).
<!-- end -->
