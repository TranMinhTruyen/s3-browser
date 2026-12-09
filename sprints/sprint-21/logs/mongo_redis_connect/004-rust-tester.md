# rust-tester — SP-21/mongo_redis_connect — N4 + N13 — vòng 2 — 2026-12-08
- Trạng thái: XONG (không có lỗi cho rust-native; 1 cảnh báo công cụ P5 đã biết)
- Phản hồi log: 002-rust-tester.md (Redis BLOCKED nay đã chạy thật), 003-rust-native.md
## Cần xử lý
- Lỗi cho rust-native: không có.
- Mục `s3b-check` "FFI an toàn" FAIL ở `ffi.rs:43,87` là P5 đã biết, không tính.
- Cần hỏi người dùng: không có.
## Kết quả
- `S3B_REQUIRE_DB=1 cargo test` (Docker postgres/mysql/mariadb/mssql/mongo/redis chạy): 1779 passed, 0 failed, 6 ignored, 0 SKIP. clippy `--all-targets -D warnings` PASS, fmt PASS (sau khi sửa 4 lỗi clippy ở test mới của mình).
- N4 (Redis thật, hết BLOCKED): `redis_databases` 5, `redis` 59, `mongo_schema` 13, `mongo` 49, `dispatch_open` 36: tất cả PASS.
- N13 mới: `tests/unit/drivers/actor.rs` (24 test, `Driver` + `Cursor` giả ghi log) và `tests/request_path.rs` (5 test qua `s3b_*`, SQLite).
- Test cũ: mọi file `rust/tests/**` pass. `git diff -- rust/tests` so với HEAD gồm cả thay đổi N4 đã duyệt (assert `dispatch_open.rs`, `unit/drivers/redis/actor.rs`); phần N13 chỉ `use`/đường dẫn và đổi tên `unit/registry.rs` -> `unit/context.rs`. `mongo.rs::table_info_is_invalid_request_for_mongodb` giữ theo Q21=1.
### Bảng RG
| Mã | Test | Kết quả |
|---|---|---|
| RG-N4-01 | `mongo*.rs` (execute find/insert/ping) | PASS |
| RG-N4-02 | `redis*.rs` (SET/GET/HGETALL) | PASS (Redis thật) |
| RG-N13-01 | `ffi_protocol, ffi_uninit, dispatch_open, sqlite_*, unit/dispatch.rs` | PASS |
| RG-N13-02 | `postgres*, mysql*, mssql*, mongo*, redis*` với `S3B_REQUIRE_DB=1` | PASS, 0 skip |
| RG-N13-03 | `ffi_protocol.rs` `__panic`, `__panic_outer`; `ffi_uninit.rs` | PASS |
| RG-N13-04 | `dispatch_open.rs`, `unit/drivers/mod.rs`, `request_path.rs::unsupported_command_while_holding_cursor_does_not_reach_the_actor` | PASS |
| RG-N13-05 | `postgres_cancel_race.rs`, `unit/context.rs`, `unit/drivers/common.rs`, `dispatch_open.rs` | PASS |
| RG-N13-06 | `sqlite_cursor.rs`, `unit/drivers/sqlite/actor.rs` | PASS |
| RG-N13-07 | `mysql*.rs`, `mssql*.rs` (gồm `rows_affected_of_a_batch_is_that_of_its_last_statement`, `dml_and_ddl_report_rows_affected`), unit mysql/sqlserver; thêm unit `finish_execute_*` | PASS |
| RG-N13-08 | `unit/drivers/redis/{actor,mod}.rs` (`Rig`/`Fake`) | PASS |
| RG-N13-09 | xem số đo dưới | PASS |
### RG-N13-09 (release, máy không tải, trung vị)
- `sqlite_perf` 10.000 dòng, xen kẽ 8 lần mỗi bên (mốc = HEAD pre-N13 build ở thư mục tạm bằng `git archive`, không đụng working tree): elapsedMs BASE 9,5 / NEW 8,0; s3b_call wall BASE 13,56 / NEW 11,85 ms. NEW không chậm hơn (-12%).
- Chạy riêng 7 lần NEW (trước khi có mốc xen kẽ): wall trung vị của trung vị 13,02, elapsedMs 9. So với mốc log 003 (12,03 / 8) là +8%/+1ms nhưng nhiễu máy lớn (cùng máy mốc HEAD đo lúc đó 13,56); so xen kẽ cùng thời điểm thì không chậm. Kết luận PASS; cảnh báo: mốc đơn trong log 003 chỉ 2 mẫu nên nhiễu.
- `db-bench.ps1 -Dbs postgres -Rows 10000 -NoDocker` 5 lần: call 49,7 / 51,3 / 52,3 / 54,7 / 55,6 ms (trung vị 52,3) vs mốc 56,7 (-8%); elapsed trung vị 48,0 vs 53,0. PASS.
## Tiến độ
- actor.rs unit (24 test) xong, PASS; sửa 2 giả định sai của chính test (hold trả cursorNotFound tại chỗ khi sai id, Close thả cursor không abandon: đúng theo `hold`).
- request_path.rs (5 test) xong, PASS.
- verify --only rust --require-db: cargo test PASS; clippy 4 lỗi ở actor.rs của tôi -> sửa, PASS.
- RG-N13-09 đo xong, PASS.
- Không đo coverage (`cargo llvm-cov` chưa chạy).
<!-- end -->
