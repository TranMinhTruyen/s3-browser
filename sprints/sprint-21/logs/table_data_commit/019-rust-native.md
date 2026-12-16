# rust-native — SP-21/table_data_commit — N16, N17, N18, N19 — vòng sửa 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: `018-code-reviewer.md`
## Cần xử lý
- Cho rust-tester: case N16, N17, N18 (`sqlite_wal.rs` case (e): `open` < 1.000 ms), RG-N16-01, RG-N17-01, RG-N18-01, RG-N19-01; unit `commit.rs` cho `pg_cast_type`, `is_canonical_number`.
## Kết quả
- N16 `commit.rs`: `pg_cast_type` (bỏ độ dài varchar/char/bit, giữ mảng), `Binder::bind` Postgres dùng nó; doc `commit_planned` ở `postgres/actor.rs`.
- N17 `commit.rs`: `is_canonical_number` + nhánh SQLite cột `ty` rỗng -> `CAST(? AS NUMERIC)`.
- N18 `sqlite/mod.rs`: `set_busy`, `busy_timeout_ms` chuyển sang đây, `ensure_wal` = busy 0 -> `switch_to_wal` -> khôi phục 5000; `sqlite/actor.rs` gọi `super::`.
- N19 `sqlserver/actor.rs`: `commit_planned` ROLLBACK khi COMMIT lỗi (trừ huỷ).
- Hợp đồng Go/FE: không đổi. Không thêm crate.
- `verify --only rust --skip-tests`: ĐẠT. `cargo test --lib` + sqlite_commit/wal/exec/table_rows: pass (914 unit), không test nào đổi kỳ vọng.
## Tiến độ
- N16, N17, N18, N19 xong; verify đạt; test không Docker pass.
