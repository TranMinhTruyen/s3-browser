# react-tester — SP-22/mongo_documents — F1, F2, F3 (C1, T1) — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/013-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- C1 (oxlint 5 lỗi): đã sửa, chỉ đổi cách viết test, không đổi assert.
  - `frontend/src/test/_helpers/virtualizerMock.ts`: instance ổn định giữ bằng `useState` thay `useRef`.
  - `frontend/src/test/pages/sql/components/tableStructure/TableDataView.test.tsx` (describe "F1: icon toolbar"): đổi tên helper `useProfile` thành `setProfile`.
- T1: `MongoTree.test.tsx`, thêm "a click on the only selected document moves the Shift anchor there, Shift click %s" (2 case: trong 250 ms và sau khi đã bỏ chọn). Chọn A, ctrl B, ctrl B, click A, shift C, kỳ vọng A..C. Cả 2 PASS trên code hiện tại.
- `s3b-check verify --only fe`: ĐẠT. tsc, oxlint, biome, knip, i18n, console sạch PASS; vitest 258 file, 5852/5852 PASS; coverage dòng và nhánh đã đổi ≥ 95% (7 file đạt).
- "Test cũ không bị sửa": CẢNH BÁO, gồm 3 file FE (`MongoDocumentView`, `MongoGrid`, `MongoTree`, sửa theo plan, theo log 013) và 3 file Rust (không thuộc lượt này, verifier đối chiếu).
