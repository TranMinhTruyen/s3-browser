# rust-ui — SP-23/erd_gpui_trial — U11 b6c (thử đo), 6d — 2026-12-29

- Trạng thái: 6c XONG (PresentMon thấy cả hai bên); 6d BLOCKED (màn hình máy này 120 Hz, plan yêu cầu 60 Hz)
- Phản hồi log: 32-rust-ui.md

## Thiết kế
Chỉ sửa tên cột CSV trong `Get-Intervals` (`measure-smooth.ps1`); không thêm hàm, không đổi luật lọc.

## Máy
- Intel Core Ultra 7 155H, Intel Graphics + RTX 500 Ada; 3072x1920 ở 120 Hz; cắm điện, power plan Ultimate Performance.
- Build lại cả hai bên: `tools:erd-gpui-trial` và `windows:build EXTRA_TAGS=devtools OUT_DIR=build/bin/bench` (exe `bench` cũ từ 25/11), đều exit 0, không đổi file được git theo dõi.

## Lần thử 6c (zoom 1, pan, 2000 bảng, 1 lần)
- Lệnh: `measure-smooth.ps1 -PresentMon out/tools/PresentMon-2.6.1-x64.exe -Runs 1 -Zooms 1 -Scenarios pan`.
- Lần đầu exit 1: `CSV thiếu cột CPUStartQPCTime`. Tên cột thật của PresentMon 2.6.1 với `--qpc_time_ms` là `CPUStartQPCTimeInMs`. Cũng không có cột `DisplayedTime`, đã bỏ điều kiện thừa đó.
- Sau sửa, tính lại bằng `-Analyze` từ đúng dữ liệu vừa đo (`out/smooth/20261229-212309/`), không đo lại.
- Tự kiểm CSV viết tay (16,7; 33,3; 50,1; `NA`; 16,7): 3 khung lỡ, chậm nhất 50,1. Đạt.

PresentMon thấy khung của cả hai bên (`ProcessName` là `<unknown>` vì không chạy quyền admin, lọc theo PID nên không ảnh hưởng):

| Bên | Dòng trong khoảng đo | `NA` | `PresentMode` | SwapChain |
|---|---|---|---|---|
| Bản thử | 599 | 30 | Composed: Flip | 1 |
| React (process con WebView2) | 599 | 3 | Hardware Composed: Independent Flip (559), Composed: Flip (40) | 1 |

Lần đo hợp lệ: cùng `center` (`订单_245`), `view` 1221,3x1090,7 và 1221,2x1090,7, zoom 1, 5 bảng trong khung nhìn.

Số của lần thử, **ở 120 Hz, 1 lần, không dùng để chấm**:

| Bên | Khung tính | Lỡ (luật 60 Hz) | Trung bình | Chậm nhất | `drawMs` dài nhất |
|---|---|---|---|---|---|
| Bản thử | 568 | 1 | 9,0 | 25,0 | 13,5 |
| React | 595 | 1 | 8,4 | 33,4 | |

Trace bản thử: `drawMs` trung vị 7,5, p95 9,4; 82/601 khung > 8,3 ms.

## 6d
Không đo, không sửa `REPORT.md`. Lý do: plan ghi "màn hình 60 Hz"; Quyết định 13 (khung lỡ > 25 ms, nhịp 16,67) dựa trên 60 Hz. Ở 120 Hz trung bình không còn chạm trần 16,7 nên điều kiện (b) thành phép so thật, khung lỡ một nhịp 120 Hz (16,7 ms) không bị đếm. Không tự đổi tần số màn hình.

## Kết quả kiểm
`s3b-check verify --only ui`: ĐẠT (fmt, clippy, test PASS).

## Báo cho planner
1. Máy đo đang 120 Hz, plan yêu cầu 60 Hz. Cần người dùng chọn trước khi làm 6d:
   - (Recommended) Người dùng đặt màn hình 60 Hz (Settings > System > Display > Advanced display), đo 6d đúng plan, đo xong đặt lại.
   - Đo ở 120 Hz; planner viết lại ngưỡng khung lỡ (nhịp 8,33 ms) và điều kiện trung bình, sửa `measure-smooth.ps1`.
2. Cột CSV: `CPUStartQPCTimeInMs`, plan ghi `CPUStartTime`.
3. 6d chạy khoảng 45 phút máy (60 lượt, mỗi lượt PresentMon 40 giây cộng chờ), không được che cửa sổ hay dùng máy.
