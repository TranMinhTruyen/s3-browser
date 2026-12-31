# 121 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: Q35 (người dùng chốt, thay Q30)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-ui | Chỉ sửa chữ: thêm đoạn "Còn nợ, chưa đạt" vào `tools/erd-gpui-trial/REPORT.md`, nguyên văn ở §Thứ tự chạy mục 6. Không sửa code, không đo |
| 2 | verifier, rồi reviewer | Sau việc 1. Chưa đo 8b, 8c ghi `CHƯA ĐO`, không trả lại branch vì nó |
| 3 | orchestrator | Nêu việc nợ trong `report.md` và mô tả PR |

## Quyết định
- Q35: review và ship trước, số đo bổ sung sau. Mục tiêu "Mượt hơn React" (60 Hz, Q29) giữ nguyên ngưỡng, ghi là chưa đạt, không chặn ship.
- `REPORT.md` hiện có bảng 120 Hz với 6/6 ô KHÔNG ĐẠT nhưng không nói đó là số trước khi sửa vòng 1 và còn phép đo chưa làm, nên cần đoạn ghi nợ.

## File đã sửa
- `plan/erd_gpui_trial.md`: câu trả lời liên quan, §Thứ tự chạy mục 3 và 6, Quyết định 13, U11 bước 8 (dòng mở đầu, 8c), tiêu chí U11, checklist verifier, checklist review, tiêu chí branch.
- `plan.md`: ngày, Q30, Q35 (mới), gộp dòng Q26 và Q28 để giữ trần, rủi ro 9, tiêu chí R1.
- `plan/history.md`: một dòng.
- Tôi chỉ sửa plan và log, không build hay chạy test.
