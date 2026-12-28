# investigator — SP-22/mongo_documents — UI-16 — điều tra góc bo Đ5–Đ9 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: 097-planner
- Tiếp tục từ: không có

## Cần xử lý
- planner: log 097 viết trước khi có câu trả lời Q41/Q42; đọc `docs/conventions/frontend-ui.md:21` và `memory/decisions.md:80` trước khi viết F16 trở đi.
- planner: hỏi người dùng (hoặc ghi giả định) 2 điểm ở cuối `investigation/bs-18.md`: ngưỡng 22px đo ở cỡ giao diện nào; nút trong modal không có `ds-pill` thì theo nhóm nào.

## Kết quả
- `investigation/bs-17.md` (6 KB): Đ5 token, Đ6 mọi chỗ đặt bo và chỗ cố ý vuông.
- `investigation/bs-18.md` (7 KB): Đ7 bo mặc định của Mantine/thư viện, Đ8 chỗ dễ hỏng, Đ9 test khoá bo góc.
- Tách hai file vì một file vượt trần 8 KB của báo cáo bổ sung.
- `graphify update .` thành công (12 file `.sql` bị bỏ qua vì thiếu `tree_sitter_sql`). Chỉ đọc mã; không build, không test, không Playwright.
