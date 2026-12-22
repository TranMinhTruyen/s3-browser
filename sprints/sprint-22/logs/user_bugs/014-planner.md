# 014 planner: vướng mắc review 013 (C1, C2)

## Nguyên nhân
- C1: plan thiếu và tự mâu thuẫn. N1 bước 3 ghi `track` bật `unsure`, nhưng lần gửi lại trong `ensure_idle` cũng đi qua `send` → `track`. Nếu `track` bật cờ thì sau mỗi lần phục hồi, lệnh kế phải gửi thêm một câu rỗng. Điều này trái với câu "Hiệu năng" của N1. Đã kiểm code: `postgres/mod.rs:444-447` (`interrupt` gọi `mark_unsure` rồi `send`), `:471-498` (`send`/`track` không bật cờ). Các đường còn lại vẫn bật cờ đủ: `interrupt`, `ensure_idle` khi lệnh bị huỷ, `abandon` quá `CANCEL_DRAIN`, và quá `RECOVER_TIMEOUT`.
- C2: plan thiếu. Bước 3 yêu cầu output mang cờ mới, bước 5 yêu cầu ghi "bằng context của app", nhưng chữ ký ở bước 2 không đáp ứng gọn được cả hai. Code ở `submodule_conn_mng.go:269-290` trả row và dùng `m.app.Context()`. Bất biến "ctx huỷ thì không đổi dữ liệu" vẫn giữ, vì nơi gọi đã kiểm `isCallCanceled`/`ctx.Err()` trước khi ghi.

## Hướng đã chọn (tự quyết, phương án 1 của reviewer cho cả hai)
- Sửa plan theo code, không giao lại agent code. Hành vi người dùng thấy, phạm vi, hành vi cũ đều không đổi, không thêm phụ thuộc. Hướng này còn tốt hơn chữ plan cũ về hiệu năng (C1) và gọn hơn (C2).
- Không giao Q1, Q2 (low, tuỳ chọn): orchestrator quyết theo quy trình review.

## Mã đã cập nhật (`plan/user_bugs.md`)
- N1 bước 3: thêm `take_unsure()`. `PgInterrupt::interrupt` bật cờ trước `send`; `track` không bật cờ, kèm lý do.
- B1 bước 2: chữ ký mới là `setNoPassword(stored sqlc.DbProfile, value bool) (sqlc.DbProfile, error)`, ghi bằng `m.app.Context()` và trả row vừa ghi. Nơi gọi kiểm ctx huỷ trước khi gọi.
- B1 bước 3: output dựng từ row mà `setNoPassword` trả.
- Không đổi RG (RG-N1-01..03, RG-B1-01..03), case Test, Checklist hay VF.

## Test
- Rust: các case (a)–(h) của `rust/tests/postgres_cancel_lost.rs` và test `unit/drivers/*` vẫn đúng. Chúng kiểm hành vi (lệnh kế đúng, không huỷ nhầm, lỗi đúng message), không kiểm hàm nào bật cờ.
- Go: không test nào dùng chữ ký cũ. Theo log 002, các test chỉ đi qua `connectInput`, `connect`, `update`, `TestDbConnection`, `validateConfig`, không gọi trực tiếp `setNoPassword`. Log 009 ghi `go test -tags portable ./internal/modules/db/...` PASS trên code có chữ ký mới; nếu test gọi chữ ký cũ thì package đã không biên dịch được. `TestConnectInputNewProfileNoPasswordFlag`, `TestConnectInputStoredProfileNoPasswordFlag`, `TestConnectCanceledKeepsNoPassword` và `TestUpdateNoPasswordFlag` vẫn đúng.

## Agent cần giao lại
- Không có agent code. Orchestrator chạy lại `code-reviewer-recheck` cho C1, C2.

SẴN SÀNG
