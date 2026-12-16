# react-frontend — SP-21/table_data_commit — F8, F9 — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/008-go-backend.md
## Cần xử lý
- Báo cho planner: không có.
- Cần hỏi người dùng: không có.
- Test cũ cần cập nhật theo plan: `TableDataView.test.tsx` case Commit luôn khoá + tooltip `edit.commitUnsupported` -> Commit bật khi dirty, tooltip `edit.commitReadOnly` chỉ khi profile read-only.
## Kết quả
- File: `frontend/src/pages/sql/utils/tableCommit.ts` (tạo: `toCommitInput`, `commitTableChanges`), `TableDataView.tsx` (`readOnly`, `committing`, `onClickCommit`, `inert`, khoá nút/Fetch all), `useTableEdits.ts` (chỉ doc comment), locale 7 ngôn ngữ `tableStructure.json` (`edit.commitReadOnly` thay `commitUnsupported`), `confirmModal.json` (`C000018`). DBE023-026/DBW001/DBS001 đã có sẵn từ go-backend, không thêm lại.
- F9: không có nhánh riêng; Mongo dùng cùng `onClickCommit` (nạp lại khi `applied > 0`), `edit`/`onSetDocs` giữ nguyên khi committing.
- `s3b-check verify --only fe --skip-tests`: tsc, oxlint, biome, knip, i18n 7 ngôn ngữ, console PASS; FAIL duy nhất "File FE đổi có test" (thiếu `test/pages/sql/utils/tableCommit.test.ts`, react-tester viết).
- Cỡ giao diện: chưa xem tay (chỉ dùng Button xs, Tooltip, rem sẵn có).
## Tiến độ
- F8 xong, F9 xong, verify chạy.
<!-- end -->
