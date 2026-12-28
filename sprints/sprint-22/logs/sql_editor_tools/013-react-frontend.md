# react-frontend — SP-22/sql_editor_tools — F2 (B1 của review) — vòng 2 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: 010-code-reviewer.md, 011-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- Dòng chưa có test (nhánh, không chặn): `frontend/src/pages/sql/utils/editorCompletions.ts:115` còn một nhánh chưa phủ (ngoài phạm vi B1; nhánh còn lại ở dòng 78). File đạt ngưỡng 95%.

## Thiết kế
- F2 (B1): `explicitCompletions` (sửa điều kiện loại), giữ chữ ký — node là dấu `,` thì xét node cha; trả `null` ở chỗ chờ tên khóa, giữ `isInDbArgs(context.state, node)`
  Vì sao: đúng phương án của reviewer, không cần hàm mới. Ước lượng: +1 dòng, 0 hàm mới

## Kết quả
- F2 bước 4 — B1: đã sửa. File: `frontend/src/pages/sql/utils/editorCompletions.ts`. Không đổi locale, binding, UI.
- Test đỏ → xanh: `editorCompletions*` 110/110 PASS (gồm 3 test đỏ của B1); `vitest related` 259/259 PASS (10 file).
- Coverage `editorCompletions.ts`: lines 100%, branches 97.8%.
- Function đã sửa: `explicitCompletions` (qua `mongoCompletionSource`).
- Test cũ cần cập nhật theo plan: không có thêm.

`s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT

| Kiểm tra | Kết quả |
|---|---|
| i18n đủ 7 ngôn ngữ | PASS |
| File FE đổi có test | PASS |
| Không console.* | PASS |
| tsc, oxlint, biome, knip | PASS |
| Test cũ không bị sửa | CẢNH BÁO (5 file test do tester sửa; review 010 đã xác nhận nằm trong danh sách plan cho phép) |
| FFI, Go | BỎ QUA |

- Cỡ giao diện: không áp dụng (không đổi UI), chưa xem tay.
- Log đã đọc: `sprints/sprint-22/logs/sql_editor_tools/010-code-reviewer.md`, `011-react-tester.md`.
