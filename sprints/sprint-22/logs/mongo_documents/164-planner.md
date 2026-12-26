# planner — SP-22/mongo_documents — R16/N6 b10 ("Hành vi cũ phải giữ") — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: 161 (P1)
- Tiếp tục từ: không có

## Cần xử lý
Không có. Không đổi code, không đổi test, không cần hỏi người dùng.

## Kết quả
- P1: chọn phương án 1, giữ code hiện tại. Có đọc code, không chạy test.
  - Nguyên nhân: plan sai. Câu "Hành vi cũ phải giữ" viết cho Q56 (SQL Server), chưa cập nhật khi thêm Q57.
  - Q57 đã chốt: huỷ mà quá 5 s không có trả lời thì lần Run kế tự nối lại, phiên có trạng thái thì báo một lần. `drive` với `CancelWait::user` làm đúng điều này. Test khoá ngoại trong `mysql.rs` đã assert lần Run kế trả `1`.
  - Phương án 2 làm connection kẹt `connNotFound`, trái Q57, và thêm một cờ.
  - App không có đường nào sinh thông báo thừa: `execute` chạy trên connection của tab SQL, `commit` trên connection của tab bảng (id riêng), tạo khoá ngoại trên connection của cây (`dbConnOf`). Hai connection sau không nhận `execute`.
- Đã sửa: `plan/sql_cancel.md` N6, dòng "Hành vi cũ phải giữ" (huỷ `COMMIT`, tạo khoá ngoại: SQL Server không báo, MySQL theo b10); `plan/history.md` thêm một dòng. Bước, hợp đồng, test, RG, checklist không đổi.
- Ngoài P1, còn nguyên: log 161 ghi chưa xác định được test nào phủ riêng nhánh `mark_lost` trong `Held::read_page` của MySQL. Lượt này không kiểm lại.
