# 152 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: người dùng chốt không mở gallery, ERD liên tục; sửa xong hết U25–U27 rồi mới mở một đợt

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | U25: case b0, b1, RG-U25-01, RG-U25-02. Chỉ test, không mở app |
| 2 | rust-ui | U25. Việc đầu tiên, trước khi sửa `gt/src/`: build release và chép hai exe của bản `u24` (`kinh.md` §Đóng task). Thiếu bước này thì đợt cuối không tách được phần của U24 với U25 |
| 3 | rust-tester, rust-ui | U26, rồi U27 bước 1–5, 7. Không mở app |
| 4 | rust-ui | U28: bước 1 theo `dot-cuoi.md`, rồi bước 2–6. Đây là lần mở app đầu tiên |

## Quyết định
- Đợt cuối nằm ở U28 bước 1, chi tiết ở file mới `plan/erd_gpui_trial/dot-cuoi.md`: A so với trước khi có kính, B thử tay, C RAM và CPU, rồi tìm task gây ra và xử lý.
- Gom hết điểm không đạt, sửa một lượt khi app đóng, chỉ mở lại cho phần bị ảnh hưởng.
- Tìm task gây vượt: mỗi task chép exe gallery và ERD của mình vào `gt/out/glass/`; chỉ đo lại điểm không đạt trên từng bản theo thứ tự, bản đầu tiên không đạt là task gây ra.
- `gallery.ps1` thêm `-Exe` và đo CPU cùng lần mở với RAM, để bớt số lần mở (U25 bước 0d).
- Ngưỡng, luật dừng để hỏi và thứ tự a → b → c của U27 bước 9 giữ nguyên, chỉ dời sang đợt cuối.

## Chưa kiểm
- Bản release hiện có trong `target/` có đúng là bản của log 150 không: vì vậy U25 bước 0 build lại trước khi chép.
- `gallery.ps1` với `-Exe`, `cpuPct` chỉ chạy thật ở đợt cuối; trước đó chỉ kiểm phần báo lỗi tham số.
- Lỗi vẽ hay lỗi RAM của U25 chỉ lộ sau khi U26, U27 đã xong, nên có thể phải sửa lại nhiều task.
