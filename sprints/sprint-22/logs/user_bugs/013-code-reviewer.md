# code-reviewer: SP-22/user_bugs, vòng 1/3
- Phạm vi: `review-1.diff`, không xét `.claude/settings.json` và `.codex/agents/*` vì nằm ngoài sprint. Đã kiểm từng task N1, B1, F1, F2 theo plan `plan/user_bugs.md`, Checklist review, Hợp đồng giữa các lớp, các mã RG và mục Thiết kế trong log 005, 008, 010.
- Lệnh đã chạy: chỉ đọc và grep. Đã đọc nguồn tokio-postgres 0.7.19 để xác nhận `Transaction::rollback` đặt `done=true` trước khi gửi, nên `timeout(ROLLBACK_WAIT, tx.rollback())` bị huỷ giữa chừng cũng không gửi ROLLBACK lần hai. Không chạy build, lint hay test vì verifier đã chạy song song.

## Cần xử lý

### 1. Danh sách phát hiện

### C1 [high] N1 bước 3: `CancelGate::track` không bật `unsure`, lệch plan (Báo cho planner)
- Vị trí: [mod.rs:487](rust/src/drivers/postgres/mod.rs#L487), [mod.rs:445](rust/src/drivers/postgres/mod.rs#L445)
- Vấn đề: plan bước 3 viết "`track` bật cờ này". Code lại bật cờ trong `PgInterrupt::interrupt` (gọi `mark_unsure()` trước `gate.send`), còn `track` chỉ ghi task. Lý do agent nêu trong Thiết kế của log 005: lần gửi lại trong `wait_idle` cũng đi qua `send`→`track`. Nếu `track` bật cờ thì sau mỗi lần phục hồi, lệnh kế sẽ gửi thêm một probe thừa. Điều đó trái câu "Hiệu năng" của chính plan và làm (h) tốn thêm một vòng. Như vậy plan tự mâu thuẫn và agent đã phải tự chọn.
- Kịch bản: nếu làm đúng chữ plan thì mỗi lệnh sau phục hồi trả thêm một round-trip `simple_query("")` mà không cần. Với code hiện tại, mọi đường bật cờ vẫn đủ: `interrupt`, `ensure_idle` bị huỷ, `abandon` quá `CANCEL_DRAIN`, và `wait_idle` quá `RECOVER_TIMEOUT`.
- Phương án sửa (planner chốt):
  1. (Đề xuất) Giữ code. Sửa plan N1 bước 3 thành: "`interrupt` bật cờ trước `send`; `track` không bật cờ (lần gửi lại trong `wait_idle` dùng chung `send`)".
  2. Giữ chữ plan: rust-native chuyển `mark_unsure()` vào `track`, và `wait_idle` phải gọi `take_unsure()` sau `settle` cuối. Cách này phức tạp hơn mà không đúng hơn.
- Test cần thêm/sửa: không có. Các case (a)–(h) trong `rust/tests/postgres_cancel_lost.rs` đã phủ hành vi.
- Tiêu chí xong: plan khớp code, hoặc code khớp plan nếu planner chọn phương án 2.
- Agent sửa: Báo cho planner. Nếu planner chọn phương án 2 thì `rust-native`.

### C2 [high] B1 bước 2: chữ ký `setNoPassword` lệch plan (Báo cho planner)
- Vị trí: [submodule_conn_mng.go:269](internal/modules/db/submodule_conn_mng.go#L269)
- Vấn đề: plan ghi `setNoPassword(ctx, stored sqlc.DbProfile, value bool) error`. Code là `setNoPassword(stored sqlc.DbProfile, value bool) (sqlc.DbProfile, error)`, không nhận ctx mà dùng `m.app.Context()`, và trả về row. Agent có nêu trong Thiết kế của log 008. Trả row là cách gọn nhất để đáp ứng bước 3 "Output trả về mang giá trị cờ mới". Dùng context của app cũng khớp bước 5 ("bằng context của app"). Trong `connectInput`, `isCallCanceled` đã được kiểm trước khi ghi cờ, nên bất biến "ctx bị huỷ thì không đổi dữ liệu" vẫn giữ. Đây vẫn là chỗ plan thiếu khiến agent phải tự chọn chữ ký.
- Kịch bản: không gây sai hành vi. Chỉ lệch hợp đồng nội bộ đã ghi trong plan.
- Phương án sửa (planner chốt):
  1. (Đề xuất) Sửa plan B1 bước 2 thành `setNoPassword(stored sqlc.DbProfile, value bool) (sqlc.DbProfile, error)` ghi bằng `m.app.Context()`. Code giữ nguyên.
  2. Giữ chữ plan: go-backend thêm tham số ctx, đổi kiểu trả về thành `error`, rồi tự dựng lại output sau khi ghi.
- Test cần thêm/sửa: không có. `TestConnectInputNewProfileNoPasswordFlag`, `TestConnectInputStoredProfileNoPasswordFlag`, `TestConnectCanceledKeepsNoPassword` và `TestUpdateNoPasswordFlag` đã phủ hành vi.
- Tiêu chí xong: plan khớp code.
- Agent sửa: Báo cho planner. Nếu planner chọn phương án 2 thì `go-tester` → `go-backend`.

- Q1 [low] [actor.rs:788](rust/src/drivers/postgres/actor.rs#L788): khi `ensure_idle` sau một câu bị cắt trang trả lỗi, `out` có thêm một mục `statement_error` cùng `index` và cùng text với mục trang dòng của câu đó. FE dùng vị trí trong mảng nên không vỡ, nhưng người dùng thấy câu đó hai lần. Đây là đúng chữ plan ("cho câu đó"). → Nếu muốn gọn: đặt lỗi vào chính mục vừa push (`out.last_mut()`) thay vì push mục mới. Không bắt buộc. Agent: `rust-native`
- Q2 [low] [ErdPickers.tsx:50](frontend/src/pages/erd/components/ErdPickers.tsx#L50): deps mới có `isProfileConnected`. `useErdEvents.takeRequests` gọi `openErd` trước `loadProfiles`, nên khi `profiles` về sau lúc `schemas` vẫn `null`, effect chạy lại và gọi `fetchSchemaNames` thêm một lần. Không ra toast thứ hai: lượt đầu đang `loading` nên đã tắt thông báo, lượt sau nhận `false`. Hệ quả chỉ là một IPC trùng lúc mở tab lần đầu. Chưa xác minh bằng chạy thật. → Chấp nhận được. Nếu muốn bỏ IPC trùng: bỏ qua lượt gọi khi `tab.status === 'loading'` trong `loadSchemaNames`, vì `load` sẽ tự nạp schema. Agent: `react-frontend`

Không thấy lỗi đúng đắn, bảo mật hay test yếu nào khác. Đã kiểm thêm:
- Các vòng chờ của `wait_idle`, `abandon` và `commit_planned` đều có giới hạn.
- `hold` trong `common.rs` bỏ cursor trước khi nhận lệnh kế.
- `validateConfig` bỏ `NoPassword` (có `TestValidateConfigIgnoresNoPassword`).
- Input gửi `noPassword:true` bị bỏ qua.
- `TestDbConnection` không ghi cờ.
- RG-F1-01 có bảng case. F2 có đủ case toast đơn. 7 locale đã có `toast.tabLimit`.
- Test N1 (a)–(h) dùng `skip_or_fail`, không có `#[ignore]`, và (h) chạy qua `assert_no_stray_cancel` sau mỗi lần phục hồi.

### 2. Kế hoạch sửa
```
Báo cho planner trước: C1 (N1 bước 3: `track` hay `interrupt` bật `unsure`), C2 (B1 bước 2: chữ ký `setNoPassword`). Đề xuất cả hai: sửa plan theo code, không giao agent code.
1. rust-native: không có (Q1 tuỳ chọn)
2. go-tester → go-backend: không có (trừ khi planner chọn phương án 2 của C2)
3. react-frontend: không có (Q2 tuỳ chọn)
Bỏ qua được (low, không chặn): Q1, Q2
```

## Kết quả
- Vấn đề có sẵn: không có.
- Cần cập nhật CLAUDE.md: không.
- Kết luận: CHƯA ĐẠT. Chặn bởi C1, C2 (Báo cho planner). Nếu planner sửa plan theo code thì không còn mã chặn, không cần sửa code.
