# rust-tester — SP-21/table_data_commit — N5 — vòng 1 — 2026-12-09
- Trạng thái: XONG (không có lỗi chặn cho rust-native)
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/005-rust-native.md
## Cần xử lý
- Ghi chú cho rust-native (không chặn): `commit` SQLite huỷ khi đang chờ khoá ghi (`BEGIN IMMEDIATE` bị connection khác giữ) chỉ trả `cancelled` sau ~5,5 giây (hết busy timeout), không tức thì. Kết quả cuối đúng (`cancelled`, không ghi gì, connection dùng lại được). Test `cancel_while_waiting_for_the_write_lock_...` chấp nhận độ trễ này; cần quyết định có chấp nhận không.
## Kết quả
- T1: `rust/tests/unit/drivers/actor.rs` thêm `..Methods::NONE` (build lại được).
- T2: `rust/tests/unit/drivers/commit.rs` (25 test thuần) + 3 dòng `#[cfg(test)]/#[path]/mod tests;` cuối `rust/src/drivers/commit.rs`.
- `rust/tests/sqlite_commit.rs` (23 test, pass): sửa 2 + thêm 1 + xoá 1 -> applied 4, BLOB `0x0aff` = 2 byte; thứ tự xoá/sửa/thêm; UNIQUE ở câu 3 -> rollback, failure kind/key; không PK trùng dòng -> "matched 2"; IS NULL; matched 0; PK nhiều cột; cắt key (50/200, `…`); hex sai; invalidRequest (columns rỗng, cột lạ, sai độ dài, changes rỗng/cột lạ, JSON sai kiểu); tableNotFound; connNotFound; change set rỗng -> 0/0; quote tên + bind; readOnly; huỷ; N14 (d); RG-N5-01; RG-N5-02.
- `rust/tests/postgres_commit.rs` (15 test, pass với Docker thật, `S3B_REQUIRE_DB=1`, 0 skip): như trên cộng bytea `0x0aff`/`0x00ff10`, bảng không PK dòng trùng, ép kiểu (bigint 9007199254740993, numeric, timestamp, boolean, uuid, jsonb, date), sai kiểu -> failure câu đó, DEFAULT VALUES, huỷ khi chờ khoá bảng.
- `s3b-check verify --only rust --require-db`: PASS (fmt, clippy, build, cargo test 236s, FFI an toàn, file Rust đổi có test). `cargo clippy --tests -- -D warnings` sạch, `cargo fmt --check` sạch.
## Tiến độ
- T1, T2, sqlite_commit, postgres_commit viết xong; sửa 2 lỗi test (id sau xoá dòng cuối được dùng lại vì không AUTOINCREMENT; file SQLite phải tạo trước `open`).
<!-- end -->
