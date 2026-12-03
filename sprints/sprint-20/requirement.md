# Sprint 20: Tối ưu RAM

## Mục tiêu
Giảm RAM app dùng khi chạy. Hiện app tốn ít RAM hơn Navicat nhưng nhiều hơn A5:SQL Mk-2 (Task Manager: 28.6 MB so với 20.4 MB). Sprint này đo trước để biết RAM nằm ở đâu, rồi tối ưu theo số đo. Code nào chuyển sang Rust mà đo thấy giảm RAM thật thì chuyển.

Việc cũ của sprint-20 (nối 6 DB mạng, Commit dữ liệu bảng, known issues, tài liệu SQL) chuyển sang `sprints/sprint-21/requirement.md`. Riêng PostgreSQL được kéo lại sprint-20 (R4): nối thật và cây hiện mọi database giống Navicat.

## Yêu cầu

### R1: Đo RAM nền
- **Mô tả:** Viết script đo RAM chạy lại được và ghi số đo nền đầu sprint. Số này dùng làm mốc cho R2.
- **Nền tảng:** app desktop Windows (bản release, không chạy dưới debugger)
- **Màn hình liên quan:** toàn app
- **Tiêu chí chấp nhận:**
  - [ ] Đo **Private Working Set của cả cây process**: process Go và mọi process WebView2 (`msedgewebview2.exe`) con của app, không chỉ dòng nhóm trên Task Manager. Ghi riêng từng phần: Go heap/runtime, DLL Rust, WebView2 (browser, renderer, GPU), JS heap.
  - [ ] Các kịch bản đo: (a) mở app idle ở chế độ S3, chưa kết nối; (b) kết nối S3/MinIO, list bucket có 10.000 object; (c) đang upload/download nhiều file; (d) chế độ SQL SQLite chạy truy vấn 10.000 dòng; (e) mở 5 tab rồi đóng hết, xem RAM có trả lại không; (f) để app chạy 30 phút sau các kịch bản trên.
  - [ ] Ghi số đo vào báo cáo sprint, kèm cách chạy lại script.
  - [ ] Có số đo A5:SQL Mk-2 và Navicat đo cùng cách (cả cây process) để so sánh.

### R2: Tối ưu theo số đo
- **Mô tả:** Từ số đo của R1, chọn các chỗ tốn RAM nhất để tối ưu. Planner đề xuất danh sách cụ thể sau khi có số đo. Các hướng đã biết:
  - Chỉ nạp `s3b_db.dll` và runtime tokio khi vào chế độ SQL lần đầu, không nạp lúc khởi động.
  - Đặt giới hạn bộ nhớ và GC cho Go (`debug.SetMemoryLimit`, `GOGC`).
  - Bớt các bản sao dữ liệu lớn qua lại Rust ↔ Go ↔ JS (JSON kết quả, danh sách object).
  - Giảm heap JS: cache store zustand, danh sách không virtualize, dữ liệu tab đã đóng chưa giải phóng.
  - Giải phóng kết quả, cursor, connection khi đóng tab hoặc ngắt kết nối.
  - Tham số WebView2 (ví dụ tắt tính năng không dùng) nếu Wails v3 cho phép (tra https://v3.wails.io/).
  - Chuyển phần Go sang Rust **chỉ khi** đo thấy giảm RAM thật. Runtime Go vẫn chạy, nên chuyển code không tự làm giảm RAM nền.
- **Nền tảng:** cả S3 (AWS S3, MinIO) và chế độ SQL
- **Màn hình liên quan:** tuỳ kết quả đo
- **Tiêu chí chấp nhận:**
  - [ ] Mỗi kịch bản của R1 giảm RAM theo % so với số đo nền. Planner chốt % sau khi có số đo R1 và hỏi người dùng duyệt.
  - [ ] Mỗi thay đổi kèm số đo trước/sau ở đúng kịch bản bị ảnh hưởng.
  - [ ] Không làm chậm thao tác: `elapsedMs` trang 10.000 dòng vẫn đạt mục tiêu ở `CLAUDE.md` mục 8; list 10.000 object không chậm hơn số đo nền.
  - [ ] Hành vi cũ không đổi: test hồi quy theo `CLAUDE.md` mục 10.

### R3: Giảm RAM khi app idle (ưu tiên)
- **Mô tả:** Khi app idle (không có thao tác hay tác vụ nào đang chạy), RAM hiện đang quá cao. Đây là trạng thái người dùng để app chạy lâu nhất, nên được ưu tiên khi chọn việc tối ưu ở R2. Các trạng thái idle cần đo và giảm:
  - (i1) vừa mở app, chưa kết nối (kịch bản (a) của R1);
  - (i2) đã kết nối S3/MinIO hoặc DB, đã xem dữ liệu rồi để yên;
  - (i3) sau khi đóng hết tab hoặc ngắt kết nối (RAM phải trả lại gần mức i1);
  - (i4) cửa sổ thu nhỏ hoặc chạy nền.
- **Các hướng đã biết** (planner kiểm và chọn theo số đo):
  - Go trả bộ nhớ thừa cho OS khi rảnh (ví dụ `debug.FreeOSMemory` sau một khoảng không có thao tác, `SetMemoryLimit`).
  - Rust giải phóng buffer, cursor, connection không dùng; không giữ runtime tokio khi chưa vào chế độ SQL.
  - WebView2 giảm mức dùng bộ nhớ khi cửa sổ thu nhỏ hoặc chạy nền (`MemoryUsageTargetLevel = Low` nếu Wails v3 cho dùng, tra https://v3.wails.io/).
  - FE xoá dữ liệu của tab đã đóng và cache store không còn dùng.
- **Nền tảng:** cả S3 (AWS S3, MinIO) và chế độ SQL
- **Màn hình liên quan:** toàn app
- **Tiêu chí chấp nhận:**
  - [ ] Có số đo nền và sau tối ưu cho cả 4 trạng thái i1–i4 (cả cây process, cách đo theo R1).
  - [ ] RAM ở i1–i4 giảm theo % so với số đo nền. Planner chốt % sau R1 và hỏi người dùng duyệt; mức giảm ở idle là mục tiêu chính của sprint.
  - [ ] i3: RAM sau khi đóng hết tab hoặc ngắt kết nối không cao hơn i1 quá mức planner đề xuất.
  - [ ] Quay lại từ idle hoặc từ trạng thái thu nhỏ không chậm thấy rõ (planner đề xuất ngưỡng thời gian).

### R4: PostgreSQL thật và cây hiện mọi database (kiểu Navicat)
- **Mô tả:** Hiện cây của profile PostgreSQL chỉ có một node là database ghi trong profile, và vẫn chạy bằng dữ liệu mock. Sprint này nối thật PostgreSQL (phần PostgreSQL của sprint-21 R1, theo `sprints/sprint-19/plan.md` mục 10.13) và cho cây liệt kê **mọi database** trên server như Navicat.
- **Nền tảng:** chế độ SQL, PostgreSQL (5 DB mạng còn lại làm ở sprint-21 R1 theo cùng cách)
- **Màn hình liên quan:** modal profile DB, navbar SQL (cây object), tab SQL, tab TableStructure
- **Tiêu chí chấp nhận:**
  - [ ] Profile PostgreSQL lưu `config` (host, port, database, user, TLS 6 chế độ, `caFile`...), secret mã hoá như hiện nay; `ConnectDb`, cây, cấu trúc bảng và dữ liệu là thật, bỏ mock của PostgreSQL.
  - [ ] Ô **database** trong profile không bắt buộc: là DB dùng để đăng nhập (trống thì mặc định `postgres`) và được tự mở sẵn khi Connect.
  - [ ] Connect xong, cây liệt kê mọi database trên server mà user được kết nối. Danh sách do Rust đọc (method mới, ví dụ `listDatabases`), Go chỉ chuyển kết quả.
  - [ ] Giống Navicat: database chưa mở có icon xám và không tải schema; double click (hoặc menu chuột phải **Mở database**) thì mở connection tới DB đó, icon chuyển màu, tải schema/nhóm như cây hiện tại. Menu chuột phải database đang mở có **Đóng database** (đóng connection, thu cây lại, icon về xám).
  - [ ] Mỗi database đang mở dùng connection riêng (PostgreSQL không đổi database trong cùng connection); đóng database hoặc ngắt kết nối profile thì giải phóng connection, cursor của DB đó (khớp mục tiêu RAM của R3).
  - [ ] Tab SQL và tab TableStructure chạy đúng trên database của node được chọn.
  - [ ] Lỗi mở một database (không có quyền, `datallowconn = false`) chỉ báo lỗi cho DB đó, không ngắt cả profile.
  - [ ] Chuỗi mới đủ 7 ngôn ngữ; đúng ở 3 cỡ giao diện; `elapsedMs` trang 10.000 dòng PostgreSQL đo với DB cài trên máy theo `CLAUDE.md` mục 8.

### R5: Nhập và xuất file `.sql` trên SQL editor, kéo thả file để mở tab
- **Mô tả:** Thêm module nhập/xuất file `.sql` cho tab SQL: mở một file `.sql` trên máy thành tab mới, lưu nội dung tab ra file `.sql`. Người dùng kéo thả file `.sql` vào cửa sổ app (khi đang ở chế độ SQL) thì mỗi file mở thành một tab.
- **Nền tảng:** chế độ SQL (mọi loại profile); app desktop Windows
- **Màn hình liên quan:** tab SQL (toolbar, editor), thanh tab SQL, toàn cửa sổ ở chế độ SQL
- **Tiêu chí chấp nhận:**
  - [ ] **Nút và phím tắt:** toolbar tab SQL có nút Open và Save (Save as trong menu cạnh nút Save); phím tắt `Ctrl+O`, `Ctrl+S`, `Ctrl+Shift+S`.
  - [ ] **Mở file:** lệnh "Open file" mở hộp thoại chọn file native (lọc `*.sql`, cho chọn nhiều file); mỗi file mở thành một tab SQL mới, tên tab là tên file, nội dung là nội dung file. File lớn hơn **10 MB** thì báo lỗi, không mở.
  - [ ] **Encoding:** tự dò encoding khi mở (UTF-8 có/không BOM, UTF-16 theo BOM, Shift-JIS, EUC-JP, GBK, Big5, Windows-1252, Windows-1258). Tab hiện encoding đang dùng; người dùng chọn "Mở lại với encoding" để đọc lại file theo encoding khác khi dò sai. Lưu giữ đúng encoding đang dùng của tab; tab mới chưa có file thì lưu UTF-8 không BOM. Menu encoding có thêm "Lưu với encoding" (giống VS Code): giữ nội dung đang thấy, ghi file theo encoding đã chọn (tab có file thì ghi đè file đó, tab nháp mở Save as; UTF-16 ghi kèm BOM), rồi tab chuyển sang encoding đó. Tab nháp bật nút encoding nhưng chỉ có "Lưu với encoding" (đã chốt 2026-12-02). App nhớ encoding đã chọn theo từng file (`tabs.json`, tối đa 200 file): file chỉ có ASCII bị dò ra UTF-8 thì dùng encoding đã nhớ (đã chốt 2026-12-02). Ký tự không mã hoá được sang encoding của tab thì báo lỗi và gợi ý Save as với UTF-8, không ghi mất ký tự.
  - [ ] **Kéo thả:** ở chế độ SQL, thả một hoặc nhiều file `.sql` vào bất kỳ đâu trong cửa sổ thì mỗi file mở thành một tab mới giống "Open file". File không phải `.sql` bị bỏ qua và có thông báo. Ở chế độ S3, kéo thả vẫn là upload như hiện nay, không đổi.
  - [ ] Tab mở từ file (Open file hay kéo thả) **luôn chưa gắn connection**: người dùng tự chọn profile/database trước khi chạy.
  - [ ] File đã mở sẵn ở một tab thì mở lại chỉ chuyển tới tab đó, không tạo tab trùng.
  - [ ] **Lưu file:** tab mở từ file thì `Ctrl+S` ghi đè lại đúng file đó; tab chưa có file hoặc lệnh "Save as" thì mở hộp thoại lưu native (mặc định đuôi `.sql`). Lưu xong, tab mang đường dẫn file mới và tên tab đổi theo tên file.
  - [ ] **File bị sửa bên ngoài:** không theo dõi file liên tục. Khi `Ctrl+S`, nếu file đã bị sửa hoặc xoá từ lúc mở/lưu lần cuối thì hỏi ghi đè hay Save as.
  - [ ] Tab có thay đổi chưa lưu ra file thì hiện dấu trên tab; đóng tab đó thì hỏi xác nhận (lưu / không lưu / huỷ).
  - [ ] **Chia lớp:** DLL Rust riêng **`s3b_file.dll`** (`chardetng` + `encoding_rs`, không tokio, không driver DB) đọc file, dò encoding, giải mã/mã hoá, kiểm file bị sửa bên ngoài và ghi file. Phần FFI chung (`s3b_call`, `s3b_free`, đóng gói JSON, `catch_unwind`) tách thành crate dùng chung trong Cargo workspace, `s3b_db.dll` dùng lại, không chép code. Mở file không nạp `s3b_db.dll` (giữ Q6 của plan). Go chỉ làm hộp thoại Open/Save, nhận sự kiện kéo thả, nạp `s3b_file.dll` lười ở lần dùng đầu và chuyển nguyên kết quả Rust về WebView. Bản build, NSIS và bản portable đóng gói thêm `s3b_file.dll`. Lỗi đọc/ghi (không có quyền, file bị xoá, file quá lớn) báo bằng message code, không làm hỏng tab.
  - [ ] Workspace (tab lưu lại khi khởi động lại app) nhớ đường dẫn file của tab; mở lại app mà file đã bị xoá thì tab vẫn giữ nội dung đã lưu trong workspace và báo file không còn.
  - [ ] Chuỗi mới đủ 7 ngôn ngữ; đúng ở 3 cỡ giao diện.

## Ngoài phạm vi
- Viết lại toàn bộ backend bằng Rust hoặc chuyển sang framework khác (bỏ Go, bỏ Wails).
- Thay WebView2 bằng UI native.
- Các việc chuyển sang sprint-21.

## Ràng buộc / ghi chú
- App gồm process Go (có `s3b_db.dll` nạp trong cùng process) và các process WebView2. Dòng nhóm trên Task Manager chưa chắc đã gồm hết các process WebView2, nên số 28.6 MB cần đo lại theo R1.
- A5:SQL Mk-2 là app native, không có trình duyệt nhúng. Mục tiêu sprint là giảm theo %, không đặt mục tiêu thấp hơn A5:SQL Mk-2.
- Đo bằng bản release, đóng các app khác nếu có thể, đo mỗi kịch bản ít nhất 3 lần rồi lấy trung vị.
- Theo `CLAUDE.md` mục 4 luật 9 và mục 8: ưu tiên hiệu năng, mọi việc với DB người dùng vẫn do Rust làm.

## Câu hỏi đã biết
- Script đo dùng công cụ gì (PowerShell `Get-Process`/`Get-CimInstance`, Performance Counter, hay VMMap/`procdump`) và có chạy được trong CI không.
- Mức giảm % cho từng kịch bản (chốt sau R1).
- Nạp DLL lười có làm lần đầu vào chế độ SQL chậm thấy rõ không, có cần nạp nền sau khi app khởi động xong không.
- Có giới hạn bộ nhớ Go (`SetMemoryLimit`) cố định hay theo RAM máy.
- R3: sau bao lâu không thao tác thì coi là idle để trả bộ nhớ cho OS.
- R4 (đã chốt 2026-11-29): ẩn database template (chỉ DB `datallowconn` và không phải template); tab SQL có ô chọn database trên toolbar như Navicat, mặc định là node đang chọn, workspace lưu database của tab; không giới hạn số database mở cùng lúc; R4 làm trước, độc lập với R1–R3.
- R5 (đã chốt 2026-12-01): thêm vào sprint-20, độc lập với R1–R3; `Ctrl+S` ghi đè file của tab, "Save as" mở hộp thoại lưu; vùng thả là cả cửa sổ khi ở chế độ SQL; tab mở từ file luôn chưa gắn connection; file tối đa 10 MB; tự dò encoding (gồm Shift-JIS, GBK...), hiện encoding và cho "Mở lại với encoding", lưu giữ encoding của tab; file bị sửa bên ngoài chỉ kiểm khi lưu và hỏi trước khi ghi đè; nút Open/Save trên toolbar tab SQL kèm `Ctrl+O`/`Ctrl+S`/`Ctrl+Shift+S`; danh sách "file mở gần đây" để sprint sau; Rust đọc/ghi file và xử lý encoding trong DLL riêng `s3b_file.dll` (crate FFI dùng chung trong Cargo workspace), Go làm hộp thoại và kéo thả.
- R6 (bỏ 2026-12-01): không tách `s3b_db.dll` theo driver. Mỗi DLL có runtime tokio (worker = số nhân), heap mimalloc, kho chứng chỉ riêng nên mở nhiều loại DB tốn RAM hơn; `connId` trùng giữa DLL làm `s3b_cancel` dễ sai (kiểu #57); lợi RAM khi chỉ dùng một DB rất nhỏ vì trang code DLL không tính vào Private WS. Chỉ giữ `s3b_file.dll` của R5.
