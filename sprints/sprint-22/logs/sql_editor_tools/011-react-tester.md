# react-tester — SP-22/sql_editor_tools — F2 (B1 của review), RG-F2-01 — vòng 2 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: 010-code-reviewer.md
- Tiếp tục từ: không có

## Cần xử lý
- Lỗi cho react-frontend — B1 [high] (mã phát hiện của review): [editorCompletions.ts:118](frontend/src/pages/sql/utils/editorCompletions.ts#L118), `explicitCompletions`.
  - Kịch bản: Ctrl+Space tại `db.users.find({ a: 1,|`, `db.users.find({ a: 1,| })`, `db.users.find({ a: { b: 1,|`.
  - Mong đợi: `null` (chỗ chờ tên khoá, plan F2 bước 4). Thực tế: trả 7 hàm giá trị (`ObjectId`... `UUID`).
  - Cách sửa: xem "Kế hoạch sửa" trong 010-code-reviewer.md.
  - Tiêu chí xong: 3 test đỏ dưới đây pass, mọi test `editorCompletions*` vẫn pass.

## Kết quả
- Chế độ: Sprint đỏ, vòng sửa
- vitest `src/test/pages/sql/utils/editorCompletions*` (2 file): FAIL đúng dự kiến (3 fail, 107 pass)
- biome `check --write`: không phải sửa gì

### Test đỏ
File: `frontend/src/test/pages/sql/utils/editorCompletions.explicit.test.ts`

| Test | Mã | Trên code hiện tại |
|---|---|---|
| gives nothing on Ctrl+Space in a key position right after `,` in an object | B1 | FAIL mới |
| gives nothing on Ctrl+Space in a key position right after `,` in a closed object | B1 | FAIL mới |
| gives nothing on Ctrl+Space in a key position right after `,` in a nested object | B1 | FAIL mới |
| offers the value functions right after `,` in an array with nothing typed | B1 (giữ hành vi) | PASS |
| offers the value functions right after `,` between arguments with nothing typed | B1 (giữ hành vi) | PASS |

- Không sửa case cũ, không sửa code production. Không chạy coverage và `s3b-check verify` (vòng đỏ).
