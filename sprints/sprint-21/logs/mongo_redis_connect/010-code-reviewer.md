# code-reviewer — SP-21/mongo_redis_connect — N4, N13, B3, F5–F7, P5 — vòng 1 — 2026-12-08
- Trạng thái: XONG (CHƯA ĐẠT: C1, T1)
- Phản hồi log: sprints/sprint-21/logs/mongo_redis_connect/009-verifier.md
## Cần xử lý

### C1 [high] `SqlResultPanel` nhận `provider` là prop tuỳ chọn, plan chốt prop bắt buộc
- Vị trí: [SqlResultPanel.tsx:20](frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx#L20), [SqlResultPanel.tsx:138](frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx#L138)
- Vấn đề: plan F7 bước 3 chốt `provider: Provider | null` (bắt buộc) và đã cho phép sửa test cũ để truyền thêm `provider` ("Test cũ được phép sửa theo plan"). Code khai báo `provider?: Provider | null` ở cả `ResultGridProps` và `SqlResultPanelProps`. Log 007 ghi rõ lý do: "tuỳ chọn để test cũ không đổi". Đây là lệch chữ ký so với plan. Hiện hành vi chưa sai, vì nơi gọi duy nhất (`SqlTabDetail.tsx:293`) đã truyền prop. Nhưng prop tuỳ chọn khiến nơi gọi sau này quên `provider` mà tsc không báo, và kết quả MongoDB sẽ lặng lẽ rơi về `DataGrid`.
- Kịch bản: thêm một chỗ render `SqlResultPanel` mới (ví dụ panel kết quả ở branch `table_data_commit`) mà không truyền `provider` → kết quả `{"find": ...}` của MongoDB hiện thành grid một cột `document`, type-check vẫn PASS.
- Phương án sửa:
  1. `SqlResultPanel.tsx`: đổi `provider?: Provider | null;` thành `provider: Provider | null;` ở `SqlResultPanelProps` (dòng 138) và ở `ResultGridProps` (dòng 20). Thân hàm giữ nguyên.
  2. `SqlTabDetail.tsx` đã truyền `provider={provider}` nên không phải đổi.
- Phương án khác: giữ prop tuỳ chọn và cập nhật plan. Không chọn vì plan đã tính sẵn việc sửa test, và prop bắt buộc an toàn hơn.
- Test cần thêm/sửa: `frontend/src/test/pages/sql/components/sqlResult/SqlResultPanel.test.tsx` có khoảng 25 chỗ render. Những chỗ chưa truyền `provider` thì thêm `provider={null}` (hoặc `'postgres'`, tốt nhất qua helper render chung), không đổi assert nào.
- Tiêu chí xong: `tsc` PASS; `grep -n "provider?" SqlResultPanel.tsx` không còn kết quả; test cũ của `SqlResultPanel` pass mà không đổi assert.
- Agent sửa: `react-frontend` (+ `react-tester`)

### T1 [medium] Không test nào chạy tới nhánh huỷ giữa chừng của Redis `databases`, tên test nói ngược lại
- Vị trí: [redis/actor.rs (unit):1025](rust/tests/unit/drivers/redis/actor.rs#L1025), code ở [redis/actor.rs:213-219](rust/src/drivers/redis/actor.rs#L213)
- Vấn đề: test `list_databases_when_cancelled_is_an_error_not_the_fallback` gửi `Cmd::ListDatabases` với `cancelled_signal()`, tức tín hiệu đã huỷ từ trước khi gửi. `actor::run` thấy cờ huỷ ở bước kiểm trước khi chạy (`reject_cancelled`) nên không bao giờ gọi `Session::list_databases`. `Answer::Hang` của server giả không được dùng tới. Vì vậy nhánh `Err(e) if e.code == CANCELLED => return Err(e)` trong `databases` (huỷ trong lúc chờ `CONFIG GET`) không có test nào chạy qua. Nếu ai đó bỏ nhánh này, huỷ sẽ bị nuốt thành 16 db giả mà test vẫn xanh. Bất biến "Redis `CONFIG GET` lỗi → 16 db" có test; còn ranh giới "huỷ thì không phải fallback" thì chưa có.
- Kịch bản: xoá dòng `Err(e) if e.code == CANCELLED => return Err(e),` → `cargo test` vẫn PASS.
- Phương án sửa (chỉ test):
  1. Trong `rust/tests/unit/drivers/redis/actor.rs`, sửa test trên (hoặc thêm một test) để huỷ khi lệnh đã tới server: gửi `ListDatabases` với `live_cancel()` (lấy `Arc` giữ lại), chờ server giả nhận `CONFIG` (`Answer::Hang`; dùng cơ chế chờ "đã nhận lệnh" sẵn có của `Fake`, không dùng `sleep`), rồi gọi `cancel.cancel()`. Assert `e.code == CANCELLED`, không phải `Ok(0..16)`.
  2. Cách khác gọn hơn: gọi thẳng `databases(&mut session, &cancelled)` (plan cho phép test gọi thẳng `databases`) với session nối tới `Fake` và tín hiệu đã huỷ; `send` có `biased` kiểm huỷ trước nên trả `cancelled`. Assert `Err` có `code == CANCELLED`.
  3. Đổi tên test hiện tại thành `list_databases_cancelled_before_running_is_rejected` nếu giữ nó.
- Test cần thêm/sửa: như trên, một case chạy tới `databases` với tín hiệu đã huỷ, assert mã `cancelled`.
- Tiêu chí xong: tạm xoá nhánh `CANCELLED` trong `databases` thì test mới FAIL; khôi phục thì PASS.
- Agent sửa: `rust-tester`

### Low (không chặn)
- Q1 [low] [mongodb/mod.rs:39](rust/src/drivers/mongodb/mod.rs#L39) (và `mysql/mod.rs:25`, `postgres/mod.rs:34`, `redis/mod.rs:36`, `sqlite/mod.rs:11`, `sqlserver/mod.rs:24`): doc `/// Vòng lặp actor, ...` trên `mod actor` đã lỗi thời (vòng lặp nay ở `drivers::actor::run`) → đổi thành `/// impl Driver (chạy lệnh, cursor) của <DB>.`. Tương tự [drivers/mod.rs:67](rust/src/drivers/mod.rs#L67) `Cmd::ListDatabases` "(PostgreSQL, MySQL/MariaDB, SQL Server)" → thêm MongoDB, Redis. Agent: `rust-native`
- Q2 [low] [drivers/actor.rs:115-118](rust/src/drivers/actor.rs#L115): doc `finish_execute` "Gọi khi `running` còn bật" chỉ đúng khi `execute` của driver chưa gọi `running.done()` (hiện chỉ SQL Server nhánh `count`) → sửa thành "`run` gọi trước khi gỡ `running`; `running` chỉ còn bật nếu `execute` chưa gọi `running.done()` (SQL Server nhánh count)". Agent: `rust-native`
- Q3 [low] [rust/README.md:19](rust/README.md#L19): sơ đồ ghi `impl Driver for <db>::actor::Session`, nhưng PostgreSQL là `PgActor` → ghi `impl Driver` của `<db>::actor` (`Session`, PostgreSQL `PgActor`). Agent: `rust-native`
- Q4 [low] [mongodb/schema.rs:28](rust/src/drivers/mongodb/schema.rs#L28): hard-code `"admin"` → dùng `super::ADMIN_DB` (hằng private của module cha, module con vẫn truy cập được). Agent: `rust-native`
- Q5 [low] [dbProfileSchema.ts:86](frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts#L86): cận trên số db Redis dùng lại `MAX_PORT` (trùng giá trị 65535 nhưng khác nghĩa) → thêm `const MAX_REDIS_DATABASE = 65535;` (khớp Go `maxRedisDatabase`). Agent: `react-frontend`
- Q6 [low] [submodule_profile_mng.go:115](internal/modules/db/submodule_profile_mng.go#L115): MongoDB/Redis thiếu host vẫn báo "host and username are required" (username không bắt buộc với hai provider này) → tách hai thông báo, hoặc báo "host is required" khi `optionalUser`. Agent: `go-backend`
- Q7 [low] [tools/s3b-check/src/checks.rs:78](tools/s3b-check/src/checks.rs#L78): `body.contains("s3b_ffi::")` cho qua cả hàm `extern "C"` chỉ nhắc tới `s3b_ffi::OK`/`ERR_PANIC` mà không bọc `catch_unwind` → siết lại thành `body.contains("s3b_ffi::call(") || body.contains("s3b_ffi::free(")`. Agent: (tool, người dùng quyết; không thuộc agent code)
- T2 [low] [JsonDocumentList.test.tsx:73-99](frontend/src/test/components/display/jsonList/JsonDocumentList.test.tsx#L73): `mocks.scale`/`mocks.visible` được trả lại giá trị cũ ở cuối thân test, nên test nào FAIL giữa chừng sẽ làm hỏng các test sau → chuyển phần reset vào `afterEach`. Agent: `react-tester`

### Kế hoạch sửa
1. rust-native: (low, tuỳ chọn) Q1, Q2, Q3, Q4
2. go-backend: (low, tuỳ chọn) Q6
3. react-frontend: C1 (+ Q5 nếu làm)
4. rust-tester: T1
5. react-tester: test cho C1 (thêm `provider` vào các chỗ render cũ của `SqlResultPanel.test.tsx`, không đổi assert); T2 nếu làm
Cần người dùng quyết trước: không có (Q7 là tool, người dùng chọn có sửa hay không)
Bỏ qua được (low, không chặn): Q1–Q7, T2

## Kết quả
- Đã đối chiếu checklist review của branch:
  - Bất biến của `run` (N13 bước 5) đúng cả: `RegistryGuard` ở đầu hàm; `remove_conn(id,false)` trước `close()`; `set_running(rid)` rồi mới kiểm cờ huỷ; `ready` chạy sau bước kiểm huỷ; Execute không có cursor đi `execute` → `finish_execute` → `running.done()` → reply; có cursor thì không gọi `finish_execute`; `refuse_execute` không tăng `next_cursor` và không gọi `after_command`; metadata đi `done` → `after_command` → reply; mọi nhánh, kể cả Fetch không cursor và lệnh đã huỷ trước khi chạy, đều gỡ `running` trước khi reply (P3); kênh đóng thì gọi `driver.close()` (P2).
  - Điểm riêng của từng driver giữ đúng: D3 PG `ready` = `select!{biased; cancelled; gate.settle}`. D4 MySQL `refuse_execute` = `is_broken().then(broken)`. D5 `running.done()` rồi tới helper huỷ cũ của từng driver. D6 SQLite `PagedTable`, bỏ `Held` trước khi trả. D8 SQL Server gọi `ready(self, ..)` trước `schema::*`, nhánh `count` trả `(res, None)` mà không gọi `running.done()`. `finish_execute` chỉ `patch_count` khi kết quả cuối có `kind == "affected"` và `rows_affected == None`; đã đọc `execute` và `statement` (`sqlserver/actor.rs:530-594, 704-716`), điều kiện này tương đương cờ `count` cũ. D12 `after_command` = `release_if_stale`. Trait chỉ thêm `finish_execute` ngoài chữ ký đã chốt; `METHODS` khớp §4.1.1.
  - `ffi::call` có hai tầng `catch_unwind`, có comment giải thích `AssertUnwindSafe`, không có `unwrap`/`expect`. `dispatch::ask` giữ thứ tự `conn_tx` → `begin_request` → `conn_tx` lần 2 → `supported_by` → `send`, chuỗi lỗi như cũ. Không thêm `dyn`/`Box<dyn>`/`HashMap` driver mới.
  - Đã kiểm `block_on` chạy thẳng trên thread của Go: `Handle::current()`/`tokio::spawn` trong `open` vẫn có runtime context; `block_in_place` chỉ chạy trong task actor.
- Các file không được đổi (`command.rs`, `ejson.rs`, `redis/value.rs`, `DataGrid.tsx`, `FieldInput.tsx`, `DbProfiles.tsx`, `protocol/**`, `crates/**`, `hold`, `Cursor`) đều không có trong diff.
- N4: MongoDB `$db` trong lệnh `find` của `table_rows` được `command.rs` gỡ ra và dùng làm database (đã kiểm `command.rs:117-122`). `schema_tree` bỏ `system.*`, xếp view vào `views`. Redis lỗi `CONFIG` → 16 db, huỷ → lỗi (thiếu test, xem T1).
- B3 khớp plan (hằng, `defaultDatabases`, username tuỳ chọn, kiểm số db Redis 0..65535, `profileParams`).
- F5–F7 khớp plan, trừ C1. RG-F5-01, RG-F6-01..03, RG-F7-01..02: đã đọc code và test, hành vi cũ còn nguyên, test assert đủ nút và DataGrid. `JsonDocumentList` chỉ format hàng đang mount (`useMemo` trong `JsonRow`), dùng `estimateSize` làm tròn × scale và `useRemeasureOnScale`, cùng mẫu với `SqlMessageList`.
- 3 cỡ UI: log 007 ghi "chưa xem tay", đúng cách ghi mà `frontend.md` cho phép; kiểm thật do VF-MRC-M* đảm nhận.
- Không lặp lại các mục verifier đã báo: V-03 (đổi assert ở `tests/mongo.rs`, `tests/dispatch_open.rs` ngoài danh sách được phép, cần planner cập nhật), V-01/V-02 (spec Playwright).
- Vấn đề có sẵn: không có.
- Cần cập nhật CLAUDE.md: không (lệch docs P4 đã báo người dùng).
- Kết luận: CHƯA ĐẠT, chặn bởi C1 (high) và T1 (medium).
<!-- end -->
