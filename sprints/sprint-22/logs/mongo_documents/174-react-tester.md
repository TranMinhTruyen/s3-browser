# react-tester — SP-22/mongo_documents — R16 (T-FLAKY, `SqlEditor.test.tsx`) — vòng 5 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/173-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả

### Sửa
- [SqlEditor.test.tsx](frontend/src/test/pages/sql/components/sqlEditor/SqlEditor.test.tsx): hai chỗ đọc cây đổi thành `syntaxTree(parsedState(view.state))`, thêm import helper [parsedState.ts](frontend/src/test/_helpers/parsedState.ts) (vẫn untracked, cần commit cùng).
- Không đổi assert, kỳ vọng, tên case. Không sửa code production, `vite.config.ts`, `tsconfig.json`.
- Phụ: dòng đọc cây của `quoted identifier` dùng chung cho 7 case; 4 case `false` trước đây có thể pass rỗng khi cây dở dang, nay đọc cây đầy đủ.

### Kiểm
Đồng hồ giả = `Date.now` nhảy 1000 ms mỗi lần gọi quanh `view.dispatch`, chỉ chèn vào bản sao tạm của file test (đã xoá sau khi chạy).

| Kiểm tra | Kết quả |
|---|---|
| Trước sửa, đồng hồ giả (`-t "quoted identifier\|mongodb mode parses"`) | FAIL 4 (đúng 4 case của log 173), PASS 4 |
| Sau sửa, đồng hồ giả | PASS 8/8 |
| `SqlEditor.test.tsx` sau sửa, chạy 3 lần | PASS 57/57 mỗi lần, không warning/`stderr` |
| biome `check --write` (không phải sửa gì), oxlint, `tsc --noEmit` | PASS (biome có thông báo sẵn có: `$schema` trong `biome.json` 2.6.11 khác CLI 2.6.12) |
| Cả bộ vitest, coverage, `s3b-check verify` | không chạy (được giao chạy riêng file đã sửa). Không đổi code production nên không có dòng cần coverage |
