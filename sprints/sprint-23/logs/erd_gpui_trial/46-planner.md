# planner — SP-23/erd_gpui_trial — U11, đổi mức mượt sang 60 Hz (Q29) — 2026-12-30

- Trạng thái: SẴN SÀNG
- Yêu cầu: sửa mọi chỗ trong plan còn theo mức 120 Hz / 8,3 ms theo Q29; đo so với React trước, vòng sửa 2 chỉ khi không đạt
- Đã đọc: `44-rust-ui.md`, `45-planner.md`, `gt/scripts/measure-smooth.ps1`, `gt/scripts/README.md`, `gt/REPORT.md` §3

## Căn cứ
- Log 44, bản sau vòng 1, `drawMs` dài nhất từng ô: 12,2 / 12,0 / 12,6 (zoom 0,1) và 7,6 / 9,6 / 5,6 (zoom 1) ms. Theo ngưỡng 16,7 thì cả sáu ô đã qua 8a. Còn thiếu số so với React.
- Vòng 2 chỉ rút ngắn `drawMs`. `drawMs` đã nằm trong một nhịp 60 Hz, nên chưa có căn cứ để làm vòng này.
- Script chấm theo 120 Hz viết cứng (nhịp, ngưỡng `drawMs`, kiểm tần số màn hình), phải sửa trước khi đo.

Kiểm trên máy đang chạy (chỉ đọc):
- Màn hình đang ở 60 Hz. CPU, GPU, độ phân giải khác máy ghi ở log 35, 37. Log 44 không rõ đo ở máy nào, nên 8b phải đo lại `drawMs` ở đây.
- `gt/out/tools/` chỉ có `PresentMon.exe`, không có `PresentMon-2.6.1-x64.exe`.
- Lần chạy PresentMon gần nhất ở máy này báo `failed to start trace session: access denied`. Phiên hiện tại không có quyền admin, không thuộc nhóm "Performance Log Users".
- Exe bản thử cũ hơn commit của vòng 1, phải build lại.

## Quyết định
| Việc | Chọn | Lý do |
|---|---|---|
| Ngưỡng | nhịp 16,67 ms; khung lỡ tính từ 25 ms; `drawMs` dài nhất ≤ 16,7 | cùng công thức cũ (1,5 nhịp, vẽ xong trong một nhịp), chỉ đổi tần số |
| So với React | giữ: khung lỡ ít hơn (React 0 thì bản thử 0), trung bình ≤ React | Q29 vẫn giữ việc so |
| 8a | coi là qua, không đo lại | đủ theo số log 44; 8b có đo `drawMs` |
| Ô không đạt ở 8b | đo lại riêng ô đó 3 lần, chấm theo bộ 3 lần | 8b chỉ đo một lần, một khung lỡ do nhiễu đủ làm rớt ô |
| Vòng 2, case U11 b8 v2, RG-U11-03 | hoãn, giữ nguyên nội dung | chỉ mở khi khung lỡ đi cùng `drawMs` dài |
| Kiểm bản sửa script | dữ liệu viết tay ở `gt/out/selftest-60/` | dữ liệu đo cũ ở 120 Hz và không có trên máy này |

## Rủi ro
- React ở 60 Hz có thể không lỡ khung nào ở một số ô; khi đó bản thử cũng phải là 0 mới đạt. Chưa có số ở 60 Hz.
- 8b bị `BLOCKED` tới khi tài khoản có quyền chạy PresentMon.

## Lệnh đã chạy
- `wc -c`, `ls`, `git status`, `git diff --stat`, `git log`, grep trên file sprint; đọc tần số màn hình, tên CPU, GPU, quyền của phiên. Không build, không chạy test, không đo.

## Cần xử lý
- orchestrator: nhờ người dùng làm trước 8b: thêm tài khoản Windows vào nhóm "Performance Log Users" rồi đăng xuất, đăng nhập lại; giữ màn hình 60 Hz cố định; cắm điện; đóng S3Browser và S3Browser-dev; không dùng máy khoảng 10 phút. Kiểm lại đường dẫn PresentMon: file `-2.6.1-x64` không có trên máy này.
- rust-ui: U11 6c "Sửa script theo 60 Hz" và tự kiểm (làm được ngay), rồi build lại hai bên, chạy 8b. 8b đạt sáu ô → hẹn người dùng cho 8c (45–65 phút).
- rust-tester: không có việc ở lượt này; không viết test vòng 2.
- Không có câu hỏi cho người dùng.
