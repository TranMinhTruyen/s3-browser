# rust-tester — SP-21/table_data_commit — N6 — vòng 1 — 2026-12-09
- Trạng thái: CÓ LỖI cho rust-native/planner (điểm kiểm 2 fail); phần còn lại PASS
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/007-rust-native.md
## Cần xử lý
- LỖI cho rust-native (cần planner quyết): SQL Server ghi NULL vào cột `varbinary`, `binary`, `image` bị từ chối vì `Param::Null` gửi `ColumnData::String(None)` (NVARCHAR NULL) tại `rust/src/drivers/sqlserver/actor.rs` `run_planned`. Kịch bản: UPDATE `changes {col: null}` theo PK. Mong đợi `applied 1`; thực tế `applied 0`, `failure.kind update`: `varbinary(max)`/`binary(4)` Msg 257 "Implicit conversion from data type nvarchar to varbinary(max) is not allowed", `image` Msg 206 "Operand type clash: nvarchar is incompatible with image". Cột int, datetime2, decimal, nvarchar, uniqueidentifier, bit ghi NULL được. Test: `writing_null_into_binary_columns` (`#[ignore = "BUG N6..."]` để verify xanh; chạy `cargo test --test mssql_commit -- --ignored` để thấy lỗi). Sửa: bind NULL theo kiểu cột (`ColumnData::Binary(None)` khi cột nhị phân), cần đổi `commit.rs`/`actor.rs`, ngoài phạm vi test. Không sửa code production.
- Hành vi khác MySQL (báo planner, không chặn): SQL Server không ép NVARCHAR `2.0` sang INT (Msg 245 "Conversion failed when converting the nvarchar value '2.0' to data type int"), nên `changes {"qty": "2.0"}` hoặc WHERE `qty = '1.0'` vào cột INT là failure của câu đó (rollback, DB không đổi). Tiêu chí N6 "UPDATE `1.0` vào cột INT đang 1 → applied tính đủ" đạt trên MySQL/MariaDB, không đạt trên SQL Server. Test `decimal_text_into_int_column_is_a_clean_failure` ghi hành vi hiện tại.
## Cần hỏi người dùng
- Hai điểm trên: (1) NULL vào cột nhị phân SQL Server: A. sửa trong N6 (Recommended), B. chuyển sang branch/sprint sau và chấp nhận hiện trạng. (2) `2.0` vào INT trên SQL Server: A. chấp nhận failure sạch như hiện tại (Recommended), B. FE chuẩn hoá số trước khi gửi, C. bind số theo kiểu cột phía Rust.
## Kết quả
- `rust/tests/mysql_commit.rs` (mới): 20 case x 2 server (mysql 8.4, mariadb 11.4) = 40 test, pass với Docker thật `S3B_REQUIRE_DB=1`, 0 skip.
- `rust/tests/mssql_commit.rs` (mới): 20 test, 19 pass, 1 ignore (bug trên).
- Điểm kiểm 1 (MySQL UPDATE giá trị không đổi): PASS trên cả MySQL và MariaDB (`applied` đủ, kể cả `qty` `2.0` vào INT và WHERE `1.0`).
- RG-N6-01: `execute UPDATE t SET v=v` vẫn `rowsAffected 0`, `SET v=v+1` = 2, trước và sau một commit (PASS cả hai server). RG-N6-02: các `mssql*.rs` sẵn có không đổi, nằm trong lần chạy toàn bộ. RG-N5-01 thêm `old_methods_still_route` trên cả 3 DB.
- Mọi case N5 áp dụng: sửa/thêm/xoá + blob/varbinary `0x0aff`; thứ tự xoá/sửa/thêm; UNIQUE -> rollback + failure kind/key + connection dùng lại; không PK trùng dòng -> "expected 1 row, matched 2" (DELETE và UPDATE); IS NULL; matched 0; kiểu số/ngày/decimal/bigint lớn/unicode/bit/uuid; sai kiểu; hex sai; DEFAULT VALUES; invalidRequest; tableNotFound, connNotFound; change set rỗng; quote định danh + bind; huỷ khi chờ khoá dòng (rollback, `@@autocommit` = 1 / `@@trancount` = 0, dùng lại được). readOnly không áp dụng cho DB mạng (Q5=A).
- SQL Server: các test dùng `Mutex` tĩnh quanh DDL trên `master` vì chạy song song gặp deadlock catalog (Msg 1205) một lần.
- Lệnh kiểm: `s3b-check verify --only rust --require-db` ĐẠT (fmt, clippy, build, cargo test 310s, FFI an toàn, file Rust đổi có test); `cargo clippy --tests` sạch; `cargo fmt` đã chạy. Test bị ignore: 1 (bug SQL Server ở trên); skip do thiếu server: 0.
## Tiến độ
- mysql_commit.rs viết xong, 36 pass lần đầu.
- mssql_commit.rs viết xong; sửa lỗi test (khoá catalog, `changes` phải nằm trong `columns`); phát hiện 2 hành vi SQL Server ở trên.
<!-- end -->
