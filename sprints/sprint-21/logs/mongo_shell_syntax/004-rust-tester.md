# rust-tester — SP-21/mongo_shell_syntax — N8, N20 — vòng 2 — 2026-12-10
- Trạng thái: XONG (không còn lỗi)
- Phản hồi log: 003-rust-native.md
## Cần xử lý
- Không có.
## Kết quả
- `S3B_REQUIRE_DB=1 cargo test --no-fail-fast` (Docker mongo + mongo-rs): 46 binary ok, 2021 pass, 0 fail, 6 ignored (có sẵn), 0 skip DB. `s3b-check verify --only rust --require-db`: ĐẠT (fmt, clippy, build, test).
- `scalar_wrappers_are_not_accepted_as_object_arguments` PASS; mọi case log 002 PASS.
- Thêm `scalar_object_arguments_report_line_and_column` (tests/unit/drivers/mongodb/command.rs): find(1), find(NumberLong(1)), find(/a/), find().sort(1), updateOne({}, 1) -> "must be an object" kèm "line 2 column". (shell.rs unit đã có test tương đương cho find/findOne/countDocuments/deleteOne/updateMany.)
- Lưu ý: chạy cargo song song với tiến trình khác từng gặp os error 1455 (hết paging file), dùng CARGO_BUILD_JOBS=2.
| Mã | Kết quả |
|---|---|
| RG-N8-01 | PASS |
| RG-N8-02 | PASS (Docker) |
| RG-N20-01 | PASS |
| RG-N20-02 | PASS (Docker) |
## Tiến độ
- Thêm test dòng/cột, chạy toàn bộ + verify: xanh.
<!-- end -->
