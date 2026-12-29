# planner — SP-23/erd_gpui_trial — mục tiêu mượt hơn React — 2026-12-29
- Trạng thái: BLOCKED (bước 6–8 của U11 chờ Q25–Q27; bước 4–5 đang chạy không bị ảnh hưởng)
- Yêu cầu: ERD GPUI phải mượt hơn ERD React cũ; sửa tới khi đạt rồi mới làm U5–U10.
- Log đã đọc: 18-rust-ui.md, 19-planner.md, 20-rust-tester.md, 21-rust-ui.md

## Cần xử lý
### Cần hỏi người dùng
Q25 cách đo, Q26 ngưỡng, Q27 vị trí bảng. Phương án ở `plan.md` §2.

### Cần điều tra bổ sung (chỉ khi Q27 = A)
Cách lấy vị trí mọi bảng mà ELK của ERD React tính ra (React chỉ dựng node trong khung nhìn nên không đọc đủ từ DOM), và chỗ bản thử nhận vị trí thay cho `layout_graph`.

## Đã chốt trong plan
- Quyết định 13: không so trung bình (cả hai chạm trần 60 Hz); chỉ số chính là khung lỡ nhịp (khoảng cách trên 25 ms), phụ là khung chậm nhất; sáu ô ở 2000 bảng.
- U11 bước 6 (đo xen kẽ hai bên, 5 lần), 7 (tìm nguyên nhân khung chậm), 8 (sửa, lặp tới khi đạt).
- Cổng 1 giữ ngưỡng cũ, chấm riêng.

## Căn cứ
- `REPORT.md` §3: ở zoom 1, React chậm nhất 19,7–21,1 ms, tức không khung nào dài quá 25 ms trong trung vị; chỗ hơn được rõ là zoom 0,1 (pan 39,6, zoom 30,8).
- `measure-react.mjs:153,163-170`: mốc lấy ở callback, chỉ trả trung bình, p95, chậm nhất.
- Số bảng trong khung nhìn khác nhau: zoom 0,1 bản thử 36, React 120; zoom 1 là 8 và 5.
- PresentMon (README bản console): lọc theo process, có cột thời gian khung nằm trên màn hình, có tuỳ chọn xin quyền admin.

## Chưa xác minh
- PresentMon ghi được khung của ERD React (process GPU của WebView2) và của bản thử trên máy này. Không ghi được → rust-ui dừng, báo planner.
- `S3Browser-dev.exe` đang chạy có phải lý do lần đo thứ ba chậm hẳn (18-rust-ui.md).

## File đã ghi
`plan.md`, `plan/erd_gpui_trial.md`, `plan/history.md`. Không sửa Q19–Q24 và phần menu.
