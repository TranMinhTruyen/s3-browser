# code-reviewer-recheck — SP-23/db_objects — N1,F3 (B1,B2,P1,P2,C1) — vòng 2 — 2026-12-29

- Trạng thái: XONG (kết luận ĐẠT)
- Phản hồi log: sprints/sprint-23/logs/db_objects/13-code-reviewer.md, 14-rust-tester.md, 15-react-tester.md, 16-rust-native.md, 17-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý

### Kết quả review lại
- P1: đã sửa đúng. `sortTables` tính giá trị một lần cho mỗi bảng; thứ tự, nhánh giá trị thiếu và nhánh `!sort` giữ nguyên.
- P2: đã sửa đúng. `keys` và `getItemKey` chỉ đổi khi `tables` đổi; `onKeyDown` không còn gọi `tableKey`.
- B1: đã sửa đúng (kịch bản giữ phím mũi tên). Còn một đường hẹp hơn, xem B3.
- B2: đã sửa đúng. Biểu thức SQL trả `rows` của bảng cha đã ANALYZE; `p` = 0 hoặc chưa ANALYZE vẫn null; bảng thường rỗng vẫn 0.
- C1: đã sửa đúng. Hai chỗ dùng `TruncatedText`, giữ `size`, `fw`, `maw`.
- Q1: chưa sửa (low, không lặp vòng theo quy trình; lý do chấp nhận, không chặn).
- Q2: chưa sửa (như trên).
- Q3: chưa sửa (như trên; `plan/history.md` 2026-12-29 ghi planner không làm vòng này).
- PLAN-1, PLAN-2: đã đóng (`plan/history.md` 2026-12-29).

### Phát hiện mới
- B3 [low] [ObjectsTable.tsx:91](../../../../frontend/src/pages/sql/components/objects/ObjectsTable.tsx#L91): click một hàng rồi cuộn xa bằng con lăn (chưa nhấn mũi tên) thì hàng đang focus bị gỡ, focus rơi về `body`, mũi tên và Enter không tác dụng cho tới khi click lại; lệnh focus trong `onKeyDown` không chạy tới được (xác định bằng đọc code) → đưa focus về lưới ngay lúc click: `onClick` trên `div[role="grid"]` gọi `scrollRef.current?.focus({ preventScroll: true })`, bỏ qua khi target nằm trong `button`. Agent: `react-frontend`.

### Kế hoạch sửa
- Không có mục bắt buộc.
- Bỏ qua được (low, không chặn): B3, Q1, Q2, Q3.

## Kết quả

- Phạm vi: chỉ các hunk mới giữa `review-1.diff` và `review-2.diff` (`postgres/schema.rs`, `table_stats_postgres.rs`, `ObjectsTable.tsx`, `ObjectsView.tsx`, `sortTables.ts` và test của chúng). Không chạy build, lint, test (việc của verifier).
- Thiết kế (log 16, 17): code khớp, không vượt giới hạn đơn giản.
- Cỡ giao diện: log 17 ghi chưa xem tay ở 14/16/18px; thay đổi không đổi kích thước nên không tính là phát hiện.
- Vấn đề có sẵn: không có mục mới ngoài log 13.
- Cần cập nhật CLAUDE.md: không có.

**Kết luận**: ĐẠT
