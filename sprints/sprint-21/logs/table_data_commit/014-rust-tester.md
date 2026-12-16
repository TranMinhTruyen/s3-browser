# rust-tester — SP-21/table_data_commit — N7 — vòng 1 — 2026-12-10
- Trạng thái: XONG (PASS, không có lỗi cho rust-native)
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/013-rust-native.md
## Cần xử lý
- Lỗi cho rust-native: không có.
- Cần hỏi người dùng: không có. Nhánh transaction (replica set/mongos) không chạy được vì test-env chỉ có standalone: kiểm tay VF-TDC-M1.
- Ghi chú: `commit` rỗng (0 lệnh) trả `transaction: true` (`CommitResult::committed(0)`) kể cả standalone; test chỉ assert applied/total/failure, không assert `transaction`. Nếu plan muốn `false` thì báo rust-native.
- Ghi chú flaky: lần `verify` đầu có 1 lần `examples/db_bench` `bench_db_sqlite_measures_every_row_count` fail (assert file tạm đã dọn, main.rs:1131); chạy riêng + 3 lần cả example đều PASS, verify lần sau PASS. File không đổi trong branch này.
## Kết quả
- Unit `rust/tests/unit/drivers/mongodb/commit.rs` (+3 dòng `#[cfg(test)]/#[path]/mod tests;` cuối `src/drivers/mongodb/commit.rs`), 10 test PASS: round-trip 7 giá trị canonical (Int32 5/-7, Int64 9007199254740993/-7, Double "2.0", $date, $oid) ra đúng chuỗi cũ; kiểu BSON giữ Int32/Int64/Double/DateTime; `plan` thứ tự delete->update->insert, `_id` lấy từ original (không từ doc mới), thiếu `_id`, JSON sai, thiếu document mới, ô insert None/"" thành `{}` key `{}`, key cắt 200 ký tự, change set rỗng.
- Docker `rust/tests/mongo_commit.rs` (standalone, `S3B_REQUIRE_DB=1`), 10 test PASS: sửa/xoá/thêm; giữ kiểu Int32/Int64/Double/Date sau replace; insert không `_id` (null, "", doc không `_id`) có ObjectId; trùng unique ở lệnh 2 -> failure insert, applied 1, total 3, transaction false, lệnh 1 đã ghi, lệnh 3 không chạy; n=0 (delete, update) -> "expected 1 document, matched 0"; thiếu `_id`/JSON sai -> failure, không ghi; columns khác ["document"] hoặc độ dài dòng sai -> invalidRequest; rỗng; huỷ giữa 20.000 lệnh -> cancelled, đã ghi một phần, connection dùng lại được (chạy 5 lần ổn định).
- RG-N7-01 (`execute_and_table_rows_keep_canonical_output`): PASS (find canonical, tableRows, method lạ invalidRequest).
- Lệnh: `s3b-check verify --only rust --require-db` ĐẠT (cargo test 137 s, skip 0); `cargo clippy --tests -- -D warnings` sạch; `cargo fmt --check` sạch.
- Không test được: nhánh transaction (replica set, mongos, abort khi lỗi/huỷ, commit_transaction): VF-TDC-M1 manual.
## Tiến độ
- Unit commit.rs xong (10 pass); mongo_commit.rs xong (10 pass); fmt/clippy/verify đạt.
<!-- end -->
