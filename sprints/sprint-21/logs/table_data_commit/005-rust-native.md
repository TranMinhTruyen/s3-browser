# rust-native — SP-21/table_data_commit — N5 — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Cho rust-tester (T1): `rust/tests/unit/drivers/actor.rs:97` khởi tạo `Methods` đủ field, thiếu `commit` nên `cargo clippy --all-targets`/`cargo test` lib không build (E0063). Sửa: thêm `..Methods::NONE` hoặc `commit: false`.
- Cho rust-tester (T2): `rust/src/drivers/commit.rs` chưa có `#[cfg(test)] #[path = "../../tests/unit/drivers/commit.rs"] mod tests;` (tool báo "không có #[cfg(test)]"); thêm cùng file test.
- Báo planner (không chặn): plan N5 bước 3 và danh sách file nói `Dialect::quote_ident` gọi `quote_ident` của 4 driver sau khi đổi `pub(super)` -> `pub(crate)`. Không làm được vì `mod schema;` private trong từng `drivers/<db>/mod.rs`, `drivers::commit` không với tới. Đã làm: `commit::plan(dialect, quote: fn(&str) -> String, p, table_columns)`; driver truyền `schema::quote_ident` của chính nó. Không cần đổi `schema.rs` nào; `Dialect` chỉ quyết placeholder/INSERT rỗng. N6 truyền `schema::quote_ident` tương tự.
- Ngoài danh sách file: `mysql/actor.rs`, `sqlserver/actor.rs` thêm `..Methods::NONE` (compile vì `Methods` có field mới; N6 bật `commit: true`).
## Kết quả
- File sửa: protocol/mod.rs, dispatch.rs, drivers/{mod,actor,commit(mới)}.rs, sqlite/{actor,mod}.rs, postgres/actor.rs, mysql/actor.rs, sqlserver/actor.rs.
- Hợp đồng §4.1.2/§4.1.5: không đổi. `readOnly` mới (`protocol::READ_ONLY`).
- Hàm: `commit::plan`, `Planned::failure`, `CommitResult::{committed,rolled_back}`, `row_count_message`; `sqlite::actor::{Session::new(conn, read_only), Session::commit, commit_planned, control, run_planned}`; `postgres::actor::{PgActor::commit, commit_planned, run_planned}`; `Cmd::Commit`, `Methods.commit`, `Driver::commit`, `route "commit"`.
- Quy ước: `key` cắt gồm cả `…` (giá trị ≤ 50, cả chuỗi ≤ 200 ký tự); `changes` rỗng hoặc cột lạ -> `invalidRequest`; cột khoá = PK có trong `columns`, không có thì mọi cột; hex sai -> failure của chính câu đó (chạy theo thứ tự, không gửi SQL).
- Kiểm tay (probe tạm đã xoá): SQLite sửa 1 + thêm 2 (BLOB `0x0aff` = 2 byte, dòng toàn NULL) + xoá 1 -> `applied 4`; sửa vi phạm UNIQUE -> failure `update id=1`, DB không đổi; read-only -> `readOnly`. PG chưa chạy (không Docker).
- `sqlite_wal` 9/9, `sqlite_close` + `sqlite_cursor` 46/46 pass. `s3b-check verify --only rust --skip-tests`: fmt PASS, build PASS, clippy FAIL chỉ do T1 (file test); `cargo clippy -- -D warnings` (lib) sạch. graphify update đã chạy.
## Tiến độ
- protocol + 5 chỗ lệnh + commit.rs + SQLite + PG xong; probe SQLite ok; verify như trên.
<!-- end -->
