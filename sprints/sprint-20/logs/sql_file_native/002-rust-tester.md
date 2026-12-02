# rust-tester — SP-20/sql_file_native — N5, N6, RG-N5-01..05 — vòng 1 — 2026-12-01
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Lỗi cho rust-native: không có.
- Báo cho planner (perf, không phải bug): `readFile` tự dò 10 MB Shift_JIS ở bản release đo 433 ms, vượt mục tiêu 300 ms của plan N6; `writeFile` 183-224 ms (đạt). Lượt đo qua `cargo test --release -p s3b_file --test perf -- --ignored --nocapture` (một máy dev, chưa lặp nhiều lần). Theo plan: ghi số và báo, không tối ưu ngoài plan.
- Lưu ý plan (không phải bug): comment/mô tả `encoding_for` nói ISO-2022-JP bị từ chối khi ghi, nhưng `encoding_rs` có encoder cho ISO-2022-JP nên nó được ghi bình thường; chỉ nhãn trỏ tới `replacement` (vd `iso-2022-kr`) và nhãn lạ bị từ chối. Test dùng `iso-2022-kr`.
- Cần hỏi người dùng: không có.
## Kết quả
- Chế độ: Sprint (N5, N6). `cargo test -q --target x86_64-pc-windows-msvc` toàn workspace: PASS, 0 fail, ignored 5 tổng (4 sẵn có của s3b_db + 1 perf mới). Chạy không Docker (test DB mạng skip theo `skip_or_fail`; verifier chạy lượt `S3B_REQUIRE_DB=1`).
- `cargo fmt --all --check` exit 0; `cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings` exit 0.
- `git diff rust/tests rust/examples` rỗng (không sửa test cũ).

### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-N5-01 | `rust/tests/ffi_protocol.rs`, `ffi_uninit.rs`, `ffi_tls.rs` (nguyên trạng) | PASS |
| RG-N5-02 | `rust/tests/unit/dispatch.rs` (nguyên trạng, qua `use super::*`) | PASS |
| RG-N5-03 | `rust/tests/unit/protocol/mod.rs` (nguyên trạng) | PASS |
| RG-N5-04 | toàn bộ `s3b_db` không Docker: `sqlite_*.rs`, `dispatch_open.rs`, `examples/db_bench`, DB mạng skip | PASS (không Docker; lượt Docker thuộc verifier) |
| RG-N5-05 | fmt + clippy toàn workspace | PASS (fmt/clippy chạy cho cả 3 crate; verifier chạy lại) |

### File test đã thêm
- `rust/crates/s3b_ffi/tests/unit/lib.rs` (15 test) + 3 dòng `#[cfg(test)] #[path = "../tests/unit/lib.rs"] mod tests;` cuối `rust/crates/s3b_ffi/src/lib.rs`.
- `rust/crates/s3b_file/tests/unit/text.rs` (24 test, dò 9 encoding, BOM, eol, unmappable, nhãn lạ) + 3 dòng nối cuối `src/text.rs`.
- `rust/crates/s3b_file/tests/unit/file_io.rs` (nhiều test: not found, notAFile, quá 10 MiB, đúng 10 MiB, conflict modified/deleted, force, unmappable không chạm đĩa, readonly, thư mục cha thiếu, statFiles) + 3 dòng nối cuối `src/file_io.rs`. Tổng 35 test unit cho `s3b_file`.
- `rust/crates/s3b_file/tests/ffi.rs` (8 test, qua `s3b_call`/`s3b_free`: 6 key readFile, 3 dạng status writeFile, statFiles, mã lỗi, JSON hỏng, con trỏ null).
- `rust/crates/s3b_file/tests/perf.rs` (`#[ignore]`).
- Windows-1258 tự dò ra đúng `windows-1258` với mẫu tiếng Việt dạng tổ hợp (chỉ ghi nhận). Mẫu 1258 phải dùng chữ + dấu rời vì bảng 1258 không có chữ dựng sẵn như ế, ệ.

### Coverage (cargo llvm-cov, dòng; branch cần nightly nên không đo)
| File | Lines |
|---|---|
| s3b_ffi/src/lib.rs | 95.35% |
| s3b_file/src/dispatch.rs | 100% |
| s3b_file/src/ffi.rs | 100% |
| s3b_file/src/file_io.rs | 95.40% |
| s3b_file/src/text.rs | 99.07% |

### Không test được
- Panic giả lập qua `s3b_file`: crate không có method test panic; panic được kiểm ở `s3b_ffi` (handler `panic!` → -1, out null).
- Bản release FFI `s3b_free` double-free: không kiểm (hành vi không xác định).
## Tiến độ
- s3b_ffi: unit test viết xong, 15 pass.
- s3b_file: text, file_io, ffi, perf viết xong; sửa test (mẫu windows-1258, nhãn iso-2022-kr); 35 + 8 pass.
- Toàn workspace test/fmt/clippy pass; perf đo xong.
<!-- end -->
