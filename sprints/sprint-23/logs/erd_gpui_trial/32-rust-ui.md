# rust-ui — SP-23/erd_gpui_trial — U11 b6c (cài PresentMon console) — 2026-12-29

- Trạng thái: cài XONG; lần "thử một lần" của 6c và 6d: BLOCKED (PresentMon bị từ chối quyền)
- Yêu cầu: người dùng bảo cài console GameTechDev/PresentMon (trong hội thoại). Không đo chấm điểm 6d, không sửa code.

## Thiết kế
Không viết code.

## Cài đặt
- Nguồn: trang Releases `GameTechDev/PresentMon`, bản v2.6.1, asset `PresentMon-2.6.1-x64.exe` (console). Không tải MSI, không cài service hay giao diện.
- Đích: `tools/erd-gpui-trial/out/tools/PresentMon.exe` (thư mục mới, chỉ có file này), 980320 byte.
- SHA-256 `809c339627136cb618b1c702a330045614d90bed42a9a4c74f0d817d8142845a`, khớp digest của asset.
- `Get-AuthenticodeSignature`: Valid, `CN=Intel Corporation`.
- `git check-ignore`: khớp `tools/erd-gpui-trial/.gitignore` (`/out/`); `git status` không hiện.
- Máy đã có sẵn `PresentMonService.exe` chạy dạng service (không phải do lượt này cài); không đụng.

## Thử chức năng
- Terminal không có quyền admin, tài khoản không thuộc nhóm "Performance Log Users" (S-1-5-32-559).
- Ghi thử 4 giây (`--session_name erd-smooth ...`): exit 6, `failed to start trace session: access denied`.
- `measure-smooth.ps1 -TrialOnly -Runs 1 -Zooms 1 -Scenarios pan`: exit 2, `BLOCKED` đúng thông báo, dừng trước khi mở bản thử. Còn lại thư mục `out/smooth/20261229-182807/` chỉ có 2 file log.
- Chưa biết PresentMon có thấy khung của `erd-gpui-trial` và WebView2 hay không; tên cột CSV của v2.6.1 cũng chưa kiểm trên dữ liệu thật.
- Không mở app hay bản thử nào; không còn process `PresentMon.exe` sau khi thử.

## Cần người dùng làm (không tự làm)
PowerShell quyền admin, rồi đăng xuất và đăng nhập lại:

```powershell
Add-LocalGroupMember -SID 'S-1-5-32-559' -Member '<kết quả lệnh whoami>'
```

Cách khác: chạy `measure-smooth.ps1` từ PowerShell quyền admin (khi đó app và bản thử cũng chạy quyền admin).
