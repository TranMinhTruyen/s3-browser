# 102 — planner — erd_gpui_trial
- Trạng thái: CHỜ TRẢ LỜI (Q33)
- Phản hồi: `101-rust-ui.md`, ba mục "Báo cho planner"

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| Q33 | orchestrator | Hỏi người dùng theo "Cần hỏi người dùng", rồi gọi lại planner kèm câu trả lời |

Trong lúc chờ: không sửa code U23, không đo lại, không sửa `REPORT.md`. Nên để người dùng thử chuột (a), (b), (d) sau Q33, vì phương án "Quay về cách vẽ cũ" bỏ phần vẽ này.

## Trả lời ba mục
1. **Đỉnh khi zoom: hỏi người dùng (Q33).** U23 đã bị trả về hai lần, chưa rõ nguyên nhân, và mọi phương án đều đánh đổi.
   - Lần 1 (log 97): đỉnh 109,8 MB, `u22` 104,6.
   - Lần 2 (log 101): dựng tên bảng lúc vẽ (bản A), đỉnh trung vị 109,1 MB, `u23` đo xen kẽ 109,6, `u22` 105,4. A chỉ thấp hơn `u23` ở 3 trên 5 vòng, nên chưa chứng minh được A làm giảm đỉnh. Bỏ hẳn chữ trên card cũng không giảm ổn định (3 trên 5 cặp).
   - Gộp 11 lần đo A (vòng 1–11): 107,7–109,4 MB, trung vị 108,8; 10 lần không quá 109,2. Mỗi mẫu cách nhau khoảng 200 ms nên đỉnh thật có thể cao hơn số đo.
   - Bước 11 vẫn ghi KHÔNG ĐẠT: không đổi điều kiện sau khi đã có số.
2. **Giữ A: đúng, tính theo trung vị.** Bước 10 định nghĩa mỗi số là trung vị 5 vòng. Đỉnh của cùng một exe dao động tới 2,9 MB giữa các vòng, nên so mức 0,5 MB trên từng vòng không có nghĩa. Đã đối chiếu `ram-series.csv`: `fit` của A thấp hơn ở cả 5 vòng, đỉnh `pan` 95,7 so 96,4, đỉnh `zoom-through` 109,1 so 109,6. Bước 13 đã ghi rõ "trung vị 5 vòng".
3. **`REPORT.md`: giữ nguyên cho tới Q33.** Bảng RAM và dòng cổng 2 đang là số của bản chưa có A, khác exe hiện tại, nên phải cập nhật. Số cần đo tuỳ câu trả lời, nên làm một lần sau Q33.

## Cần hỏi người dùng
### Poll 1
1. Q33 — header: `RAM khi zoom`
   - Câu hỏi: Đã tìm nguyên nhân RAM tăng khi lăn chuột phóng to, thu nhỏ ở ERD Rust (2000 bảng) nhưng chưa ra. Đã loại được phần chữ tên bảng; còn lại là cách vẽ mới hoặc lúc chuyển giữa bảng có cột và bảng thu nhỏ. Bản hiện tại có đỉnh khi zoom khoảng 109 MB (11 lần đo: 107,7–109,4), sát mức 109,2 MB (50% phần RAM tăng thêm của ERD hiện tại), 1 lần vượt; cách vẽ cũ khoảng 105 MB. Dừng lăn 5 giây còn khoảng 93 MB. Xem vừa khung còn 84,3 MB, cách vẽ cũ 89,3 MB. Bạn muốn xử lý thế nào?
   - Chấp nhận, giữ cách mới (Recommended): RAM thấp hơn khi đứng yên và khi kéo nền; mức 50% chấm lúc đứng yên, báo cáo ghi rõ đỉnh khi zoom sát mức và có lần vượt; đo lại số cuối cho báo cáo rồi đi tiếp.
   - Tìm nguyên nhân tiếp: thêm một lượt thử tách cách vẽ và lúc chuyển đổi; chưa chắc giảm được, các việc sau của ERD Rust phải chờ.
   - Quay về cách vẽ cũ: đỉnh khi zoom về khoảng 105 MB, nhưng xem vừa khung lên lại khoảng 89 MB và đỉnh khi kéo nền lên lại khoảng 100 MB.

Khi có câu trả lời, planner cập nhật:
- Chấp nhận: ghi vào Quyết định 5 là cổng 2 chấm lúc đứng yên; giao `rust-ui` đo `measure-ram.ps1 -Label u23a -Zooms 0.5,1`, thêm cột `u23a` và sửa dòng cổng 2; đóng U23.
- Tìm tiếp: trả `CẦN ĐIỀU TRA` về phần `canvas`, quad và lúc đổi nhánh khi thu nhỏ, kèm `zoom-series.csv`.
- Quay về: thêm bước bỏ nhánh canvas và test U23, đo lại, sửa `REPORT.md`.

## File đã sửa
- `plan/erd_gpui_trial.md`: U23 (kết quả đã nhận, bước 13, xong khi), tiêu chí RAM của branch.
- `plan.md`: trạng thái, Q33; bỏ một câu trùng ở mục 3 và một cụm ở rủi ro 4 để giữ trần 12 KB.
- `plan/history.md`: một dòng.
