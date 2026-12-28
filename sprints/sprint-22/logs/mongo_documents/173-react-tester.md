# react-tester — SP-22/mongo_documents — R16 (test chập chờn `editorCompletions`) — vòng 4 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/171-verifier.md
- Tiếp tục từ: không có

## Cần xử lý

1. T-FLAKY (low, không chặn) — Test cần tester xem, agent nhận `react-tester` nếu orchestrator giao: còn 4 case cùng cơ chế ở file ngoài phạm vi lần này (không dùng nguồn gợi ý), chưa sửa.
   - [SqlEditor.test.tsx:92](frontend/src/test/pages/sql/components/sqlEditor/SqlEditor.test.tsx#L92): 3 case `quoted identifier = true` (mssql `[a]`, mysql, mariadb backtick).
   - [SqlEditor.test.tsx:573](frontend/src/test/pages/sql/components/sqlEditor/SqlEditor.test.tsx#L573): `mongodb mode parses JavaScript and gives no SQL language`.
   - Đã thử: giả `Date.now` nhảy nhanh quanh `view.dispatch` (tạm, đã trả file về đúng hash cũ) → cả 4 FAIL. Lần verify 171 chúng không fail.
   - Đề xuất (chưa chạy): `syntaxTree(parsedState(view.state))` ở hai dòng trên, dùng helper mới.
2. Ghi chú cho orchestrator (hành vi production, không chặn, nối mục ghi chú của log 171): đã xác nhận rằng khi cây chưa phân tích tới con trỏ, Ctrl+Space trả gợi ý ở trong chuỗi, template string, regex, vị trí tên khóa và `var x = |` (các case `null` này fail dưới đồng hồ giả). Ngoài test chỉ có thể xảy ra khi phân tích không kịp (document lớn, máy tải); plan không nói phải xử lý, không đổi code.

## Kết quả

### Nguyên nhân (đã xác nhận)
`EditorState.create` phân tích cú pháp với ngân sách 20 ms theo `Date.now()` (`@codemirror/language`, `LanguageState.init`); hết ngân sách thì cây dở dang. Giả `Date.now` nhảy 1000 ms mỗi lần gọi trong lúc tạo state → 44/110 case của hai file fail (explicit 18/34, `editorCompletions.test.ts` 26/76), gồm đúng case regex ở `explicit.test.ts:106`.

### Sửa
- Mới [parsedState.ts](frontend/src/test/_helpers/parsedState.ts) (file untracked, cần commit cùng): dùng `ensureSyntaxTree` thật (`vi.importActual`) phân tích hết document, ném lỗi nếu không xong.
- [editorCompletions.explicit.test.ts](frontend/src/test/pages/sql/utils/editorCompletions.explicit.test.ts): helper `at` gọi `parsedState`.
- [editorCompletions.test.ts](frontend/src/test/pages/sql/utils/editorCompletions.test.ts): helper `run` gọi `parsedState`; riêng case đo thời gian 10.000 dòng giữ state không phân tích trước (không đổi ý nghĩa số đo).
- Không đổi assert, kỳ vọng hay tên case nào. Không sửa code production, `vite.config.ts`, `tsconfig.json`.

### Kiểm
| Kiểm tra | Kết quả |
|---|---|
| Hai file sau sửa, đồng hồ giả còn bật lúc tạo state | PASS 110/110 |
| Hai file bản cuối, chạy 3 lần | PASS 110/110 mỗi lần, không warning/`stderr` |
| biome (3 file), oxlint (3 file), `tsc --noEmit` | PASS |
| Cả bộ vitest, coverage, `s3b-check verify` | không chạy (được giao chạy riêng file đã sửa; verifier chạy cả bộ). Không đổi code production nên không có dòng cần coverage |
