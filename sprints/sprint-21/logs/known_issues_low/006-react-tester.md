# react-tester — SP-21/known_issues_low — F1, F2, RG-F1-01..03, RG-F2-01 — vòng 1 — 2026-12-03
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Lỗi cho react-frontend (low): `ConnectionProfiles.tsx:253` style `height: CARD_HEIGHT * scale` (76.5px/59.5px) lệch `estimateSize` đã làm tròn (77/60); vị trí hàng tính theo 77 còn chiều cao hàng 76.5 nên còn nửa px lẻ. Test giữ assert height cũ.
- Test cũ sửa do plan chủ ý làm tròn (không nằm trong danh sách "được phép sửa" nhưng là hệ quả trực tiếp của F2): ConnectionProfiles (77/60, translateY 172), HistoryModal (88/113), UploadFileList (32/41), DataGrid (cột 469px), DataGridFit (420px). Đề nghị planner/orchestrator xác nhận.
- Test cũ dbTreeStore sửa theo plan R3 B4: "keeps a failed load..." và "PostgreSQL ... ListDatabases fails".
- `sqlFormat.test.ts` timeout 5 s khi chạy cả bộ (máy tải, pitfall đã biết), pass khi chạy riêng.
## Kết quả
- vitest toàn bộ: 4143/4144 pass (1 timeout sqlFormat, pass riêng); console sạch. tsc 0, oxlint sạch, biome fix 1 file.
- Coverage (branches/lines): flattenTree 100/100; DbProfiles 100/99.4; dbTreeStore 98.76/100; ConnectionProfiles 97.43/100; BucketListView 96.85/100; ObjectListView 98.09/100; DataGrid 100/100; UploadFileList 100/100; HistoryModal 97.43/100.
- RG-F1-01 PASS (DbProfilesTree pass nguyên), RG-F1-02 PASS (dbTreeStore "does not load again..." + ready với retryOnError), RG-F1-03 PASS (refreshProfile reloads a failed tree), RG-F2-01 PASS (medium pass nguyên).
- File test: tạo pages/sql/utils/flattenTree.test.ts; sửa dbTreeStore.test.ts, DbProfilesTree.test.tsx, ConnectionProfiles/HistoryModal/UploadFileList/DataGrid/DataGridFit test.
## Tiến độ
<!-- end -->
