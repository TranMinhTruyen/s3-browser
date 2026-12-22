# 004 planner — design_workspaces (vướng mắc từ 002, điều tra 003)
- Trạng thái: CHỜ TRẢ LỜI
- Phản hồi log: 002-react-frontend.md (Báo cho planner, Test cũ cần cập nhật), 003-investigator.md

## Nguyên nhân
- Plan thiếu: F3 bước 6 xoá `tintedColor` nhưng danh sách file không có `UploadPickerModal.tsx` (nơi dùng duy nhất, 003 §1).
- Plan sai so với code: F1 liệt kê `HistoryModal`, `SqlResultPanel` nhưng hai chỗ này không có trạng thái rỗng của danh sách (003 §2). Đường dẫn `sqlResult/SqlResultPanel.tsx` trong plan đã đúng; nay bỏ khỏi F1.
- Plan thiếu: không liệt kê đủ test cũ được sửa (thiếu `ConnectionProfiles.test.tsx`, chi tiết `DbTreeRow`).
- F4 đo cuộn bằng WebView2: fixture desktop chưa chạy lần nào, cần bản build "trước" từ commit gốc mà không được đổi cây làm việc (003 §3).

## Đã cập nhật (`plan/design_workspaces.md`)
- F1: bỏ hai file; bước 2 ghi rõ ba chỗ không áp `EmptyState`.
- F3: thêm `UploadPickerModal.tsx`, xoá `tintedColor.ts` và `tintedColor.test.ts`; nút `removeSelected` dùng `variant="light" color="red"` theo `plan.md` §4 hàng "Thanh công cụ" (bỏ file khỏi danh sách, không phải xác nhận phá huỷ). Chỉ còn bước 6.
- Test: thêm RG-F3-03; mục "Test cũ được phép sửa" liệt kê 15 case theo file.
- F4: đo cuộn giao cho verifier, cố định dữ liệu, cách đo, 3 lần lấy trung vị, ngưỡng, bản trước `ef5dfa70`; môi trường chờ Q17.
- Checklist verifier: bảng đo theo Q17, không còn `tintedColor`.
- `plan.md`: trạng thái CHỜ TRẢ LỜI, thêm Q17. `plan/history.md` thêm một dòng.

## Agent cần giao lại
- react-tester: sửa 15 case cũ theo plan, viết RG-F3-03 (đỏ trước).
- react-frontend: F3 bước 6.
- verifier: đo F4 sau khi có Q17.

## Cần hỏi người dùng
- Q17 (xem kết quả planner).

CHỜ TRẢ LỜI
