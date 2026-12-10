# rust-native — SP-21/table_data_commit — N7 — vòng 1 — 2026-12-10
- Trạng thái: XONG (chưa chạy với Docker Mongo)
- Phản hồi log: không có
## Cần xử lý
- Cho rust-tester: `rust/tests/mongo_commit.rs` (standalone `s3b-test-mongo` cổng 10034; replica set 1 node cần container riêng hoặc `rs.initiate`; phần transaction chưa được chạy thử) và unit cho `commit.rs`.
## Kết quả
- Round-trip (probe tạm, đã xoá): 6 giá trị N7 bước 2 cộng `$oid` ra đúng chuỗi ban đầu; đường đọc giữ kiểu, không dừng.
- File: `rust/src/drivers/mongodb/commit.rs` (mới), `mongodb/mod.rs` (`mod commit`), `mongodb/actor.rs` (`commit: true`, `Driver::commit`). Không đụng `command.rs`, `ejson.rs`. Không thêm crate.
- Hợp đồng Go: không đổi (CommitResult giữ nguyên; standalone `transaction=false`).
- `verify --only rust --skip-tests`: ĐẠT (cảnh báo "file đổi có test" vì chưa có test).
## Tiến độ
- Probe round-trip đạt; viết commit.rs; verify đạt; graphify update.
<!-- end -->
