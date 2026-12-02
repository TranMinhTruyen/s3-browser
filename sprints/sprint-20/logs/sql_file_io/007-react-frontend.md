# react-frontend — SP-20/sql_file_io — F10-F15 — vòng 2 (sửa C1, C2) — 2026-12-02
- Trạng thái: XONG
- Phản hồi log: 006-code-reviewer.md
## Cần xử lý
Báo cho planner: không có. Test: không sửa; react-tester chạy lại `SqlTabDetail*.test.tsx`, `SqlFileChoiceModal.test.tsx`.
## Kết quả
- C1: đã sửa. `SqlTabDetail.tsx` dùng 2 selector primitive `fileEncoding`, `fileBom`, truyền thẳng cho `SqlTabActionBar` (lệch plan F13 bước 4, ưu tiên quy ước selector hẹp).
- C2: đã sửa phần an toàn. `SqlFileChoiceModal.tsx` size mặc định `md` -> `lg` (token rem của Mantine, tỉ lệ như nhau ở 3 cỡ). Không đo được app GUI nên chưa có số đo 3 cỡ x en/ru/de.
- Đọc code CSS: chấm chưa lưu `SqlTabLabel.module.css` dùng `round(nearest, 0.5rem, 2px)`, `flex-shrink: 0`, đều ở 3 cỡ. Toolbar ở 1024px cỡ large: chưa xem tay (chưa đo wrap/cắt nút encoding).
- B1 (low): bỏ qua, hiếm và không mất dữ liệu (tab không đóng, người dùng thử lại).
- File sửa: frontend/src/pages/sql/components/SqlTabDetail.tsx, frontend/src/pages/sql/modals/fileChoice/SqlFileChoiceModal.tsx.
- biome sạch (chỉ cảnh báo migrate config), oxlint không lỗi, tsc --noEmit sạch.
- Cỡ giao diện: chưa xem tay.
<!-- end -->
