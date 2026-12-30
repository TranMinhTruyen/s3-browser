# 113 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `111-planner.md` (Q34)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-ui | U7 bước 5 (đang làm), theo §Thứ tự chạy mục 5b |
| 2 | rust-ui | Khi việc 1 xong: U9 bước 1–6, trần ở U9 §Ngân sách RAM → U10 → mục 6 của §Thứ tự chạy |

## Quyết định
- Q34 = B, người dùng chốt: phần RAM tăng thêm ở 10.000 document ≤ 25 MB (đóng), ≤ 60 MB (mở hết), ≤ 35 MB (sau khi đóng lại).
- Rủi ro: ước lượng tay, chưa đo, là 25–30 MB khi đóng và 50–70 MB khi mở hết, nên trần 25 MB nằm ở mép dưới của ước lượng và 60 MB nằm giữa. `rust-ui` nên tính bộ nhớ mỗi document, mỗi dòng ngay từ bước 1–3. Vượt trần thì theo U9 bước 6.

## File đã sửa
- `plan/erd_gpui_trial.md`: dòng câu trả lời liên quan, §Thứ tự chạy mục 5c, U9 §Ngân sách RAM.
- `plan.md`: trạng thái, Q34.
- `plan/history.md`: một dòng.
- Tôi chỉ sửa plan và log, không build hay chạy test.
