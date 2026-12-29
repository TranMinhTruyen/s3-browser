# rust-tester — SP-23/db_objects — N1 (B2) — vòng 1 — 2026-12-29

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/13-code-reviewer.md
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho rust-native
- B2 [medium] [schema.rs:489](../../../../rust/src/drivers/postgres/schema.rs#L489), `table_stats`.
  - Kịch bản: PG test, `p` phân mảnh (`p1`; `p2` phân mảnh tiếp, có `p2a`), 300 dòng, `ANALYZE p`. `pg_class.reltuples` đã là `p` = 300, `p2` = 200 (test assert và đạt).
  - Mong đợi: `tableStats` trả `rows` `p` = 300, `p2` = 200; `p1` = 100, `p2a` = 200.
  - Thực tế: `p1`, `p2a` đúng; `p` là `null` (`table_stats_postgres.rs:220`: `assertion left == right failed: p`, left `Null`, right `300`). `p2` đứng sau `p` trong vòng lặp nên chưa được chạy tới.
  - Sửa theo log 13: `CASE WHEN c.reltuples > 0 OR (c.relkind <> 'p' AND c.reltuples = 0) THEN c.reltuples::int8 END`.
  - Tiêu chí xong: 11/11 test của `--test table_stats_postgres` pass với `S3B_REQUIRE_DB=1`.

### Ghi chú cho orchestrator
- `memory/pitfalls.md` (dòng 2026-12-29 `postgres table stats`) ghi cách tránh là "cộng từ các partition con", khác cách sửa của log 13 (đọc `reltuples` của bảng cha). Test làm theo log 13; nên sửa dòng pitfall cho khớp.
- Không chạy được `s3b-check recheck`: exe hiện tại không có lệnh này (chỉ in cách dùng).

## Kết quả

### Test viết trước
File `rust/tests/table_stats_postgres.rs`.

| Test | Mã | Code hiện tại |
|---|---|---|
| `table_stats_sums_the_whole_partition_tree_for_a_partitioned_table` (thêm: sau `ANALYZE p`, `rows` của cả cây; giữ assert cũ "p chưa ANALYZE") | N1 / B2 | FAIL (mong đợi) |
| `table_stats_of_analyzed_empty_tables_is_null_for_a_partitioned_parent_and_zero_otherwise` (mới: `p` rỗng đã ANALYZE, `reltuples` = 0, thì `null`; `p1` và bảng thường rỗng thì 0) | N1 / B2, giữ hành vi | PASS; là test chặn hồi quy cho bản sửa, không phải test tái hiện |

- Chạy: `S3B_REQUIRE_DB=1 cargo test -p s3b_db --test table_stats_postgres`, server PostgreSQL thật của test-env: 10 pass, 1 fail, 0 skip.
- `cargo fmt --all -- --check`: đạt. Không chạy `verify` đầy đủ và clippy (chế độ viết trước).
- Không sửa code production, không đổi assert cũ.
