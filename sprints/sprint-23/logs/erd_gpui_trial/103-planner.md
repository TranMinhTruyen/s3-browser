# 103 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `102-planner.md`, Q33 = A (chấp nhận, giữ cách vẽ mới)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-ui | U23, "Làm nốt U23" bước 14, 15: đo `u23a` bằng `measure-ram.ps1`, sửa ba chỗ trong `REPORT.md`. Không sửa code. Máy phải mở khoá, không ai dùng chuột trong lúc đo |
| 2 | orchestrator | Sau khi đo xong, nhờ người dùng thử chuột (a) chọn, đổi, bỏ chọn bảng, (b) kéo bảng, (d) con trỏ bàn tay, ở vừa khung và dưới zoom 0,5 |
| 3 | orchestrator | (a), (b), (d) đạt → đóng U23, M3 xong. U8 vẫn tạm dừng: hỏi người dùng đã làm tiếp được chưa trước khi giao |

Không gọi `rust-tester` bổ sung cho U23 (checkpoint đang ghi có): `CompactCard` cần cửa sổ thật, phần thuần `compact_card` đã có test U23 b2.

## Quyết định
- Cổng 2 chấm bằng số lớn nhất lúc đứng yên, gồm cả PWS 5 s sau khi dừng kéo, dừng lăn. Dòng cổng 2 hiện tại lấy 87,9 MB (zoom 0,5) nhưng `u23` sau khi dừng lăn là 93,6 MB, nên 87,9 chưa phải số lớn nhất; bước 15 sửa lại. Kết quả vẫn dưới 109,2.
- Điều kiện chấm được làm rõ sau khi đã có số, nên báo cáo phải ghi người dùng chốt ngày nào và đỉnh khi zoom có lần vượt.
- Dừng và báo lại khi đỉnh trung vị > 110,7 MB (cao nhất từng đo ở `u23`): người dùng chấp nhận dựa trên mức khoảng 109 MB. Từ 109,2 tới 110,7 thì chỉ ghi vào báo cáo.

## File đã sửa
- `plan/erd_gpui_trial.md`: Quyết định 5, U23 (kết quả, bước 14, 15, xong khi), checklist M3, tiêu chí RAM của branch.
- `plan.md`: trạng thái, Q33.
- `plan/history.md`: một dòng.
