# rust-native — SP-23/db_objects — N1 (B2) — vòng 1 — 2026-12-29

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/13-code-reviewer.md, 14-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý

- Ghi chú cho orchestrator: `s3b-check.exe recheck` vẫn in cách dùng (exit 2) dù `tools/s3b-check/src/recheck.rs` có sẵn; `go tool wails3 task tools:s3b-check` báo "up to date" nên exe không được build lại. VS Code chưa được yêu cầu chạy lại flycheck. Không ảnh hưởng code.

## Thiết kế

- B2: `table_stats` (PostgreSQL) — đổi đúng một biểu thức SQL cột `rows`: `reltuples` > 0 thì lấy cho mọi relkind; = 0 chỉ lấy khi relkind khác `p`; còn lại null (theo log 13).
  Vì sao: PG 14+ ghi `reltuples` cho bảng cha khi `ANALYZE`; PG < 14 luôn ghi 0 nên 0 ở `p` là chưa biết. Ước lượng: +1 dòng comment, 0 hàm mới

## Kết quả

- B2: đã sửa. Q2: không sửa (ngoài vòng này).
- File đã sửa: `rust/src/drivers/postgres/schema.rs` (`table_stats`). Không thêm crate.
- Test viết trước → pass: `--test table_stats_postgres` 11/11 (`S3B_REQUIRE_DB=1`).
- Đã rà lại: 1/1 file production đổi trong vòng này; lỗi tự tìm thấy: không có.
- DB thật: PostgreSQL 11/11 PASS; `verify --only rust --require-db --base 03088558` chạy đủ `cargo test`, PASS.
- Hàm đã sửa: `table_stats` (`rust/src/drivers/postgres/schema.rs`): bảng phân mảnh đã `ANALYZE` trả `rows` từ `reltuples` của bảng cha; chưa ANALYZE hoặc `reltuples` = 0 thì null.
- API cho Go: không đổi method, JSON, mã lỗi hay chữ ký export.

| Kiểm tra (`s3b-check verify`) | Kết quả |
|---|---|
| FFI an toàn | PASS |
| File Rust đổi có test | CẢNH BÁO (`postgres/schema.rs` test ở `rust/tests/*.rs`) |
| Test cũ không bị sửa | CẢNH BÁO (2 file test frontend, không thuộc Rust) |
| i18n | PASS |
| cargo fmt / clippy / build DLL / test | PASS |

Kết luận tool: ĐẠT.

- Log đã đọc: `13-code-reviewer.md`, `14-rust-tester.md`.
