# U11: đo độ mượt (bước 6, 7) — SP-23/erd_gpui_trial

- Phần của [U11.md](U11.md). 8a, 8b, 8c: [U11-buoc8.md](U11-buoc8.md).

## Bước 6
     XONG (log 29): **6a**.

     XONG (log 37, 41): **6b**.

     XONG (log 30–47). **6c. `gt/scripts/measure-smooth.ps1`** (tạo), tham số `-PresentMon` (mặc định `gt/out/tools/PresentMon.exe`), `-Runs` (mặc định 5), `-Zooms`, `-Scenarios`, `-Tables` (mặc định 2000), `-TrialOnly`, `-Analyze <thư mục>`:
     - Trước khi đo: không có PresentMon → `BLOCKED`, "Cần hỏi người dùng": tải bản console từ trang Releases của `GameTechDev/PresentMon`, đặt vào đường dẫn trên. Bị từ chối quyền → `BLOCKED`: chạy lại từ terminal quyền admin, hay thêm tài khoản vào nhóm "Performance Log Users" rồi đăng nhập lại. Có `S3Browser.exe`, `S3Browser-dev.exe` hay `erd-gpui-trial.exe` không do script mở → `BLOCKED`, không tự tắt.
     - Mỗi lần chạy: mở PresentMon với `--session_name erd-smooth --stop_existing_session --qpc_time_ms --no_console_stats --timed 40 --terminate_after_timed --output_file <csv>`, chờ 2 giây, chạy bench, chờ PresentMon tự thoát. Bench xong sau khi PresentMon đã dừng → lần đó không hợp lệ. Trong từng lần: bản thử (`--positions --frames`) rồi React, cùng ô.
     - Đổi `CPUStartQPCTimeInMs` (tên cột của PresentMon 2.6.1 khi có `--qpc_time_ms`) sang epoch bằng một cặp `Stopwatch.GetTimestamp()`, `DateTime.UtcNow` lấy ngay trước bench. Thiếu cột `CPUStartQPCTimeInMs`, `MsBetweenDisplayChange`, `ProcessID`, `SwapChainAddress` → dừng, in tên cột thiếu.
     - Phân tích, cùng luật hai bên: chỉ lấy dòng của process (bản thử: PID đã mở; React: cây process của app theo `Get-Tree`), của `SwapChainAddress` nhiều dòng nhất trong `[beginMs, endMs]`; bỏ dòng không hiển thị (`NA`), bỏ dòng đầu; khoảng cách khung = `MsBetweenDisplayChange`.
     - Lần đo hợp lệ khi: `view` hai bên lệch ≤ 1 px, cùng `center`, cùng zoom, `visibleTables` lệch ≤ max(1; 2%). Không hợp lệ → dừng, "Báo cho planner" kèm hai bộ số.
     - Giữ CSV, trace, JSON của mọi lần ở `gt/out/smooth/`; `-Analyze` tính lại toàn bộ bảng từ đó mà không mở gì.
     - XONG (log 47): **Sửa script theo 60 Hz (Q29), làm trước 8b** (rust-ui). Luật lọc, luật `NA` giữ nguyên.
     - XONG (log 47): `gt/scripts/README.md` §So độ mượt: màn hình phải ở 60 Hz (cả dòng `BLOCKED`); khung lỡ: > 25 ms tính `round(khoảng / 16,67) - 1`.
     - `-Analyze` ghi đè `runs.csv`, `summary.csv` của thư mục được phân tích: không chạy trên dữ liệu gốc của các lần đo ở 120 Hz, chỉ trên bản chép.
     - **Sửa script lần hai (lần đo bị che, giữ màn hình sáng): đã xong, log 39, giữ nguyên.** Trong `measure-smooth.ps1`:
       1. `Get-Intervals` trả thêm tỉ lệ `NA`: số dòng `NA` chia tổng số dòng, tính trên mọi dòng của swap chain được chọn trong khoảng đo, trước khi lọc `NA`. `Measure-Run` thêm hai trường `naPct` (phần trăm, làm tròn 0,1) và `valid` (`naPct` ≤ 50). `runs.csv` và bảng in ra có hai cột này. Lần có toàn `NA` (không còn khoảng nào) → `valid` sai, `missed`, `avgMs`, `maxMs` để trống, không `throw`.
       2. **Luật**: `naPct` > 50 → lần đo không hợp lệ, cùng ngưỡng cho hai bên. `naPct` ≤ 50 thì luôn tính, kể cả khi bản thử cao hơn React: đó là khung bị bỏ thật. Khoảng cách, khung lỡ, trung bình tính như cũ.
       3. `Show-Summary`: ô có lần không hợp lệ ở một bên → in tên từng lần đó (`side`, `zoom`, `scenario`, `run`, `naPct`), `verdict` của ô là `KHÔNG CHẤM: có lần không hợp lệ`. Các ô khác chấm bình thường.
       4. Vòng đo chính: xong một cặp (với `-TrialOnly`: một lần bản thử), một bên không hợp lệ → chuyển mọi file của cặp vào thư mục con `invalid/` của lần đo, đo lại cả cặp đúng một lần với cùng tên. Vẫn không hợp lệ → `Stop-App` nếu script đã mở app, rồi `Stop-Blocked` với lý do: cửa sổ đo bị che hay màn hình tắt. `Show-Summary` không đọc `invalid/`.
       5. Giữ màn hình sáng: `Add-Type` khai `SetThreadExecutionState` của `kernel32.dll` (`uint` → `uint`). Ngay trước vòng đo gọi với `0x80000003` (`ES_CONTINUOUS`, `ES_SYSTEM_REQUIRED`, `ES_DISPLAY_REQUIRED`); trả về 0 → `Write-Warning` rồi chạy tiếp. Bọc vòng đo trong `try/finally`, `finally` gọi với `0x80000000`. Không đổi cài đặt nguồn điện. Hàm này không chặn trình bảo vệ màn hình hay khoá máy do người dùng; luật 2 bắt các trường hợp đó.
       6. `scripts/README.md` §So độ mượt: thêm luật 2, thư mục `invalid/`, việc giữ màn hình sáng, và lý do `BLOCKED` mới.
     - Điểm 4 và 5 của bản sửa lần hai chưa chạy thật: kiểm ở lần 8b đầu tiên, không mở phiên đo riêng. Log 8b ghi có cảnh báo "Không giữ được màn hình sáng" hay có thư mục `invalid/` không.

     **6d. Đo và chấm**:
     - Cùng buổi, máy, màn hình 60 Hz (người dùng đặt, agent không tự đổi), DPI, cắm điện, cửa sổ phóng to không bị che, bản release mới nhất của hai bên. 5 lần mỗi ô × sáu ô, khoảng 45 phút không ai dùng máy.
     - Log ghi tần số màn hình, `PresentMode` và số dòng `NA` của mỗi bên ở từng ô.
     - Khung lỡ nhịp: tổng 5 lần. Trung bình, chậm nhất: trung vị 5 lần. `drawMs` dài nhất: lớn nhất của cả 5 lần. Chỉ loại lần có `NA` > 50% (6c, sửa script lần hai, luật 2), script tự đo lại cặp đó. Không bỏ lần nào khác; một lần khác hẳn → ghi rõ, đo lại đủ 5 lần của cả hai bên ở ô đó và giữ cả hai bộ số.
     - Kết quả lượt đầu (log 37, trước vòng 1, đo và chấm ở 120 Hz): 6/6 ô `KHÔNG ĐẠT`. Không dùng để chấm theo Q29; bảng ở `REPORT.md` §3 giữ tới khi 8c thay.
     - Bảng "Mượt hơn React" ở `REPORT.md` §3: sáu ô, hai bên, khung lỡ, chậm nhất, trung bình, `drawMs` dài nhất của bản thử, số bảng trong khung nhìn; chấm theo ngưỡng ở Quyết định 13. Ghi tên máy đo (CPU, GPU, độ phân giải), tần số 60 Hz, và một câu: lần đo ở 120 Hz trước vòng 1 không đạt 6/6 ô, sau đó người dùng chọn mức 60 Hz (Q29). Hai bảng số của lần đo 120 Hz bỏ khỏi §3. Số cổng 1 của bước 5 giữ nguyên; ghi rõ hai bảng khác cách đo (và khác máy, nếu đúng vậy) nên không so số với nhau.

## Bước 7
  7. XONG (log 38, 41). **Tìm nguyên nhân khung chậm còn lại**. Phần xem từng khung đã xong từ dữ liệu 6d (planner tính trên CSV và trace, log 38), không đo lại, không chạy 1000 bảng. Bước này đã xong; mọi số trong nó đo ở 120 Hz, trước vòng 1. `drawMs` mỗi khung, gộp 5 lần:

     | Ô | Trung vị | p95 | Dài nhất |
     |---|---|---|---|
     | 0,1 pan / zoom / drag | 10,3 / 9,4 / 10,0 | 12,6 / 12,3 / 11,8 | 20,4 / 18,5 / 15,9 |
     | 1 pan / zoom / drag | 7,4 / 7,7 / 6,7 | 9,3 / 10,8 / 8,7 | 14,1 / 16,1 / 13,0 |

     - Nguyên nhân chính là CPU trong `draw`: mọi khung `gapMs` > 12,5 ở zoom 0,1 và gần như mọi khung ở zoom 1 có `drawMs` > 8,3. Zoom 0,1 là chi phí đều ở mọi khung. Zoom 1 sát ngưỡng, có thêm khung dài; khung dài dồn nhiều ở 50 khung đầu.
     - `PresentMode` và `NA`: không sửa. GPU chỉ khoảng 2,5 ms mỗi khung, present 0,1–0,4 ms; hai bên cùng `SyncInterval` 0, không tearing; swap chain do crate `gpui` tạo (cấm đổi crate). Khung bị bỏ (`NA`) chiếm khoảng 41–46% khung lỡ ở zoom 1, dưới 7% ở zoom 0,1. Chưa chứng minh `NA` là do `draw` dài. Chỉ xét lại khi mọi `drawMs` ≤ 16,7 mà ô vẫn thua khung lỡ.
     - XONG (log 41). **Việc của rust-ui: tách `draw` theo từng phần**, bằng code tạm, không PresentMon, không React, không Docker:
       1. `measure.rs`: cạnh `--frames`, ghi thêm cho từng khung `request_layout`, `prepaint`, `paint` (lấy từ `frame.frame.phases` như bước 1) và số node, số hàng `node_renderer` dựng trong khung đó.
       2. Biến môi trường tạm `ERD_OFF` tắt đúng một phần (`screen.rs`), rỗng là chạy như thật:
          - `edges`: `canvas_graph` không thêm cạnh (nhãn cạnh mất theo).
          - `minimap`: `scene.minimap.placement = MiniMapPlacement::Hidden` (`JF/profile.rs:508`, `JF/scene/frame.rs:960`).
          - `grid`: `grid_painter` trả về ngay.
          - `node`: `node_renderer` trả một `div` trống đúng `extent * zoom`, không chữ, không hàng, không viền.
          - `chrome`: `Screen::render` bỏ `TitleBar`, toolbar, nút zoom; sidebar thay bằng `div` trống cùng bề rộng. Khung sơ đồ giữ đúng cỡ `view`.
          - `all`: cả năm phần trên, là chi phí sàn của crate.
       3. Chạy thẳng exe release: `--tables 2000 --zoom <z> --bench <kịch bản> --out <json> --positions out/smooth/20261229-222128/positions-2000-1.json --frames <json>`, mỗi tổ hợp một lần. Lượt chạy: không tắt gì, đủ sáu ô; từng giá trị `ERD_OFF` với `pan`, `zoom` ở hai mức zoom (24 lần); không tắt gì, sáu ô lần nữa để biết độ dao động. Tổng 36 lần, ước tính dưới 10 phút. Báo người dùng trước: không che cửa sổ, không dùng máy. Kết quả ở `out/split/`.
       4. Ghi vào log: bảng `draw`, `request_layout`, `prepaint`, `paint` (trung vị, p95, dài nhất; tách 50 khung đầu và 550 khung sau) của mọi lần; số node, số hàng; phần nào tắt đi thì `draw` trung vị giảm bao nhiêu ms ở mỗi ô. Lệch giữa hai lượt không tắt gì lớn hơn mức giảm của một phần → ghi phần đó "không phân biệt được".
       5. Bỏ hết code tạm: `git diff gt/src` rỗng. Build lại release, chạy test của crate.
       6. "Báo cho planner" kèm bảng. Không sửa theo phỏng đoán, không đo hai bên.
