# 100 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `99-investigator.md`, `investigation/bs-15.md`; Q32 = "Tìm nguyên nhân trước"

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U23 | rust-ui | Làm `plan/erd_gpui_trial.md` "Làm nốt U23", bước 7–13. Không cần `rust-tester` trước |

`u22.exe` và `u23.exe` nằm trong scratchpad của phiên: nên giao trong cùng phiên. Mất `u22.exe` thì vẫn làm được, chỉ thiếu cột đối chiếu.

## Quyết định
- **Chọn cách A của `bs-15`** (shape tên lúc paint). Cách B thêm một cấp phát khoảng 3 KB mỗi card có tên, mỗi khung hình, có thể làm đỉnh cao hơn.
- **Ghi chuỗi số ngay từ lượt đo đầu**, không đợi A thất bại như `bs-15` mục 4. Giả thuyết arena chưa giải thích được phần RAM trả lại sau khi dừng; ghi luôn thì biết đỉnh rơi ở vùng zoom nào mà không phải đo lại.
- **Đạt khi** đỉnh trung vị ≤ 109,2 MB và A thấp hơn `u23` ở cả 5 vòng. Đỉnh cũ chỉ vượt 0,6 MB trong khi các lần đo dao động 107,0–110,4 MB, nên chỉ xét ngưỡng thì có thể đạt nhờ dao động.
- Mốc "không cao hơn `u22`" (104,6 MB) của U23 không còn là điều kiện đạt: ngưỡng của Q3 là 109,2 MB. Còn cao hơn `u22` bao nhiêu thì ghi vào `REPORT.md`.
- **Không đạt**: một phép thử bỏ chữ trên card (`u23n`) để biết đỉnh có đến từ chữ không, rồi dừng. Đây sẽ là lần thứ hai U23 bị trả về, nên planner hỏi người dùng thay vì cho thử cách sửa khác.
- Không có test mới: phần sửa riêng tư và cần cửa sổ thật; kiểm bằng ảnh và số đo như phần canvas trước đó.

## Sửa một ý của `bs-15`
Mục 1 ghi "Bắt đầu ở 0,49 (ca `near`) ra cùng đỉnh". Theo `measure-ram.ps1:166`, ca `zoom-through` luôn mở ở fit, `-Zooms` không ảnh hưởng. Số `near` là lần đo lặp lại, không phải một điểm bắt đầu khác.

## File đã sửa
- `plan/erd_gpui_trial.md`: U23 (kết quả đã nhận, "Làm nốt U23"), checklist M3, checklist review U23, tiêu chí RAM.
- `plan.md`: thêm Q32; rút gọn vài câu để giữ trần 12 KB, không đổi nội dung.
- `plan/history.md`: một dòng.
