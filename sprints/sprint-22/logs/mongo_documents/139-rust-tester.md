# rust-tester — SP-22/mongo_documents — R16, N6/N7 (bổ sung) — vòng 1 — 2026-12-25
- Trạng thái: XONG (còn 1 test fail do lỗi code, giao `rust-native`)
- Phản hồi log: `138-rust-native.md`
- Tiếp tục từ: không có

## Cần xử lý
### Lỗi cho rust-native
- RT-139-01 `rust/src/drivers/sqlite/split.rs:81`: `cut_statement` dùng `i.min(MAX_ERROR_SQL)` thay vì `max`, nên `next_statement` (doc: "lấy trọn câu") vẫn cắt ở 500 byte khi câu không kết thúc bằng `;`.
  - Kịch bản: huỷ `execute` trước khi prepare, script `<câu dài>; <câu dài>` (mỗi câu hơn 1200 byte, câu cuối không có `;`).
  - Mong đợi: 2 mục (`cancelled`, `notRun`), `sql` trọn câu. Thực tế: 5 mục, câu dài bị chặt thành nhiều mục `notRun` giả.
  - Test: `drivers::sqlite::actor::tests::a_cancelled_script_keeps_long_statements_whole` (đang FAIL, `left: 5`, `right: 2`).
  - Tiêu chí xong: test trên pass, `first_statement` vẫn cắt 500 byte.

### Cần hỏi người dùng
1. SQLite: huỷ `fetch` của cursor `INSERT ... RETURNING` làm mất dữ liệu `execute` đã báo thành công. Đã tái hiện bằng test tạm (đã gỡ): `execute` trả trang đầu, `InterruptHandle::interrupt`, `next_page` với cờ người dùng huỷ trả trang KHÔNG lỗi, bỏ cursor, bảng còn 0 dòng (không interrupt thì đủ dòng: `execute_insert_returning_writes_all_rows`). Test gọi thẳng handle, không qua `s3b_cancel`. `Held::next_page` truyền `write = false` (`sqlite/actor.rs:63`).
   - (Recommended) Giữ dữ liệu: không để interrupt rollback cursor ghi (cần planner chốt cách làm).
   - `fetch` trả `cancelled` và báo rõ thay đổi đã bị rollback.
   - Chấp nhận là giới hạn đã biết.
2. MongoDB: Write có `writeErrors` nhưng đã ghi một phần (insert ordered) đang cho `wrote` = false (theo log 138).
   - (Recommended) `wrote` = true khi `n > 0`.
   - Giữ "Write chạy xong" như plan N7 b7.
3. SQLite: huỷ script có `CREATE TRIGGER ... BEGIN ...; END` sinh thêm mục `notRun` (tách theo `;`, đúng cách plan N7 b1 mô tả).
   - (Recommended) Chấp nhận, chỉ sai phần hiển thị.
   - Tách đúng ranh giới trigger.
4. SQL Server (đọc từ code, chưa test): `UPDATE t SET [First Name] = 'x'` bị coi là đổi trạng thái phiên vì `assigns_column` dừng ở dấu cách, nên huỷ sau đó báo reset thừa. Plan N6 b7 liệt kê ký tự tên cột không có dấu cách.
   - (Recommended) Đọc trọn tên trong `[]` và `"`.
   - Chấp nhận báo thừa.

### Dòng chưa có test
- `finish_execute`/`row_count`: người dùng huỷ đúng lúc đang đọc `SELECT @@ROWCOUNT`. Không test được: cần `tiberius::Client` đứng giữa chừng ở câu này; câu không lấy khoá nên server thật không chặn được, TDS giả quá lớn. Hệ quả sau đó (dấu `lost`, thông báo reset) đã có unit test mô phỏng bằng cờ `stale`.
- SQLite: số mục `notRun` khi script có trigger (chờ câu 3).
- SQLite: huỷ `fetch` cursor `RETURNING` (chờ câu 1).
- MongoDB: `wrote` khi có `writeErrors` (chờ câu 2).

## Kết quả
### Đã làm
- `rust/tests/unit/drivers/sqlite/actor.rs`: sửa 2 lỗi clippy `ok_expect` (assert giữ nguyên); thêm `a_cancelled_script_keeps_long_statements_whole` (FAIL, RT-139-01), `a_cancelled_script_with_a_trigger_runs_nothing` (PASS).
- `rust/tests/unit/drivers/sqlserver/actor.rs`: thêm `assigns_column_accepts_plain_and_compound_assignments_to_a_column`, `a_variable_or_session_option_after_set_is_not_a_column_assignment` (PASS): phép gán gộp, `t.a`, `[a]`, `SET @x`.
- Không sửa code production.

### `s3b-check verify --only rust --require-db --base origin/SP-22/release`
| Kiểm tra | Kết quả |
|---|---|
| FFI an toàn | PASS |
| i18n | PASS |
| cargo fmt | PASS |
| cargo clippy | PASS |
| cargo build (DLL) | PASS |
| cargo test | FAIL (RT-139-01; dừng ở binary lib) |
| File Rust đổi có test | CẢNH BÁO (`bench_alloc.rs`, `lib.rs`) |
| Test cũ không bị sửa | CẢNH BÁO (file từ các vòng trước; vòng này không đổi assert cũ) |

- Chạy bù `S3B_REQUIRE_DB=1 cargo test --target x86_64-pc-windows-msvc --no-fail-fast`: 55 binary, 2348 pass, 1 fail (RT-139-01), 6 ignored. Không có test DB nào bị skip.
- Container: chỉ khởi động `s3b-test-mssql` (`env up --profile mssql`), đã `docker stop`.
- `s3b-check recheck`: đã chạy.
- Coverage: không đo.
