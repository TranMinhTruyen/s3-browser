# rust-native — SP-22/mongo_documents — Huỷ SQL, N6 bước 6, 7 (SQL Server) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: `134-rust-tester.md`
- Tiếp tục từ: không có
- Log đã đọc: `134-rust-tester.md`

## Thiết kế
- N6 b6: `record` (sửa) — truyền `rows_affected = None` cho `WriteLog::record`; batch lỗi vẫn không tính. Ước lượng: 0 dòng thêm.
- N6 b7: `release_if_stale`, `next_page`, `settle`, `finish_execute` (sửa) — người dùng huỷ thì bật `lost`; `release_if_stale` luôn lấy `lost` ra. Không thêm field, không đổi chữ ký. Ước lượng: +10 dòng.
- N6 b7: `assigns_column(after_set) -> bool` (thêm) — vào: phần sau `set`; ra: có dạng `cột = / op=` không. Helper một chỗ: viết thẳng vào `changes_session_state` sẽ khó đọc. Ước lượng: +15 dòng, 1 hàm.

## Cần xử lý
### Test cần tester xem
- `the_set_of_an_update_does_not_change_session_state` / `a_set_outside_an_update_...`: thiếu case `UPDATE STATISTICS t\nSET NOCOUNT ON` không `;` (bảng Case mới của plan, dòng N6 b7). Code trả `true` (đọc code, chưa có test).

### Dòng chưa có test
- `assigns_column`: phép gán gộp (`+=`, `-=`, `*=`, `/=`, `%=`, `&=`, `^=`, `|=`), cột `t.a`/`[a]`, `SET @x = 1` (phải vẫn tính đổi trạng thái).
- `finish_execute`: người dùng huỷ đúng lúc đang đếm `@@ROWCOUNT` (kết nối bị bỏ, lần sau báo reset).

### Cần hỏi người dùng
- không có

### Báo cho planner
- Đọc code, chưa tái hiện: thông báo reset một lần do lệnh đầu tiên gọi `ensure_connected` nhận, kể cả lệnh của app (`tableRows`, cây schema...) trên cùng connection. Khi đó lần Run kế tiếp chạy im lặng. Hành vi này có sẵn từ đường bỏ cursor (sprint-19), Q56 dùng lại nên cũng chịu.

## Kết quả
- Task: N6 bước 6, 7 XONG. File sửa: `rust/src/drivers/sqlserver/actor.rs`. Không thêm crate, không đổi chữ ký export.
- Test viết trước: unit `sqlserver::actor` 37/37; `tests/mssql.rs` 94 pass, 0 fail, 1 ignored.
- DB thật: SQL Server (`S3B_REQUIRE_DB=1`); `verify --only rust --require-db --base origin/SP-22/release` ĐẠT (cargo test PASS 317s), 2 CẢNH BÁO ("File Rust đổi có test", "Test cũ không bị sửa").
- Đã rà lại: 1/1 file; lỗi tự tìm thấy: không có.
- `recheck`: đã chạy.
- Container: `mssql` đang `exited` trước lượt này; đã `env up --profile mssql`, xong `env down --profile mssql` (container bị xoá, giữ volume). Container khác không đụng.
- API cho Go: không đổi method/JSON/mã lỗi. `sqlError` reset đổi chữ: `connection was reset (session state lost: transaction, database, #temp, SET); run again`; nay phát cả sau khi người dùng huỷ.

## Hàm đã sửa (`rust/src/drivers/sqlserver/actor.rs`)
- `release_if_stale`: luôn lấy `lost` ra, kể cả khi connection còn.
- `ensure_connected`: đổi câu báo.
- `Held::next_page`, `Held::settle`, `finish_execute`: người dùng huỷ thì bật `lost`.
- `record`: không truyền `rows_affected`.
- `changes_session_state`: bỏ qua `SET` của `UPDATE`; thêm `assigns_column`.
