# planner — SP-23/erd_gpui_trial — U11 bước 7, 8 và luật lần đo bị che — 2026-12-29

- Trạng thái: XONG
- Yêu cầu: xử lý 4 điểm "Báo cho planner" của log 37
- Log đã đọc: 37-rust-ui.md

## Đã đổi trong plan (`plan/erd_gpui_trial.md`, U11)
- 6c, mục mới "Sửa script lần hai": lần có `NA` > 50% là không hợp lệ (cùng ngưỡng hai bên), đo lại cặp đó một lần, vẫn hỏng thì `BLOCKED`; giữ màn hình sáng bằng `SetThreadExecutionState`.
- 6d: chỉ được loại lần theo luật trên; bảng 6d hiện có giữ nguyên hiệu lực.
- Bước 7: bỏ `-TrialOnly -Runs 10` và 1000 bảng (dữ liệu 6d đã trả lời); thay bằng tách `draw` theo từng phần với `ERD_OFF`, 36 lần chạy ngắn, không PresentMon, không React.
- Bước 8: ba bậc 8a kiểm nhanh (chỉ bản thử) → 8b hai bên, 1 lần mỗi ô → 8c đủ 6d, chỉ để chấm cuối.
- "Không được làm", "Tiêu chí xong", checklist verifier, §Thứ tự chạy, `plan/history.md`. `plan.md` không đổi. Quyết định 13 và ngưỡng không đổi.

## Căn cứ (tính từ CSV và trace của 6d, không đo thêm)
- Tỉ lệ `NA` từng lần: React bình thường ≤ 1,0%; bản thử 0,2–13,7%; 6 lần React hỏng 98,3–99,2%. Không lần nào nằm giữa 13,7% và 98%, nên ngưỡng 50% không nhạy.
- `drawMs` trung vị: zoom 0,1 là 9,4–10,3 ms; zoom 1 là 6,7–7,7 ms. Mọi khung chậm ở zoom 0,1 và gần như mọi khung chậm ở zoom 1 có `drawMs` > 8,3.
- `PresentMode`: GPU bản thử khoảng 2,5 ms, present 0,1–0,4 ms, cờ present hai bên như nhau. Không thấy dấu hiệu `PresentMode` là nguyên nhân chính, và không sửa được khi không đổi crate `gpui`.
- `NA` chiếm khoảng 41–46% khung lỡ của bản thử ở zoom 1. Chưa chứng minh nguyên nhân; xét lại khi `drawMs` đã đạt.

## Chưa biết
- Phần nào của `draw` tốn nhất. Chưa có số pha ở zoom 0,1.
- Crate có đủ nhanh cho ngưỡng 8,3 ms không: giá trị `all` ở bước 7 trả lời.

## Cần xử lý
- Orchestrator: giao `rust-ui` (log 39) U11 6c "Sửa script lần hai" và bước 7. Báo người dùng trước phần chạy của bước 7: ước tính dưới 10 phút, không che cửa sổ, không dùng máy.
- Sau log 39: gọi lại planner để viết cách sửa của bước 8 (hoặc báo người dùng nếu `all` vẫn > 8,3), rồi `rust-tester`.
- Không đo 6d (45–65 phút) trước khi 8a và 8b đạt.
