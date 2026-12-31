# Bài đo người dùng làm sau — SP-23/erd_gpui_trial

- Phần chung của `plan/erd_gpui_trial.md`.

## Bài đo người dùng làm sau
Mục này đọc riêng được. "Bản thử" là sơ đồ ERD viết bằng GPUI, "React" là sơ đồ ERD đang có trong app. Mọi lệnh gõ trong PowerShell, đứng ở **thư mục gốc repo**.

| Bài | Đo gì | Ai làm | Thời gian | Điều kiện |
|---|---|---|---|---|
| 1 (mã 8b) | Độ mượt, đo nhanh 1 lần mỗi ô | Người dùng chạy; agent chép số vào báo cáo | khoảng 9 phút | Làm xong phần Chuẩn bị |
| 2 (mã 8c) | Độ mượt, chấm cuối 5 lần mỗi ô | Người dùng chạy; agent cập nhật `REPORT.md` | 45–65 phút | Bài 1 đạt đủ sáu ô |
| 3 (cổng 3) | Bộ gõ, chữ, DPI, minimap | Chỉ người dùng (phải gõ và nhìn tận mắt) | ước chừng 15–20 phút | Không cần Docker, PresentMon hay 60 Hz |

Bài 1 và 2 không chặn ship (đã chốt: ship trước, đo sau). Trước khi có số của bài 2, không nơi nào được ghi ERD GPUI mượt hơn React.

### Chuẩn bị cho bài 1 và 2
Cả hai bài làm trên cùng máy, cùng bản build. Đổi máy, hay code đổi sau bài 1, thì build và làm lại từ bài 1.

1. **Quyền đo**, chọn một cách:
   - Mở PowerShell bằng "Run as administrator" rồi chạy mọi lệnh trong đó.
   - Hoặc, trong PowerShell quyền admin, chạy lệnh dưới (thay `<tài khoản>` bằng tên tài khoản Windows), rồi **đăng xuất và đăng nhập lại**:
     ```powershell
     net localgroup "Performance Log Users" "<tài khoản>" /add
     ```
2. **Màn hình 60 Hz**: Settings > System > Display > Advanced display, chọn 60 Hz cố định, không chọn "Dynamic". Có nhiều màn hình thì mọi màn hình phải ở 60 Hz, hoặc rút bớt. Nhớ tần số cũ để trả lại.
3. **Máy**: cắm điện; tắt trình bảo vệ màn hình và tự khoá máy; đóng việc nặng (build, video, container Docker không liên quan).
4. **PresentMon** bản console 2.6.1 x64, đặt đúng ở `tools/erd-gpui-trial/out/tools/PresentMon.exe`. Máy đã dùng ở sprint này có sẵn file. Máy khác thì tải ở https://github.com/GameTechDev/PresentMon/releases và đổi tên file. Lệnh kiểm phải in `PresentMon 2.6.1` ở dòng đầu:
   ```powershell
   tools\erd-gpui-trial\out\tools\PresentMon.exe --help
   ```
5. **Playwright** của `docs/`: phải có thư mục `docs/node_modules/playwright`. Thiếu thì nhờ agent cài.
6. **Database thử**: mở Docker Desktop, rồi chạy:
   ```powershell
   tools\s3b-check\target\release\s3b-check.exe env up --profile db
   ```
7. **Đóng** mọi cửa sổ S3Browser, S3Browser-dev và ERD Rust, rồi **build cả hai bên**, kể cả khi exe đã có. Build sạch bản thử từng mất khoảng 6 phút; bản React chưa đo thời gian.
   ```powershell
   Push-Location tools/erd-gpui-trial
   cargo build --release --locked --features measure --target x86_64-pc-windows-msvc
   Pop-Location
   go tool wails3 task windows:build EXTRA_TAGS=devtools OUT_DIR=build/bin/bench
   ```

Script chạy app với thư mục dữ liệu tạm nên không đụng kết nối và cài đặt thật.

### Bài 1: đo nhanh (8b)
- **Mục đích**: biết sớm bản hiện tại có mượt hơn React không, trước khi bỏ một giờ cho bài 2. Lần đo cũ ở 120 Hz, trước khi sửa, không đạt cả sáu ô.
- **Chạy**:
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File tools/erd-gpui-trial/scripts/measure-smooth.ps1 -Runs 1
  ```
- **Trong lúc đo**: không dùng chuột, bàn phím; không che, thu nhỏ hay chuyển cửa sổ. Cửa sổ tự mở và đóng nhiều lần là đúng.
- **Ngưỡng đạt**: sáu ô là zoom 0,1 và 1, mỗi zoom có `pan`, `zoom`, `drag`, với 2000 bảng. Script tự chấm ở cột `verdict` trên dòng của bản thử. Một ô `ĐẠT` khi đủ cả ba:
  1. Tổng khung hình lỡ ít hơn React; React bằng 0 thì bản thử cũng phải bằng 0.
  2. Thời gian trung bình một khung không lớn hơn React.
  3. `drawMs` dài nhất của bản thử, làm tròn 0,1, không quá 16,7 ms.
- **Kết quả nằm ở** `tools/erd-gpui-trial/out/smooth/<ngày-giờ>/`: `summary.csv` là bảng chấm, `runs.csv` là từng lần. Thư mục này không commit, đừng xoá.
- **Đạt cả sáu ô** → làm bài 2.
- **Có ô không đạt** → đo lại **một lần**, chỉ ô đó, cùng buổi, với 3 lần. Ví dụ ô zoom 0,1 `pan`:
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File tools/erd-gpui-trial/scripts/measure-smooth.ps1 -Runs 3 -Zooms 0.1 -Scenarios pan
  ```
  Chấm theo bộ 3 lần, giữ cả hai bộ. Vẫn không đạt → dừng, không làm bài 2, báo agent.

### Bài 2: chấm cuối (8c)
- **Mục đích**: lấy số chính thức cho mục tiêu "Mượt hơn React".
- **Chuẩn bị**: như bài 1, không build lại.
- **Chạy** (mặc định 5 lần, đủ sáu ô):
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File tools/erd-gpui-trial/scripts/measure-smooth.ps1
  ```
- **Trong lúc đo, ngưỡng đạt, nơi có kết quả**: như bài 1, chấm trên cả 5 lần.
- **Không đo lại để lấy số đẹp hơn.** Chỉ khi có một lần lệch hẳn các lần còn lại: đo lại ô đó đủ 5 lần cả hai bên bằng `-Runs 5 -Zooms <zoom> -Scenarios <kịch bản>`, giữ cả hai bộ và báo agent.
- **Sau đó** agent thay bảng ở `tools/erd-gpui-trial/REPORT.md` §3 "Mượt hơn React". Đạt cả sáu ô thì bỏ đoạn "Còn nợ, chưa đạt"; còn ô không đạt thì đoạn đó ghi tên các ô ấy.

### Bài 3: kiểm tay chữ, bộ gõ, DPI (cổng 3)
- **Mục đích**: cổng 3 đang `chờ người dùng`, agent không tự kiểm được.
- **Chuẩn bị**: đóng cửa sổ ERD Rust; cài sẵn bộ gõ tiếng Việt và tiếng Nhật.
- **Chạy** (lệnh đầu build bản thường, không phải bản đo):
  ```powershell
  go tool wails3 task tools:erd-gpui-trial
  build\bin\erd-gpui-trial.exe --tables 200
  ```

| Bước | Đạt khi |
|---|---|
| Gõ tiếng Việt, rồi tiếng Nhật bằng bộ gõ trong ô tìm kiếm | Chữ đang ghép hiện đúng, chốt chữ không mất hay lặp ký tự |
| Dán chữ Việt, Nhật, Trung, Nga, Đức vào ô tìm kiếm | Không có ô vuông, không mất dấu, không bị cắt |
| Đổi Settings > System > Display > Scale thành 100%, 125%, 150%; mỗi mức mở lại bản thử | Chữ rõ, không tràn khung, bấm trúng nút |
| Kéo cửa sổ giữa hai màn hình khác scale (không có thì ghi "không có máy") | Nội dung đổi cỡ theo, không vỡ, vẫn bấm trúng |
| Gõ chữ vào ô tìm kiếm, rê chuột vào nút xoá, rồi bấm | Hiện tooltip "Clear"; sau khi bấm ô trống, danh sách hiện lại đủ |
| Kéo trên minimap | Vùng đang xem đi theo chuột |
| Lăn chuột trên minimap | Ghi lại điều nhìn thấy; chưa có hành vi chốt trước |

- **Kết quả ghi ở** bảng trong `tools/erd-gpui-trial/REPORT.md` §9 "Người dùng kiểm tay", hoặc nhắn agent ghi hộ. Bước hỏng thì kèm ảnh, mức scale và theme.

### Sau khi đo xong
1. Trả màn hình về tần số và scale cũ.
2. Đóng cửa sổ ERD Rust, chạy `go tool wails3 task tools:erd-gpui-trial` để exe cạnh app là bản thường.
3. Không dùng database thử nữa: `tools\s3b-check\target\release\s3b-check.exe env down --profile db`.
4. Báo agent: "đã đo bài <số>", tên thư mục `<ngày-giờ>`, và có thấy dòng "Không giữ được màn hình sáng" hay thư mục `invalid/` không.

**Phần của agent** (người dùng không cần làm): ghi vào log máy đo (CPU, GPU, độ phân giải, Hz), bản PresentMon, `PresentMode` và số dòng `NA`; cập nhật `REPORT.md`; phân tích ô không đạt theo U11 bước 8b; đưa planner quyết định có sửa tiếp không. Nếu không muốn tự chạy, người dùng chỉ làm bước 1–3 của phần Chuẩn bị rồi giao agent bài 1, 2. Khi chọn cách "Run as administrator" thì phải tự chạy script, trừ khi agent cũng được mở từ terminal đó.

### Lỗi thường gặp
| Thấy | Cách xử lý |
|---|---|
| `BLOCKED` vì bị từ chối quyền (`access denied`) | Làm lại bước 1 phần Chuẩn bị; hay quên nhất là đăng xuất rồi đăng nhập lại |
| `BLOCKED` vì thiếu PresentMon | Bước 4: đúng tên và đúng thư mục |
| `BLOCKED` vì màn hình không ở 60 Hz | Bước 2, kiểm cả màn hình thứ hai |
| `BLOCKED` vì có S3Browser, S3Browser-dev hay `erd-gpui-trial` đang chạy | Đóng cửa sổ đó rồi chạy lại; script không tự tắt app của bạn |
| `BLOCKED` vì đo lại vẫn không hợp lệ, hoặc `KHÔNG CHẤM` | Cửa sổ bị che, màn hình tắt hay máy bị khoá. Bỏ nguyên nhân rồi chạy lại ô đó |
| `Chưa build: ...` | Bước 7 |
| `Lần đo không hợp lệ, Báo cho planner`, hoặc `bước ... lỗi` | Giữ nguyên thư mục kết quả, chép thông báo cho agent; lỗi bên React có ảnh `tools/erd-gpui-trial/out/react-error.png` |
| `erd-gpui-trial.exe is in use` khi build | Đóng cửa sổ ERD Rust rồi build lại |

- Không so số giữa hai máy, hay giữa 60 Hz và 120 Hz.
- Không chạy `-Analyze` trên thư mục kết quả gốc vì nó ghi đè `runs.csv`, `summary.csv`; cần thì chép thư mục ra rồi chạy trên bản chép.

**Không còn nợ**: RAM của ERD đã đo xong (cổng 2). Bảng cổng 1 đã chấm, không phải đo lại.
