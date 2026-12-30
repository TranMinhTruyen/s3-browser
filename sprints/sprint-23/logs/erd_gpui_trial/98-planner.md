# 98 — planner — erd_gpui_trial
- Trạng thái: CHỜ TRẢ LỜI (Q32)
- Phản hồi: `97-rust-ui.md` (đỉnh RAM `zoom-through` và cổng 2; p95 bench `drag` của U23)

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| Q32 | orchestrator | Hỏi người dùng theo mục "Cần hỏi người dùng", rồi gọi lại planner kèm câu trả lời |

Trong lúc chờ: người dùng vẫn thử chuột được trên exe `u23`. Chưa giao việc sửa code U23 hay viết thêm test cho phần canvas, vì phương án C bỏ phần đó.

## Quyết định
**Bench `drag`: chấp nhận, vẫn ghi KHÔNG ĐẠT so với mốc cũ.**
- Mốc `u22` 17,10 / 20,37 ms; cùng exe đó đo lại hôm nay ra 28,48 / 39,18 ms. Mốc cũ không cùng điều kiện nên không dùng để kết luận được.
- Đo xen kẽ 5 cặp (`out/u23/bench-drag-ab.csv`): `u23` thấp hơn `u22` ở cả 5 cặp, cả avg lẫn p95; trung vị 21,63 / 35,48 so 28,30 / 39,88 ms.
- Độ mượt với người dùng chấm ở 8c của U11, không ở bench này.

**Đỉnh RAM `zoom-through`: không tự quyết.**
- Tăng có thật: `u23` 107,0–110,4 MB ở 6 lần, `u22` 102,8–105,1 MB ở 6 lần, hai khoảng không chồng nhau.
- Chỉ là đỉnh lúc đang lăn: 5 s sau khi dừng, `u23` 93,6, `u22` 94,8 MB. Đứng yên và khi kéo, `u23` thấp hơn.
- Chưa biết nguyên nhân, chưa có dữ kiện để nói sửa được hay không.
- Q3 chốt ngưỡng 50% nhưng không nói tính cả đỉnh hay chỉ lúc đứng yên. `REPORT.md` đang chấm ĐẠT theo số đứng yên.
- Mọi phương án đều đánh đổi RAM hoặc công sức, và người dùng đã nói muốn càng ít RAM càng tốt.

## Cần hỏi người dùng
### Poll 1
1. Q32 — header: `RAM khi zoom`
   - Câu hỏi: Bản ERD Rust với 2000 bảng vừa được đổi cách vẽ bảng thu nhỏ để giảm RAM. Lúc xem vừa khung giảm từ 89,3 còn 85,9 MB, đỉnh khi kéo nền từ 100,1 còn 96,0 MB. Nhưng trong lúc lăn chuột phóng to rồi thu nhỏ, đỉnh tăng từ 104,6 lên 109,8 MB, vượt 0,6 MB so với mức 109,2 MB (50% phần RAM tăng thêm của ERD hiện tại); dừng lăn 5 giây thì còn 93,6 MB. Chưa rõ nguyên nhân. Bạn muốn xử lý thế nào?
   - Chấp nhận, giữ cách mới (Recommended): RAM thấp hơn ở mọi lúc khác; mức 50% chỉ chấm lúc đứng yên, báo cáo ghi rõ đỉnh khi zoom vượt 0,6 MB; đi tiếp ngay.
   - Tìm nguyên nhân trước: thêm một lượt điều tra, sửa được thì sửa và đo lại; chưa chắc giảm được, các việc sau của ERD Rust phải chờ.
   - Quay về cách vẽ cũ: đỉnh khi zoom về 104,6 MB, nhưng vừa khung lên lại 89,3 MB và đỉnh khi kéo nền lên lại 100,1 MB.

Khi có câu trả lời, planner cập nhật:
- Chấp nhận: đóng U23, ghi vào Quyết định 5 là cổng 2 chấm lúc đứng yên, bỏ dòng chờ Q32.
- Tìm nguyên nhân: trả `CẦN ĐIỀU TRA` về đỉnh `zoom-through` của `u23` so với `u22`, rồi mới viết bước sửa.
- Quay về: thêm bước bỏ nhánh canvas và test U23, thêm việc sửa `REPORT.md`.

## File đã sửa
- `plan/erd_gpui_trial.md`: U23 (kết quả đã nhận), tiêu chí RAM của branch.
- `plan/history.md`: một dòng.
- `plan.md` chưa có Q32 vì lượt này chỉ được sửa plan của branch.
