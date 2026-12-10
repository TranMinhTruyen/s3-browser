# code-reviewer — SP-21/table_data_commit — N16, N17, N18, N19, B8, E1, T1 — vòng 2 — 2026-12-10
- Trạng thái: XONG (ĐẠT; chỉ còn phát hiện low không chặn)
- Phản hồi log: `018-code-reviewer.md` (vòng 1), `019`–`023`; phạm vi theo `git diff --no-index review-1.diff review-2.diff`

## Cần xử lý

### 0. Kết quả review lại
- B1: đã sửa đúng theo Q53=B (`pg_cast_type` ở [commit.rs:~455](rust/src/drivers/commit.rs), `bind` nhánh Postgres :268; doc `commit_planned` postgres). Đã thử trên postgres:16: `CAST('101' AS bit varying) = '101'::bit(3)` và `CAST('xy ' AS bpchar) = 'xy'::char(3)` đều `t`, nên WHERE bảng không PK vẫn khớp; test Docker N16 phủ varchar/char/bit/mảng/numeric làm tròn. Phần domain xem B3.
- B2: đã sửa đúng theo Q54=A (`is_canonical_number`, nhánh Sqlite + `ty` rỗng ở [commit.rs:249-258](rust/src/drivers/commit.rs#L249), đặt sau nhánh nhị phân, trước `is_integer`; `007`/`-0`/`+5`/`1e3` giữ `?`).
- P1: đã sửa đúng (`ensure_wal` → `set_busy(0)` → `switch_to_wal` → luôn khôi phục `busy_timeout_ms()`, [sqlite/mod.rs](rust/src/drivers/sqlite/mod.rs); `set_busy` chỉ còn một bản, `begin_immediate` gọi `super::`). Đo: `open` khi file bị giữ đọc 4,5 ms / 1,43 ms (trước ~5 500 ms), busy_timeout sau `open` = 5000.
- T1: đã sửa đúng theo Q55=A (service `mongo-rs` trong `test-env/`, `rs_server`, 4 test `replica_*` chạy thật, 0 skip). Điểm yếu nhỏ của case huỷ ở T2.
- Q1: đã sửa đúng (B8, [submodule_query_mng.go:314-322](internal/modules/db/submodule_query_mng.go#L314): DBE024–026 `errorDetail` rỗng, fallback DBE008 giữ thông báo DB, params giữ nguyên).
- Q2: đã sửa đúng (N19, [sqlserver/actor.rs:470-475](rust/src/drivers/sqlserver/actor.rs#L470): ROLLBACK khi COMMIT lỗi trừ `CANCELLED`); nhánh này không dựng được trên server thật, đọc code đúng như MySQL.
- Q3: đã xử lý theo Q56 (rủi ro `plan.md` §7 #30).

### 1. Phát hiện mới (đều low, không chặn)
- B3 [low] [commit.rs:~460](rust/src/drivers/commit.rs) `pg_cast_type`: rủi ro §7 #31 ghi "chưa xác minh" nay **đã xác minh** trên postgres:16: `CREATE DOMAIN d5 AS varchar(5)`, `format_type` trả `d5`, `INSERT ... CAST('abcdefgh' AS d5)` → lưu `abcde` không báo lỗi; Commit vào cột kiểu domain-có-độ-dài vẫn cắt im lặng. Người dùng đã chấp nhận rủi ro này khi chọn Q53=B nên không chặn → orchestrator sửa §7 #31 thành "đã xác minh: domain trên nền varchar(n)/char(n)/bit(n) cắt im lặng" và nêu trong `report.md`; nếu sau này muốn sửa thì hướng gọn nhất là quay lại phương án A của 018 (bỏ CAST, tham số text format). Agent: orchestrator (planner ghi rủi ro).
- T2 [low] [mongo_commit.rs](rust/tests/mongo_commit.rs) `replica_cancel_aborts_the_transaction_and_writes_nothing`: chờ cố định `thread::sleep(300ms)` và assert `count == 0` vẫn đúng cả khi `abort_transaction` không chạy (ghi chưa commit vốn không thấy), nên test không chứng minh nhánh abort. Thay sleep bằng `wait_for` trên connection monitor tới khi `{"serverStatus":1}` có `transactions.currentActive >= 1`, đọc `transactions.totalAborted` trước/sau và assert tăng đúng 1. Agent: `rust-tester`.
- Q4 [low] `sprints/sprint-21/verify/mongo_redis_connect/out/VF-MRC-11*.png`: log 023 ghi "ghi ra scratchpad, không đổi `out/` của branch kia" nhưng 3 ảnh có mtime 10:50:08–10:50:10 (trong lúc verifier 023 chạy) và đang `M` trong working tree. Bằng chứng của branch #3 bị ghi đè → git-flow không đưa 3 file này vào commit branch này (hoặc người dùng quyết giữ); verifier lần sau truyền thư mục output riêng khi chạy lại spec branch khác. Agent: orchestrator/git-flow.
- C1 [low] [docker-compose.yml:9](test-env/docker-compose.yml#L9), [README.txt:66](test-env/README.txt#L66), [test-env.sh:7](test-env/scripts/test-env.sh#L7): `up db` nay chạy thêm `mongo-rs` (chờ healthcheck tới ~170 s lần đầu, thêm RAM; README:235 "khoảng 1,4 GB" chưa tính) nhưng ghi chú vẫn "5 DB". Thêm "(+ mongo-rs cho test transaction)" vào các dòng đó. Agent: session chính.

### 2. Kế hoạch sửa
1. orchestrator: B3 (sửa §7 #31, report), Q4 (git-flow bỏ 3 ảnh VF-MRC-11 khỏi commit hoặc hỏi người dùng).
2. rust-tester (tuỳ chọn): T2.
3. session chính (tuỳ chọn): C1.
Bỏ qua được (low, không chặn): B3, T2, Q4, C1.

## Kết quả

### Phần đã review (chỉ hunk mới)
- `commit.rs`: `pg_cast_type` (tách `[]`, so ASCII không phân biệt hoa thường, chỉ khi `base` kết thúc `)`; `timestamp(3) without time zone`, `interval day to second(3)` không khớp tiền tố nên giữ nguyên), `is_canonical_number` (khớp đúng regex plan; `99999999999999999999` không có `.` nên `false`), nhánh Sqlite cột không kiểu. `is_integer`/`is_binary` vẫn nhận `col.ty` gốc. Không đổi enum `Param`, MySQL/SQL Server không đổi.
- Kiểm thêm bằng Python sqlite3 3.50.4: `CAST('1.0' AS NUMERIC)` → integer 1 (SET `"1.0"` vào cột không kiểu lưu INTEGER, giống affinity NUMERIC; giá trị bằng nhau, khớp WHERE với REAL 1.0) — nằm trong ngữ nghĩa Q54, không ghi phát hiện.
- `sqlite/mod.rs`, `sqlite/actor.rs`: không còn `return` giữa hai `set_busy`; import `c_int` chuyển đúng chỗ; `ensure_wal` chỉ gọi khi ghi và không UNC (không đổi điều kiện).
- `sqlserver/actor.rs`: N19 như plan; `rollback` nuốt lỗi, `stale` xử lý mạng.
- Go B8: chỉ đổi tham số `errorDetail` + comment; chữ ký không đổi; go-tester xoá file tạm.
- `test-env/`: service `mongo-rs` đúng E1 (image cùng tag `mongo`, không auth/TLS/volume, healthcheck tự `rs.initiate`, cổng 10037 khớp `db.env`, `rs_server` mặc định 10037, driver `direct_connection(true)` ở `mongodb/mod.rs:156` nên member `127.0.0.1:27017` trong container không gây lỗi); service `mongo` không đổi; README/db.env cập nhật đủ 4 chỗ plan yêu cầu.
- Test: case N16/N17/N18/T1 assert đúng mong đợi plan (bảng `postgres_commit.rs` N16, `sqlite_commit.rs` N17 lấy `original` từ `execute`, `sqlite_wal.rs` < 1 000 ms + busy 5000, `replica_*` kiểm `setName == "rs0"` tránh chạy nhầm standalone); không assert cũ nào bị sửa ngoài danh sách cho phép; RG-N19-01 dựa vào `@@trancount = 0` có sẵn.

### Checklist review vòng sửa 1 (plan dòng 363)
- N16 chỉ 4 họ kiểu + `[]`, typmod numeric/time/interval giữ: đạt. N17 chỉ Sqlite + `ty` rỗng + số chuẩn, giá trị vẫn là tham số: đạt. N18 luôn khôi phục, một bản `set_busy`: đạt. N19 không ROLLBACK khi `CANCELLED`: đạt. B8 chỉ đổi `errorDetail`: đạt. E1 không đổi service `mongo`: đạt.

### Vấn đề có sẵn
- không có

### Cần cập nhật CLAUDE.md
- không có

### Cần hỏi người dùng
- không có (B3 nằm trong rủi ro #31 người dùng đã chấp nhận ở Q53=B; chỉ cập nhật mức xác minh)

### Kết luận
ĐẠT — không còn phát hiện từ medium trở lên; B3, T2, Q4, C1 là low, không chặn.
<!-- end -->
