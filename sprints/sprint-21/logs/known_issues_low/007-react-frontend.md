# react-frontend — SP-21/known_issues_low — F2 (vòng sửa, tiếp tục từ 005-react-frontend.md) — 2026-12-03
- Trạng thái: XONG
- Phản hồi log: 006-react-tester.md
## Cần xử lý
- Không có. Gap `LIST_ROW_GAP * scale` còn lẻ (có từ trước, ngoài phạm vi F2), không đổi.
## Kết quả
- ConnectionProfiles.tsx:253 height -> `Math.round(CARD_HEIGHT * scale)`; UploadFileList.tsx:48 height -> `Math.round(ROW_HEIGHT * scale)`. HistoryModal/BucketListView/ObjectListView không có style height từng hàng.
- tsc 0, oxlint sạch, biome sạch (chỉ cảnh báo schema 2.6.6 vs 2.6.9).
- Test cần đổi: ConnectionProfiles.test (height 77/60), UploadFileList.test (height hàng 32/41 thay 31.5/40.5 nếu assert lẻ).
## Tiến độ
- Sửa 2 file, chạy tsc/oxlint/biome.
<!-- end -->
