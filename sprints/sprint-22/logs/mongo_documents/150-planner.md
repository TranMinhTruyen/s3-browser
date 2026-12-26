# planner — SP-22/mongo_documents — R16/B2, F17, F18 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/149-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
Giao lần lượt, theo `plan/sql_cancel_app.md`:
1. go-tester: test đỏ B2 b7.
2. go-backend: B2 b7, rồi sinh bindings (`s3b-check bindings`).
3. react-tester: test đỏ F17 b12, b13, F18 b4; bổ sung test cho `useSqlRunner.ts:216`, `:241` (dòng "F17 b8, b9" của bảng Case mới).
4. react-frontend: F17 b12, b13, F18 b4.
5. e2e-writer: VF-MGD-20 có thêm câu ghi xong sau khi huỷ.

Không cần hỏi người dùng.

## Kết quả
| Mục | Quyết định | Lý do |
|---|---|---|
| P1 | Cần sửa: B2 b7, F17 b12 | Lỗi thấy được: huỷ trên SQL Server mà câu ghi vẫn xong thì Messages báo "0 row(s) affected" |
| P2 | Cần sửa: F17 b13, F18 b4 | Trái Q53: đóng tab mà chưa rõ kết quả thì im lặng |
| Dòng 216, 241 | Bổ sung test | Hành vi đã đúng theo plan, chỉ thiếu test |
| V1 | Không thuộc plan | `tsconfig.json` là thay đổi của người dùng; orchestrator xử lý |
| T1 | Không thuộc plan | Timeout ngoài vùng sửa, chạy riêng PASS (theo log 149) |

### P1
- Driver SQL Server đã có và có bỏ trống số dòng khi huỷ: `rust/src/drivers/sqlserver/actor.rs:967`, `:1083` (log 149 ghi "chưa có driver" là không đúng).
- Nhánh `undefined` ở FE không bao giờ chạy: constructor của binding điền `0` khi vắng (`frontend/bindings/S3Browser/models/db/models.ts:1898`). Khi có câu `notRun`, Go decode vào `int64` cũng ra 0.
- Chọn `*int64` không `omitempty`, giống `CursorId`: cả hai đường đều ra `null`. Rust không đổi.

### P2
- Trước R16, `signal` làm lời gọi bị bỏ im lặng; bỏ `signal` nên lỗi ném ra hiện toast.
- Chọn thêm tuỳ chọn `ignoreError` cho `callIPC`, nơi gọi khác không đổi. Không bọc binding: test của `useSqlRunner`, `SqlTabDetail` nhận diện lời gọi theo chính hàm binding.
- Còn ở tab mà lời gọi ném lỗi, kể cả đã bấm Huỷ: vẫn hiện toast.
- Chấp nhận: lời gọi `CancelDbRequest` tự ném lỗi thì vẫn có toast, vì handler chỉ đổi map trong bộ nhớ và trả ngay.

### File đã ghi
`plan/sql_cancel.md`, `plan/sql_cancel_app.md`, `plan/history.md`. Không chạy test, build hay verify.
