# 51-planner: thêm U13, kéo nền để di chuyển canvas

- Trạng thái: SẴN SÀNG
- Đầu vào: `49-planner.md`, `investigation/bs-9.md`.

## Quyết định
- Nguyên nhân: canvas ở `ToolMode::Select` mặc định, nhấn trái trên nền là quét chọn; crate không có cài đặt pan bằng chuột trái (`bs-9` §1). U3 bước 7 đã đòi "kéo nền để di chuyển", nên đây là sửa cho đúng plan.
- Cách chọn: canvas nghỉ ở `Hand`; lúc nhấn, div bọc canvas đọc phần dưới chuột rồi chọn mode (nền → `Hand`, bảng và đường nối → `Select`). Lúc thả thì về `Hand`. `Hand` không bỏ chọn khi click nền, nên `Screen` tự bỏ chọn.
- Loại: đặt cố định `Hand` (mất kéo bảng, click bảng, click đường nối); `Custom` kèm `pan_by` (tự viết lại phần pan engine đã có).
- Shift+kéo nền: không làm gì. Ưu tiên đã chốt là giống frontend, và theo code của `@xyflow/react`, giữ Shift thì cả quét chọn lẫn pan đều tắt (`bs-9` §4, chưa chạy thử). Trái với giả định "Shift+kéo mới quét chọn" trong checkpoint.
- Shift+click nền vẫn bỏ chọn, như click thường: planner tự chọn, `bs-9` không nói React làm gì.

## Chưa xác minh
- Listener capture ở div bọc có chạy trước canvas không, và thả chuột ngoài cửa sổ: mới là suy luận từ source. U13 bước 5 kiểm bằng chạy thật; hỏng thì `rust-ui` dừng và báo planner.

## Thứ tự agent
1. `rust-tester`: `gt/tests/erd_pointer.rs`.
2. `rust-ui`: U13, build lại exe.
3. Người dùng kiểm tay các dòng `rust-ui` không tự kiểm được; chuẩn bị máy và quyền cho PresentMon.
4. `rust-ui`: U11 8b, đạt thì 8c.

## Cần xử lý
Không có.
