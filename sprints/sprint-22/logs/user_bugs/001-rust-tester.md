# rust-tester — SP-22/user_bugs — N1 — đỏ — 2026-12-21
- Trạng thái: XONG (đỏ đạt, bước RT)
- Phản hồi log: không có
- Tiếp tục từ: không có

## Đã làm
- Tạo `rust/tests/postgres_cancel_lost.rs` (7 test, proxy TCP trong test: connection `open` luôn chuyển tiếp, các connection sau theo kịch bản Close/Hold/Forward): (a) huỷ đầu bị đóng ngay, (b) huỷ đầu bị giữ im, (c) mọi huỷ bị mất → `sqlError` đúng message trước khi câu cũ xong, rồi phiên còn temp table và SET, (d) huỷ lệnh đang chờ → `cancelled` ngay, (e) bỏ cursor chậm, (f) script có câu chậm bị cắt trang rồi `select 3`, (g) commit bị khoá dòng chặn, huỷ khi huỷ bị mất → `cancelled`, dữ liệu không đổi; (h) 20 câu `pg_sleep(0.05)` sau mỗi lần phục hồi.
- `rust/tests/unit/drivers/actor.rs`: driver giả `Fake::ready` đổi kiểu trả về `DbResult<()>` (cho phép theo plan), thêm cờ `ready_fail_once`, 2 test mới (lệnh nhận đúng lỗi, `running` gỡ, lệnh sau vẫn chạy; execute bị từ chối trước `refuse_execute`).
- `rust/tests/unit/drivers/mod.rs`: 3 test `Cmd::reject` (đúng lỗi cho cả 9 loại lệnh, `reject_cancelled` vẫn trả `cancelled`, `Close`).

## Kết quả lệnh (hẹp, không chạy `verify`)
- RG-N1-01: `postgres`, `postgres_cancel_race`: 63 + 11 pass. RG-N1-03: `postgres_commit`: 18 pass. RG-N1-02: sqlite_exec/cursor/commit, mysql, mssql, mongo, redis: pass (60, 75, 146, 49, 27, 46, 39). Docker chạy, `S3B_REQUIRE_DB=1`, không skip.
- `postgres_cancel_lost`: 0 pass, 7 fail, đúng lý do (cancelled trả quá 10 giây vì `abandon` chờ `DRAIN_TIMEOUT`; lệnh kế treo quá 30 giây; lệnh kế trả ok thay vì `sqlError`; commit không trả `cancelled` trong 10 giây).
- Unit lib test: không biên dịch (E0271 `ready` trả `()`, E0599 `Cmd::reject` chưa có) — đỏ chủ ý.
- fmt sạch; clippy `--test postgres_cancel_lost` sạch.

## Lưu ý cho rust-native
- Hiện trạng quan sát được: một lần huỷ khi proxy đóng ngay sinh 2 connection (khi chuyển tiếp chỉ 1). Vì vậy kịch bản (a), (b), (e), (f) đặt 2 connection huỷ đầu bị mất, rồi mới chuyển tiếp; (c), (d), (g) mất mọi yêu cầu huỷ.
- Trong hiện trạng, `cancelled` của lệnh bị huỷ về chậm (tới 30 giây) khi huỷ mất; test (a)-(d) đòi `cancelled` trong 10 giây (khớp "cancelled trả ngay" và `CANCEL_DRAIN` 2 giây).
- Test dùng `pg_sleep` thật và chờ theo điều kiện (`pg_stat_activity`, số connection của proxy); lệnh có thể treo chạy qua `within` (giới hạn thời gian).
- Chạy `postgres_cancel_lost` mất khoảng 1-2 phút (lệnh `pg_sleep(25/60)` bị huỷ); (c) cần > 10 giây (`RECOVER_TIMEOUT`).

## Lỗi cho rust-native
- Toàn bộ 7 test đỏ + 5 test unit đỏ là chủ ý; không phải lỗi code ngoài N1.
