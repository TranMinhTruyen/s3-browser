# react-tester — SP-21/table_data_commit — F8, F9 — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/015-react-frontend.md
## Cần xử lý
- Lỗi cho react-frontend: không có.
- Cần hỏi người dùng: không có.
## Kết quả
- File test: `frontend/src/test/pages/sql/utils/tableCommit.test.ts` (tạo), `frontend/src/test/pages/sql/components/tableStructure/TableDataView.test.tsx` (sửa: case Commit khoá + tooltip `commitUnsupported` thành Commit bật khi dirty; case Mongo "Commit stays locked" thành bật; thêm describe `commit`).
- Coverage: tableCommit.ts 100% C1 / 100% Lines; TableDataView.tsx 100% C1 / 100% Lines (gộp 51/51 nhánh, 61/61 dòng).
- `s3b-check verify --only fe`: ĐẠT (vitest 4720 pass, console sạch, tsc, oxlint, biome, knip).
## Tiến độ
- tableCommit.test.ts xong; TableDataView commit/read-only/committing/abort xong; verify ĐẠT.
<!-- end -->
