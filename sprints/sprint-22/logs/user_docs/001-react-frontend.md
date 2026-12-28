# react-frontend — SP-22/user_docs — F1 (R7) — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
Task chỉ sửa tài liệu, không có code. Bản en là gốc, 6 bản dịch áp cùng các điểm sửa; nhãn lấy nguyên văn từ file locale. Mục mới dùng heading `####` cuối §11.3 để không phải đánh số lại và không đổi anchor.

## Kết quả
### F1
- 7 file `docs/user-guide/<en|vi|ja|zh-CN|zh-TW|ru|de>/user-guide.md`:
  - Nút lịch sử tải xuống chỉ có ở chế độ S3 (phần đầu và §10.1); tối đa 100 tab S3 (§5).
  - §11.2, §11.3: máy chủ không cần mật khẩu; menu có Export; 4 nút trên danh sách (bỏ câu Import chưa dùng được).
  - Mục mới "Xuất và nhập hồ sơ cơ sở dữ liệu" trước §11.4.
  - §11.4: thanh công cụ (Cancel, ô cỡ chữ), phải kết nối trước khi chạy, 5 phím tắt mới, đoạn cỡ chữ editor.
  - §11.5, §11.8: Expand all / Collapse all; thanh công cụ tab Data là nút icon; §11.7: vị trí nút encoding.
- `README.md` và 6 bản dịch: mỗi file thêm 5 dòng tính năng.

### Kiểm đồng bộ
- 7 bản: 39 heading, 1 heading `####`, 46 ảnh cùng danh sách và thứ tự, 114 dòng bảng.
- Đã rà lại: 14/14 file đã đổi (đọc diff). Tự tìm và sửa 2 lỗi: bản ja ghi sai nhãn cài đặt cỡ giao diện (đúng là 表示サイズ); bản zh-TW và README.zh-TW dùng 分頁 thay vì 索引標籤.
- Không chạy test, build, `s3b-check` (branch chỉ có tài liệu). Cỡ giao diện: không áp dụng.

### Cho F2 (chụp ảnh)
- Cảnh mới, link đã có trong 7 bản (ảnh hỏng cho tới khi chụp):
  - `images/sql-export-profile.png`: cửa sổ Export profile (chế độ SQL), mở từ menu chuột phải của hồ sơ. Nên dùng hồ sơ có lưu mật khẩu để ô Include secrets bật được.
  - `images/sql-mongo-expanded.png`: document MongoDB sau khi nhấn Expand all (Grid hoặc Tree; văn bản đặt ảnh ở mục Table data §11.8).
- Chụp lại toàn bộ ảnh theo plan. Cần chú ý vì UI đổi: `sql-workspace` (nút Import), `sql-editor` (thanh công cụ có database picker, Run SQL, ô cỡ chữ), `sql-table-data` (nút icon), `sql-erd`, các ảnh có thanh tab và thanh tiêu đề.
