# 007 react-tester (cleanup_stable_tests, vòng sửa)

- Sửa: `WarningIcon.test.tsx`, `ExportProfileModal.test.tsx` (CRLF -> LF qua `biome check --write`), `sqlFormat.test.ts` (thêm `beforeAll` nạp trước `sql-formatter`).
- Nguyên nhân sqlFormat: test đầu tiên trả giá cho lần `import('sql-formatter')` đầu (bundle lớn, transform + evaluate): 124 ms khi rảnh, 7,4 s khi máy bận. Nạp trước ở beforeAll; test vẫn assert đúng kết quả format. Không đổi timeout.
- 10 lần chạy riêng: 0 fail, test lâu nhất 45-68 ms (luôn là test đầu).
- vitest toàn bộ: 241 file / 5636 test PASS (RG-F1-01 gồm trong đó). tsc 0 lỗi. oxlint chỉ 3 warning cũ (SqlEditor.tsx:81, useSqlRunner.ts:172,183).
- biome check toàn repo FE còn 1 lỗi format ngoài phạm vi: `tsconfig.node.json`.

## Báo cho planner
- `frontend/tsconfig.node.json` lỗi format biome (không thuộc F1/F2, không bị sửa trong working tree). Cần quyết định có format không.
