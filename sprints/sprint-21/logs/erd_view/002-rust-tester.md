# rust-tester — SP-21/erd_view — N21 — vòng 1 — 2026-12-15
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có.
- Lỗi cho rust-native: không có.
- Cần hỏi người dùng: không có.
- Ghi chú: lần verify đầu có 1 fail `mysql.rs::cancel_while_peeking_the_next_row_is_cancelled_not_deferred::mariadb` (test cũ, assert thời gian huỷ < 2 s, không liên quan N21; chạy riêng 3 lần đều PASS, verify lần hai PASS toàn bộ). Nghi flaky khi máy tải do chạy song song với test mới; không sửa assert.
## Kết quả
- Test mới: 12 (unit `foreign_key.rs`) + 3 (unit `drivers/mod.rs`: `supported_by`, `request`/`reject_cancelled`, ma trận RG-N21-01) + 1 (actor: `Bare` mặc định từ chối; thêm `createForeignKey` vào test huỷ-trước-khi-chạy sẵn có) + 15 (tích hợp `create_foreign_key.rs`) = 31 test mới / 2 test cũ được mở rộng (chỉ thêm assert, không đổi assert cũ).
- `s3b-check verify --only rust --require-db`: ĐẠT (fmt, clippy, build, test; FFI an toàn; file đổi có test). Docker chạy đủ, `S3B_REQUIRE_DB=1`, không test nào bị skip.
### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-N21-01 | `drivers::tests::rg_n21_01_support_matrix_of_old_commands_is_unchanged` (bảng `supported_by` lệnh cũ × 7 driver); `create_foreign_key::rg_n21_01_old_commands_behave_as_before_on_all_seven_drivers` (execute, listDatabases, schemaMetadata, schemaTree, tableInfo, tableRows, commit, method lạ trên SQLite/PG/MySQL/MariaDB/SQL Server/Mongo/Redis) | PASS |
### Hàm đã kiểm
| Hàm | Nơi gọi đã kiểm | Kịch bản | Kết quả |
|---|---|---|---|
| `foreign_key::build_sql` | 3 `Driver::create_foreign_key` -> actor `run` -> `dispatch` `createForeignKey` | câu 3 dialect đúng ví dụ §4.1.7; quote giả kiểm đúng vị trí từng tên; tên có `"`/backtick/`]`, dấu chấm, khoảng trắng; trim tên; mọi hành động hợp lệ; `SET DEFAULT` ở MySQL, `RESTRICT` ở SQL Server, chữ thường, rỗng, khoảng trắng thừa, chuỗi SQL chèn -> `invalidRequest` (thông báo không lặp lại chuỗi chèn); tên rỗng/toàn khoảng trắng; `Dialect::Sqlite`; thiếu `onDelete`/`onUpdate` -> lỗi parse; `dryRun` mặc định false | PASS |
| `create_foreign_key` PG, MySQL, MariaDB, SQL Server | FFI `s3b_call` | `dryRun` không tạo FK (chèn dòng mồ côi vẫn được, `schemaMetadata`/`tableInfo` rỗng); `dryRun` vắng = chạy thật; chạy thật trả đúng câu của `dryRun` và đúng hợp đồng, đọc lại bằng `schemaMetadata` (name, columns, refSchema, refTable, refColumns) và FK có tác dụng; ON DELETE/ON UPDATE đọc lại bằng `tableInfo` (3 cặp); tên có ký tự quote/dấu chấm/khoảng trắng; sai kiểu cột và dữ liệu mồ côi -> `sqlError` kèm thông báo gốc, connection dùng lại được, tạo lại được; trùng tên ràng buộc, bảng tham chiếu không tồn tại -> `sqlError`; tham số sai kiểu/thiếu -> `invalidRequest`; `connNotFound` | PASS |
| Huỷ | FFI `s3b_cancel` | huỷ khi chờ khoá bảng (connection khác giữ khoá) -> `cancelled`, không tạo FK (kiểm sau khi nhả khoá bằng lệnh cùng connection), connection dùng lại và tạo FK được; request xếp hàng sau request đang bị khoá rồi bị huỷ -> `cancelled`, không chạy (nếu chạy sẽ là `sqlError` trùng tên); huỷ trước khi actor lấy (unit actor + `reject_cancelled`) | PASS |
| `supported_by` | `Cmd` | chỉ postgres, mysql, mariadb, sqlserver; tên lạ và `None` bị chặn | PASS |
| SQLite, MongoDB, Redis | FFI | `invalidRequest` "method not supported by driver", connection vẫn dùng được; SQLite cả `dryRun` true/false và params hỏng | PASS |
### File test đã thêm / sửa
- Thêm `rust/tests/create_foreign_key.rs` (tích hợp), `rust/tests/unit/drivers/foreign_key.rs` (unit).
- Sửa `rust/src/drivers/foreign_key.rs` (chỉ 3 dòng `#[cfg(test)]`/`#[path]`/`mod tests;` ở cuối), `rust/tests/unit/drivers/mod.rs` (thêm test), `rust/tests/unit/drivers/actor.rs` (thêm helper và case `createForeignKey`).
- Không thêm crate. Bảng tạo tên `s3b_fk_*` trong schema mặc định (public, s3b, dbo), xoá sau test. Mật khẩu chỉ qua helper sẵn có.
### Coverage
- Chưa đo (`cargo llvm-cov` không chạy trong lượt này).
### Không test được
- `SET DEFAULT` chạy thật trên DB: cần cột có DEFAULT, chỉ kiểm câu dựng (`dryRun`) và `invalidRequest` ở MySQL.
- Test huỷ chờ khoá dùng vòng `recv_timeout(50ms)` + `cancel` (cùng kiểu test `*_commit.rs` sẵn có) và 40 lần huỷ B cách 10 ms ở test hàng đợi vì không có hook "request đã đăng ký".
## Tiến độ
- Unit `foreign_key.rs` (12 test): xong, `cargo test --lib foreign_key` PASS.
- Unit `drivers/mod.rs`, `actor.rs` + RG-N21-01 ma trận: xong, `cargo test --lib drivers` PASS (1005 test lib).
- Tích hợp `create_foreign_key.rs` (15 test, DB thật, `S3B_REQUIRE_DB=1`): xong, chạy 3 lần ổn định.
- `s3b-check verify --only rust --require-db`: lần 1 fail test cũ flaky (mariadb cancel_while_peeking), lần 2 ĐẠT.
<!-- end -->
