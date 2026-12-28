# verifier — SP-22/mongo_documents — R16 (chỉ lớp fe) — vòng 4 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/170-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý

1. Lỗi cho react-tester: `vitest` 1/6382 FAIL (lỗi assertion, không phải hết hạn).
   - [editorCompletions.explicit.test.ts:106](frontend/src/test/pages/sql/utils/editorCompletions.explicit.test.ts#L106) `mongoCompletionSource: positions that stay silent (RG-F2-01) > gives nothing on Ctrl+Space in a regular expression` (388 ms)
   - Nguyên văn: `AssertionError: expected { from: 22, …(2) } to be null`; nhận được `{ from: 22, options: [{ label: "db", type: "variable" }] }`.
   - File test và [editorCompletions.ts](frontend/src/pages/sql/utils/editorCompletions.ts) không đổi so với `origin/SP-22/release`: không phải hồi quy của R16 (có từ #84).
   - Nguyên nhân nhiều khả năng (suy từ code, chưa chạy lại để xác nhận): `EditorState.create` chỉ phân tích cú pháp trong ngân sách 20 ms; máy tải nặng thì cây chưa tới con trỏ, node là `Script`, `ifNotIn` không thấy `RegExp` nên [editorCompletions.ts:108-113](frontend/src/pages/sql/utils/editorCompletions.ts#L108) gợi ý `db`. `from: 22` đúng bằng vị trí con trỏ, khớp nhánh này.
   - Cách sửa gợi ý: trong helper `at` (dòng 32-38) phân tích xong cây trước khi gọi source (`ensureSyntaxTree` thật qua `vi.importActual`, rồi dùng `state.update({}).state`). Kỳ vọng của case giữ nguyên.
   - Tiêu chí xong: case này không còn phụ thuộc tốc độ máy.
   - Ghi chú cho orchestrator (không chặn R16): cũng theo suy luận trên, ngoài test, Ctrl+Space khi cây chưa phân tích tới con trỏ (document rất lớn) có thể gợi ý `db` trong chuỗi/regex/comment.
2. Người dùng: `biome` 1 lỗi format ở `frontend/tsconfig.json` (thay đổi của người dùng, ngoài branch).

## Kết quả

## Kết quả verify
Lệnh: `s3b-check verify --only fe --base origin/SP-22/release`; 266 s; phạm vi fe 221 file; coverage 80 file.

Hash: rust=7cc9c91da07f go=18092f9a9d8c fe=fc6ef4dd1491 gotest=1e6cc0e409a1 fetest=900a70de1c21 rusttest=7f1834c1c25d
(so log 167: chỉ `fe`, `fetest` đổi. Trong `frontend/src`, `rust/src`, `internal`, `models`, `vite.config.ts`, `tsconfig.json` chỉ `vite.config.ts` (thêm `testTimeout: 30_000`) và `DbProfileModal.test.tsx` (trùng HEAD) mới hơn log 167.)

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | BỎ QUA | chỉ chạy lớp fe |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA | chỉ chạy lớp fe |
| Test cũ không bị sửa (đối chiếu plan) | CẢNH BÁO, chấp nhận như log 162 | danh sách của cả branch; không đối chiếu lại từng file của sub-task trước |
| i18n đủ 7 ngôn ngữ (key + placeholder) | PASS | 3 file locale |
| File FE đổi có test | PASS | |
| Không console.* trong code production | PASS | |
| tsc | PASS | |
| oxlint | PASS | |
| biome | FAIL | chỉ `frontend/tsconfig.json` |
| knip | PASS | |
| vitest | FAIL | 1 assertion; 1 file FAIL / 275 PASS (276); 6381/6382 test; 0 hết hạn |
| console sạch khi chạy test | PASS | |
| FE coverage Branches/Lines ≥ 95% (dòng đổi) | PASS | 80 file |
| bindings mới nhất | BỎ QUA | lớp Go không đổi từ log 162 (PASS ở đó) |
| Kịch bản RG của plan (đủ, PASS) | PASS | case FAIL không thuộc bảng RG của `sql_cancel.md`, `sql_cancel_app.md`; RG Rust, Go giữ kết quả log 162 |
| Checklist verifier của plan | PASS (log 162) | `cargo test`, PERF-N5-01 không chạy lại; hash `rust` không đổi |
| Verify Playwright (`verify/mongo_documents/`) | BỎ QUA | không chạy theo yêu cầu; log 162: ĐẠT 23 |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên |
