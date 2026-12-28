# 004 planner: vướng mắc từ 003 react-tester
- Nguyên nhân: plan thiếu. F2 bước 3 đổi lời gọi thành `loadSchemaNames(tabId, false)` khi `loadDatabases` cũng chạy; case cũ `ErdPickers.test.tsx:97-102` assert `(erdTabId())` nên sẽ fail, nhưng không có trong "Test cũ được phép sửa".
- Hướng chọn (tự quyết, không đổi hành vi đã chốt): thêm case này vào "Test cũ được phép sửa" của `plan/user_bugs.md` §Test hồi quy. **react-tester** đổi dòng 101 thành `toHaveBeenCalledWith(erdTabId(), false)` trước khi giao react-frontend (đúng TDD: test đỏ trước, agent code không sửa test).
- Thêm: test Go của `internal/modules/db` chạy `go test -tags portable ./internal/modules/db/...`, không `-race` (`memory/pitfalls.md` `[test]`). Ghi ở §Test hồi quy (go-tester, go-backend, verifier) và Checklist verifier.
- Mã ảnh hưởng: F2, B1. `plan/user_bugs.md` 22505 byte.
- Agent cần giao lại: react-tester (sửa assert ErdPickers), rồi tiếp tục luồng.

## Cần xử lý
SẴN SÀNG
