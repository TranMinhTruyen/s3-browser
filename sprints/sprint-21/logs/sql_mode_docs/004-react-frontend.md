# react-frontend — SP-21/sql_mode_docs — D3 (phần ru, de, Interface size, kiểm nhãn) — 2026-12-16
- Trạng thái: XONG
- Phản hồi log: không có

## Cần xử lý
- Không có lỗi hay vướng mắc chặn. Điểm chưa chắc: bản dịch ru, de do agent viết, chưa người bản ngữ duyệt (đã có chú thích đầu file); phần mô tả thanh trượt Interface size ("thu phóng chữ và điều khiển của cả cửa sổ") dựa trên `UI_SIZE_FONT_PX` (root 14/16/18px), chưa xem tay trên app.

## Kết quả
- Sửa: `docs/user-guide/{ru,de}/user-guide.md`: thêm gạch SQL ở Introduction, Mode switch ở câu mô tả header, chương 11 (11.1-11.9, 5 ảnh `sql-*.png`), Troubleshooting 11 thành 12 (heading và link ở 4.x), theo `en`.
- Sửa: cả 7 bản mục 10.1: thêm gạch **Interface size** sau Font (nhãn từ `settingModal.json`) và `Medium` vào danh sách mặc định của Reset to default (`resetDraft` dùng `DEFAULT_SETTINGS`, gồm `size: medium`).
- Kiểm 7 bản: 37 heading (mức 2-3), 102 gạch đầu dòng, 12 bước, 109 dòng bảng, 44 ảnh (đủ file), 10 link `#...` (đều trỏ tới heading có thật, slug theo `slugify` của `build-pdf.mjs`), LF, không secret/đường dẫn cá nhân.
- Nhãn in đậm của chương 11 đối chiếu `frontend/src/locales/<mã>/**` bằng script tạm: ru, de và 5 bản kia đều khớp nguyên văn; phần không khớp chỉ là tên phím, tiêu đề mục mô tả, nhãn đếm (kèm `{{total}}`) và thông báo `DBS001`/`erd.disconnected`/`commitReadOnly` (đã so riêng, khớp). Không phải sửa nhãn nào.
<!-- end -->
