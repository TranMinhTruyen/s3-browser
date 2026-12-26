# e2e-writer — SP-22/mongo_documents — VF-MGD-13 — vòng 4 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/042-verifier.md
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/040-e2e-writer.md

## Cần xử lý
- Code lệch plan: không thấy ở phần đã rà.
- verifier: chạy lại VF-MGD-13 trong lượt chạy cả spec (chạy riêng `-g` không tái hiện được trạng thái sót lại).

## Kết quả
- `sprints/sprint-22/verify/mongo_documents/verify.spec.mts`, VF-MGD-13:
  - Locator "tab chưa lưu" chỉ lấy tab đang chọn (`selected: true`), dùng cho cả bước đóng tab và bước kiểm sau Cancel.
  - Sau khi bấm thêm tab, chờ số tab tăng 1 rồi mới bấm editor và gõ, để không gõ vào editor của tab cũ còn đang hiển thị.
- Đã rà phần còn lại của case (đọc code, chưa chạy): hai hộp ngắt kết nối/xoá profile gắn với đúng thẻ PostgreSQL và kết thúc bằng Cancel; giới hạn 100 tab chưa chạm tới. Không sửa gì thêm.
- biome, oxlint: sạch. `scenario.md` không đổi (bảng case và danh sách ảnh giữ nguyên).
