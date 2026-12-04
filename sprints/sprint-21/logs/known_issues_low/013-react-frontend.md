# react-frontend — SP-21/known_issues_low — F2 (vòng sửa 2: B2, Q3; tiếp tục từ 007-react-frontend.md) — 2026-12-03
- Trạng thái: XONG
- Phản hồi log: 010-code-reviewer.md
## Cần xử lý
- Không có.
## Kết quả
- B2: đã sửa. `rowsHeight(count, scale) = count * Math.round(ROW_HEIGHT * scale)` (UploadFileList.tsx); UploadLimitModal.tsx `FileList` dùng `useUiScale()`, `height={Math.min(rowsHeight(rows.length, scale), LIST_MAX_HEIGHT * scale)}` (px).
- Q3: đã sửa. ConnectionProfileItem.tsx thẻ `h="100%"` (khung cha ConnectionProfiles đã cao `Math.round(CARD_HEIGHT * scale)`). `CARD_HEIGHT` vẫn export, còn dùng ở ConnectionProfiles.
- tsc: chỉ còn lỗi test `UploadFileList.test.tsx(342,12)` (rowsHeight cần 2 đối số); oxlint sạch; biome sạch (cảnh báo schema 2.6.6 vs 2.6.9).
- Test cần đổi: UploadFileList.test (gọi rowsHeight thêm scale); UploadLimitModal.test (height px: small 3 hàng 96px, large 123px, medium 108px; tối đa 280/320/360px); ConnectionProfileItem/ConnectionProfiles test nếu assert height thẻ 68/4.25rem.
## Tiến độ
- Sửa 3 file, chạy tsc/oxlint/biome.
<!-- end -->
