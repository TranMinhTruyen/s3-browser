# Sprint 22: Đồng bộ giao diện, sửa lỗi tồn đọng và dọn dẹp code

## Mục tiêu
Cả app dùng chung một ngôn ngữ thiết kế: cửa sổ chính (S3, SQL, modal, Settings) chuyển sang design mà cửa sổ ERD đang dùng. Đồng thời sửa các lỗi nhỏ còn tồn từ các sprint trước, hoàn thành Import/Export profile SQL và xoá code, config không còn dùng.

## Yêu cầu

### R1: Chuyển cửa sổ chính sang design mới
- **Mô tả:** Cửa sổ chính dùng `frontend/src/common/theme/design.css` như cửa sổ ERD, theo mục "Thiết kế màn hình mới" của `docs/conventions/frontend.md`. Chỉ đổi giao diện, không đổi hành vi và luồng thao tác.
- **Nền tảng:** Cả hai (AWS S3, MinIO) và chế độ SQL
- **Màn hình liên quan:** thanh tiêu đề, navbar, dải tab, trang bucket/object, lịch sử và tiến độ upload/download, tab SQL, lưới dữ liệu, Mongo Grid/Tree/JSON, tab TableStructure, mọi modal, drawer, Settings, toast, cửa sổ ERD (phần dùng chung)
- **Tiêu chí chấp nhận:**
  - [ ] Cửa sổ chính nạp `design.css`; S3, SQL và ERD có cùng màu, bo góc, cỡ chữ, viền, không đổ bóng, không gradient.
  - [ ] Thanh tiêu đề của cửa sổ chính và ERD giống nhau; bỏ các giá trị `--ds-nav*` đang ghi là tạm.
  - [ ] Cùng loại phần tử thì cùng kiểu ở mọi màn: nút chính và nút Huỷ trong modal, nút trên thanh công cụ, nút icon ở chỗ khác, hàng danh sách, ô tìm, trạng thái rỗng, trạng thái lỗi.
  - [ ] Nút Huỷ ở mọi modal theo design (viền, không `color="red"`), vẫn nằm bên trái. Nút của thao tác phá huỷ (xoá...) vẫn phân biệt được với nút thường.
  - [ ] S3 và SQL khớp nhau ở những phần tương ứng: navbar profile, nhóm nút đầu navbar, dải tab, khoảng cách khung.
  - [ ] Component chỉ dùng token `--ds-*`, biến Mantine hoặc class `.ds-*`; không hard-code màu (trừ màu profile do người dùng chọn).
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối, đủ 7 ngôn ngữ: không tràn, không cuộn ngang trong modal, chữ dài được cắt có tooltip.
  - [ ] Hiệu năng cuộn danh sách lớn (object, lưới dữ liệu) không kém hơn trước; chiều cao dòng của virtualizer khớp với kiểu mới.

### R2: Import/Export profile SQL
- **Mô tả:** Nút Import ở đầu navbar SQL và mục Export trong menu chuột phải của profile SQL hiện chỉ báo chưa có backend. Làm cho hai chức năng chạy thật, theo cách của profile S3 (sprint-16).
- **Nền tảng:** chế độ SQL (7 DB)
- **Màn hình liên quan:** `SqlHeaderButtonGroup`, menu chuột phải của `DbProfiles`, modal Export và modal nhập mật khẩu
- **Tiêu chí chấp nhận:**
  - [ ] Export một profile ra file, được chọn có kèm secret hay không; có secret thì mã hoá bằng mật khẩu như profile S3. Không kèm secret mà profile có secret đã lưu thì hỏi xác nhận.
  - [ ] Import tạo profile mới dùng được với cả 7 DB, giữ đủ cấu hình theo provider (host, port, database, user, TLS...); file có secret thì hỏi mật khẩu.
  - [ ] File sai định dạng, sai mật khẩu, quá lớn, hoặc là file profile S3 thì báo lỗi rõ ràng và không tạo profile. Chiều ngược lại (đưa file profile SQL vào phía S3) cũng vậy.
  - [ ] File profile S3 đã export từ bản cũ vẫn import được.
  - [ ] Dùng lại code mã hoá, modal của profile S3, không viết bản thứ hai.
  - [ ] Xoá `notifyNoBackend` và key i18n của nó; chuỗi mới đủ 7 ngôn ngữ.

### R3: Lỗi người dùng gặp
- **Mô tả:** Sửa các lỗi đã ghi trong report cũ, đã kiểm lại ngày 2026-12-17 là vẫn còn trong code.
- **Nền tảng:** Cả hai và chế độ SQL
- **Màn hình liên quan:** dải tab S3, kết nối profile SQL, danh sách object, cửa sổ ERD, modal kết nối S3
- **Tiêu chí chấp nhận:**
  - [ ] **Tab S3 quá 100:** `tabListStore.addTab` không giới hạn, trong khi Go từ chối lưu quá 100 tab. Chặn và báo toast như tab SQL (`MAX_SQL_TABS`).
  - [ ] **Server không cần mật khẩu:** profile mạng không có mật khẩu luôn mở modal Connect mỗi lần kết nối (`connectProfile.ts`). Sau khi sửa, server không cần mật khẩu thì kết nối thẳng; profile cần mật khẩu mà chưa lưu thì vẫn hỏi.
  - [ ] **Dung lượng hiện `1024.00 KiB`:** `formatFileSize` làm tròn sát ngưỡng (ví dụ `1024*1024-1`) phải chuyển sang đơn vị kế tiếp (`1.00 MiB`); tương tự với MiB → GiB.
  - [ ] **ERD hiện 2 toast cho một lỗi:** quay lại tab PostgreSQL/SQL Server đang lỗi khi kết nối hỏng thì chỉ hiện một toast (`erdStore.ts`, `loadDatabases` và `loadSchemaNames`; mã B12 trong `sprints/sprint-21/logs/erd_view/031-code-reviewer.md`).
  - [ ] **Issuer URL OIDC có dấu `\`:** nhánh https của `isSecureIssuerUrl` chưa từ chối, nên form báo hợp lệ rồi backend mới báo lỗi. Form phải báo lỗi ngay.

### R4: Lỗi nội bộ mức low
- **Mô tả:** Sửa các phát hiện mức low mà reviewer để lại ở sprint-21.
- **Nền tảng:** chế độ SQL (chủ yếu MongoDB)
- **Màn hình liên quan:** kết quả MongoDB, tab SQL
- **Tiêu chí chấp nhận:**
  - [ ] `MongoTree`: đóng editor xong thì bỏ ghim node ngay, không chờ lần cuộn sau (Q10, `sprints/sprint-21/logs/mongo_redis_connect/030-code-reviewer.md`).
  - [ ] `useMongoDocs`: `editedCache` bỏ các document không còn được sửa, ví dụ sau Rollback 10.000 document (Q11, cùng file).
  - [ ] `db.runCommand({})` và `$db` sai kiểu báo lỗi kèm dòng/cột như các lỗi cú pháp khác (C1, `sprints/sprint-21/logs/mongo_shell_syntax/006-code-reviewer.md`).
  - [ ] `insertMany` lớn theo cú pháp mongosh giảm RAM tạm lúc phân tích (đo trước đó: lệnh 4,4 MB đạt đỉnh 491 MB; cùng file, P1). Planner đề xuất mức đích; ghi số đo trước và sau.

### R5: Test không ổn định
- **Mô tả:** Các test lúc đạt lúc không khi máy tải cao phải cho kết quả ổn định. Sửa nguyên nhân (phụ thuộc thời gian, chờ sai điều kiện), không bỏ test và không chỉ tăng timeout.
- **Nền tảng:** không áp dụng
- **Màn hình liên quan:** không áp dụng
- **Tiêu chí chấp nhận:**
  - [ ] Frontend: `WarningIcon`, `ConnectModal.auth`, `ExportProfileModal`, `SettingModal`.
  - [ ] Rust: ngưỡng 2 giây trong `rust/tests/mysql.rs`, `abandoning_a_big_cursor_makes_the_next_command_fast` (`rust/tests/mssql.rs`), `bench_db_sqlite_measures_every_row_count` (`rust/examples/db_bench`).
  - [ ] Playwright: VF-TDC-06; chạy lại VF-SEH-05 (Redis), lần trước fail vì Docker Desktop hỏng chuyển cổng.
  - [ ] Mỗi test trên chạy liên tiếp 10 lần khi máy đang tải nặng đều đạt.

### R6: Dọn code chết và config
- **Mô tả:** Xoá những gì không còn dùng và sửa config lệch. Không đổi hành vi app.
- **Nền tảng:** không áp dụng
- **Màn hình liên quan:** không áp dụng
- **Tiêu chí chấp nhận:**
  - [ ] Code chết ở Go, Rust, TypeScript, CSS được xoá. Đã thấy: `frontend/src/App.css` (không nơi nào import). `knip` hiện không báo code chết, nhưng không kiểm được CSS và class trong CSS module.
  - [ ] Key i18n không dùng được xoá ở cả 7 ngôn ngữ, sau khi xác nhận key không được ghép động (mã message, tên font, tên vùng).
  - [ ] File có vẻ không còn dùng: `scripts/build-dev.ps1` kèm `scripts/winres/` (viết cho Wails v2, không nơi nào gọi), `.hintrc`. Planner xác nhận rồi mới xoá.
  - [ ] `knip` chạy không còn gợi ý cấu hình (bỏ `stylelint`, `stylelint-config-standard-scss` khỏi `ignoreDependencies`).
  - [ ] `$schema` trong `biome.json` (2.6.6) khớp phiên bản biome đang cài (2.6.11).
  - [ ] `libsqlite3-sys = "*"` trong `rust/Cargo.toml` ghi phiên bản cụ thể.
  - [ ] Comment và TODO đã lỗi thời được sửa hoặc xoá, ví dụ comment đường dẫn ở đầu `000003_db_profiles.sql`.
  - [ ] `s3b-check verify` đạt toàn bộ sau khi dọn.

### R7: Cập nhật tài liệu theo giao diện mới
- **Mô tả:** README và hướng dẫn sử dụng có ảnh đúng với giao diện sau R1, kể cả ảnh ERD (ảnh hiện tại còn minimap cũ). Bổ sung mục Import/Export profile SQL.
- **Nền tảng:** tài liệu, 7 ngôn ngữ
- **Màn hình liên quan:** mọi màn có ảnh trong tài liệu
- **Tiêu chí chấp nhận:**
  - [ ] Chụp lại ảnh bằng `docs/scripts/shots.mjs`, ghi chú trong `annotations.json` đúng vị trí, dựng lại 7 file PDF.
  - [ ] Làm sau cùng, khi giao diện đã chốt, để chỉ chụp một lần.
  - [ ] CHANGELOG đủ 7 bản.

### R8: Lỗi người dùng bổ sung
- **Mô tả:** Người dùng sẽ thêm lỗi phát hiện sau vào đây. Mỗi lỗi ghi: màn hình, cách tái hiện, kết quả hiện tại, kết quả mong muốn.
- **Nền tảng:** Cả hai và chế độ SQL
- **Màn hình liên quan:** tab SQL (thanh công cụ, editor), tab Data của bảng, MongoDB dạng Tree, thanh tiêu đề, mọi modal
- **Tiêu chí chấp nhận:**
  - [ ] **Nút Run bật khi chưa kết nối** (thêm 2026-12-17)
    - Tái hiện: mở tab SQL, chọn một profile chưa kết nối.
    - Hiện tại: nút Run bấm được; bấm thì app tự kết nối (hoặc mở modal Connect) rồi chạy. Code cố ý làm vậy: `SqlTabActionBar.tsx` chỉ kiểm tra đã chọn profile, `useSqlRunner.ts` gọi `connectProfile` trước khi chạy.
    - Mong muốn: nút Run bị khoá tới khi profile kết nối xong.
  - [ ] **Ô chọn database dùng được khi chưa kết nối** (thêm 2026-12-17)
    - Tái hiện: mở tab SQL, chọn một profile có nhiều database (không phải SQLite) chưa kết nối.
    - Hiện tại: ô chọn database vẫn mở và chọn được (`SqlTabActionBar.tsx` không truyền `disabled`).
    - Mong muốn: không chọn được database tới khi profile kết nối xong.
  - [ ] **MongoDB không hiện gợi ý khi nhấn Ctrl+Space** (thêm 2026-12-17)
    - Tái hiện: tab SQL dùng profile MongoDB, nhấn Ctrl+Space trong editor.
    - Hiện tại: không hiện gì ở các vị trí mà `mongoCompletionSource` (`editorCompletions.ts`) trả về rỗng: editor trống hoặc đầu câu lệnh (kể cả đã gõ `d`, `db`); chỗ chờ giá trị chưa gõ chữ nào (`db.users.find({ a: | })`); sau collection chưa có trong metadata (`db.foo.|`, ví dụ khi chưa kết nối). Sau `db.` thì vẫn có gợi ý. Đã xác định bằng đọc code và test, chưa thử trên app thật; người dùng chưa nêu vị trí con trỏ cụ thể.
    - Mong muốn: Ctrl+Space hiện gợi ý phù hợp ở các vị trí trên (`db`, hàm giá trị như `ObjectId`, method của collection). Không hiện trong chuỗi và comment; popup tự hiện khi gõ giữ như cũ.
  - [ ] **Nút trên thanh công cụ tab Data không giống các thanh khác** (thêm 2026-12-17)
    - Tái hiện: mở một bảng (hoặc collection) từ cây, xem thanh công cụ phía trên lưới dữ liệu.
    - Hiện tại: Refresh, Add row, Delete row, Commit, Rollback là nút có chữ (`Button` trong `TableDataView.tsx`).
    - Mong muốn: tất cả chuyển thành nút chỉ có icon, dùng wrapper `ActionIcon` kèm `tooltip` là tên nút hiện tại, giống thanh công cụ tab SQL. Nút có chữ còn lại trên cùng thanh (chỉnh độ rộng cột, khi có hiện) cũng chuyển theo.
    - Giữ nguyên: điều kiện khoá nút, trạng thái đang chạy của Commit, tooltip báo bảng chỉ đọc trên nút Commit bị khoá, nút Delete row đổi thành Restore row khi hàng đã đánh dấu xoá, dòng "Changed rows". Delete row vẫn phân biệt được là thao tác xoá.
  - [ ] **Click lại document đang chọn không bỏ chọn** (thêm 2026-12-17)
    - Tái hiện: mở một collection MongoDB, xem dạng Tree, click một document (tô xanh), rồi click lại document đó.
    - Hiện tại: document vẫn được chọn, chỉ Ctrl+click mới bỏ chọn được (`onClickRow` trong `MongoTree.tsx`: click thường luôn chọn lại hàng đó).
    - Mong muốn: document đang là lựa chọn duy nhất thì click lần nữa sẽ bỏ chọn, và nút Delete row bị khoá lại. Đang chọn nhiều document thì click thường vào một document chỉ giữ lại document đó.
    - Giữ nguyên: Ctrl+click, Shift+click, mũi tên mở/đóng node. Double click để sửa giá trị không được làm lựa chọn nhấp nháy hay mất.
  - [ ] **Nút lịch sử upload/download vẫn hiện ở chế độ SQL** (thêm 2026-12-17)
    - Tái hiện: chuyển app sang chế độ SQL, xem nhóm nút bên phải thanh tiêu đề.
    - Hiện tại: nút lịch sử luôn hiện ở cả hai chế độ (`MainLayout.tsx`), dù chế độ SQL không có upload/download.
    - Mong muốn: chế độ SQL ẩn hẳn nút này (không chỉ khoá), các nút còn lại dồn lại không để khoảng trống; chuyển về chế độ S3 thì nút hiện lại.
    - Giữ nguyên: upload/download đang chạy không bị ảnh hưởng khi đổi chế độ.
  - [ ] **Tiêu đề modal bị vỡ dòng, tràn khỏi header** (thêm 2026-12-17)
    - Tái hiện: giao diện tiếng Việt, đổi một cài đặt trong Settings rồi đóng để hiện hộp thoại "Cài đặt chưa được lưu".
    - Hiện tại: icon cảnh báo rớt lên dòng trên và bị cắt, chữ lệch xuống sát mép dưới header. Nguyên nhân là bố cục, không phải thiếu ký tự của font: nhóm icon + tiêu đề đặt `position: absolute; left: 50%` nên chỉ được rộng tối đa nửa header, font rộng hoặc ngôn ngữ dài là xuống dòng (`UnsavedSettingModal.tsx`, `ConfirmModal.tsx` và các modal dùng cùng kiểu header).
    - Mong muốn: icon và tiêu đề luôn nằm cùng một hàng, căn giữa, không đè lên nút đóng và không tràn header; tiêu đề quá dài thì cắt có tooltip. Sửa một chỗ dùng chung cho mọi modal thay vì sửa từng file.
    - Rà soát: kiểm mọi modal, và các khung chữ cố định khác (nút, badge, tab, thanh công cụ, menu, Settings), với đủ 11 font (`FONTS`) × 7 ngôn ngữ × 3 cỡ giao diện. Dùng script Playwright đo tự động phần tử bị tràn, bị cắt hoặc rớt dòng; kết quả ghi thành danh sách, lỗi tìm thấy thì sửa trong mục này.
    - Khi rà soát cũng kiểm ký tự hiển thị đúng ở từng font: dấu tiếng Việt, chữ Nga, chữ Nhật và chữ Hán giản thể/phồn thể không thành ô vuông. Font không có sẵn trên máy kiểm (ví dụ SF Pro) thì ghi rõ là chưa kiểm.

### R9: Cỡ chữ editor và nút encoding trên thanh công cụ tab SQL
- **Mô tả:** Thêm chức năng điều chỉnh cỡ chữ của editor SQL. Đưa nút encoding ("UTF-8", menu "Lưu với encoding") từ góc phải thanh công cụ về bên trái, cạnh nút Run, và làm cho giống các nút khác trên thanh (thêm 2026-12-17).
- **Nền tảng:** chế độ SQL (7 DB)
- **Màn hình liên quan:** tab SQL (`SqlTabActionBar`, `SqlEditor`)
- **Tiêu chí chấp nhận:**
  - [ ] Người dùng tăng, giảm được cỡ chữ của editor; chữ và số dòng đổi ngay, không mất nội dung, vùng chọn và lịch sử undo.
  - [ ] Đổi cỡ chữ editor không làm đổi cỡ chữ ở phần khác của app. Hiện cỡ chữ editor cố định theo cỡ giao diện trong Settings (`--mantine-font-size-sm` trong `sqlEditorTheme.ts`).
  - [ ] Sau khi đổi cỡ chữ, con trỏ, vùng chọn và popup gợi ý vẫn đúng vị trí.
  - [ ] Nút encoding nằm ở nhóm nút bên trái, ngay sau nút Run (sau nút Huỷ khi đang chạy), không còn bị đẩy sang góc phải (`ml="auto"`).
  - [ ] Nút encoding cùng nền, chiều cao, bo góc và trạng thái hover với các nút trên thanh (hiện là `Button` kiểu `subtle`, cỡ `xs`), vẫn thấy được tên encoding hiện tại.
  - [ ] Menu encoding giữ nguyên chức năng: "Mở lại với encoding" (chỉ khi tab gắn với file) và "Lưu với encoding".
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

### R10: Ô lọc bảng trên cây database
- **Mô tả:** Thêm ô lọc theo tên trên cây database ở navbar SQL để tìm nhanh khi database có rất nhiều bảng (thêm 2026-12-17). Tham khảo: ô "Filter" trên cây của công cụ DB khác mà người dùng gửi ảnh.
- **Nền tảng:** chế độ SQL, các DB có nhóm Tables hoặc Collections (SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB); Redis không có
- **Màn hình liên quan:** cây database trong navbar SQL (`DbProfiles`, `DbTreeRow`, `dbTreeStore`)
- **Tiêu chí chấp nhận:**
  - [ ] Mở nhóm Tables (Collections với MongoDB) thì có ô lọc ngay dưới tên nhóm, phía trên bảng đầu tiên; đóng nhóm thì ô lọc ẩn theo.
  - [ ] Gõ vào ô thì danh sách chỉ còn bảng có tên chứa chuỗi đã gõ, không phân biệt hoa thường. Lọc trên danh sách đã tải, không gọi lại backend.
  - [ ] Mỗi nhóm lọc riêng: lọc ở một database/schema không ảnh hưởng database/schema hay profile khác.
  - [ ] Có nút xoá nhanh nội dung lọc; xoá thì hiện lại đủ danh sách. Không có bảng khớp thì hiện dòng báo không tìm thấy, ô lọc vẫn còn.
  - [ ] Cuộn ô lọc ra khỏi khung nhìn rồi cuộn lại thì nội dung lọc còn nguyên (cây đang dùng virtualizer nên hàng ngoài khung bị gỡ).
  - [ ] Database có 10.000 bảng: gõ không giật, cây vẫn cuộn mượt.
  - [ ] Phím gõ trong ô lọc không kích hoạt thao tác bàn phím của cây; click, double click và menu chuột phải trên bảng sau khi lọc vẫn như cũ.
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

### R11: Màn hình Objects liệt kê bảng của database
- **Mô tả:** Chọn một database (hoặc schema) trên cây thì vùng bên phải hiện màn hình Objects: danh sách toàn bộ bảng kèm thông tin, giống tab "Objects" của Navicat (thêm 2026-12-17, người dùng gửi ảnh chọn schema `public` của PostgreSQL).
- **Nền tảng:** chế độ SQL, các DB có bảng hoặc collection (SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB); Redis không có
- **Màn hình liên quan:** cây database trong navbar SQL, vùng tab SQL, màn hình mới Objects
- **Tiêu chí chấp nhận:**
  - [ ] Chọn database hoặc schema đã mở trên cây thì hiện Objects của đúng database/schema đó; chọn mục khác thì nội dung đổi theo. PostgreSQL và SQL Server: chọn database có nhiều schema thì phân biệt được bảng thuộc schema nào.
  - [ ] Mỗi bảng một hàng, có ít nhất 3 cột như ảnh: tên, số dòng, comment. DB không có comment bảng (SQLite, MongoDB) thì để trống hoặc ẩn cột.
  - [ ] Số dòng là số ước lượng lấy từ thống kê của DB, không chạy `COUNT(*)` trên từng bảng; giao diện cho biết đây là số ước lượng. Chưa có thống kê thì hiện `—`, không hiện `-1` như Navicat.
  - [ ] Lấy thông tin toàn bộ bảng bằng một lượt gọi backend, không gọi riêng từng bảng (hiện `GetTableInfo` chỉ lấy một bảng). Cần thêm lệnh mới ở Rust và Go.
  - [ ] Sắp xếp được theo từng cột; tìm được theo tên bảng.
  - [ ] Double click một bảng thì mở tab bảng như khi mở từ cây.
  - [ ] Có nút làm mới; có trạng thái đang tải, rỗng và lỗi. Chuyển database khi đang tải thì huỷ lượt cũ, không hiện nhầm dữ liệu.
  - [ ] Mở Objects không làm mất tab truy vấn, nội dung chưa lưu hay truy vấn đang chạy.
  - [ ] Ngắt kết nối hoặc đóng database thì Objects không còn hiện dữ liệu cũ.
  - [ ] Database có 10.000 bảng vẫn cuộn mượt (virtualize).
  - [ ] Theo design của R1, đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

### R12: Filter & Sort ở tab Data
- **Mô tả:** Thêm chức năng lọc và sắp xếp dữ liệu khi xem một bảng/collection, giống nút "Filter & Sort" của Navicat (thêm 2026-12-17). Người dùng yêu cầu cho tất cả loại DB.
- **Nền tảng:** chế độ SQL, các DB có tab Data (SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB). Redis hiện không có tab Data nên chưa áp dụng được, xem "Câu hỏi đã biết"
- **Màn hình liên quan:** tab Data (`TableDataView`), lệnh `OpenTableRows` ở Go và Rust
- **Tiêu chí chấp nhận:**
  - [ ] Thanh công cụ tab Data có nút icon Filter & Sort (cùng kiểu với R8); bấm thì mở/đóng khung Filter và Sort phía trên lưới, đang mở thì nút ở trạng thái bật.
  - [ ] Lọc và sắp xếp chạy ở DB trên toàn bộ bảng, không chỉ trên các hàng đã tải. `OpenTableRows` hiện không nhận điều kiện nào nên phải mở rộng ở Rust, Go và frontend.
  - [ ] MongoDB: nhập Filter và Sort dạng document như ảnh (`{ <field>: <value> }`, `{ <field>: 1 }`), dùng được cú pháp mongosh mà app đã hỗ trợ (`ObjectId(...)`, `ISODate(...)`).
  - [ ] DB SQL: lọc theo cột và sắp xếp tăng/giảm theo một hoặc nhiều cột. Tên cột và giá trị được quote hoặc truyền tham số đúng theo từng DB.
  - [ ] Nút Apply mới chạy; có nút xoá điều kiện để về dữ liệu ban đầu. Khi đang lọc mà đóng khung thì vẫn thấy được là dữ liệu đang bị lọc.
  - [ ] Điều kiện sai thì báo lỗi rõ ràng, giữ nguyên nội dung đã nhập và dữ liệu đang hiện.
  - [ ] Không có kết quả khớp thì hiện trạng thái rỗng, vẫn thấy tên cột (DB SQL).
  - [ ] Đang có thay đổi chưa Commit mà Apply thì hỏi xác nhận như khi Refresh.
  - [ ] Refresh, tải thêm, Fetch all data và tải lại sau Commit đều giữ điều kiện đang áp dụng; sửa và Commit trên dữ liệu đã lọc ghi đúng hàng.
  - [ ] Truy vấn chậm trên bảng lớn huỷ được.
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

### R13: Expand All và Collapse All cho document
- **Mô tả:** Thêm nút mở tất cả và thu gọn tất cả khi xem document (thêm 2026-12-17). Chỉ áp dụng cho DB dạng key-value/document, không áp dụng cho DB SQL dạng bảng.
- **Nền tảng:** MongoDB. Redis hiện trả kết quả dạng bảng, không có node để mở/thu gọn
- **Màn hình liên quan:** `MongoDocumentView` (Grid, Tree) ở tab Data và kết quả tab SQL
- **Tiêu chí chấp nhận:**
  - [ ] Có hai nút icon Expand All và Collapse All, kèm tooltip; không hiện với DB SQL.
  - [ ] Dạng Tree: Expand All mở mọi document và mọi cấp lồng nhau, Collapse All thu gọn tất cả. Dạng Grid: mở/thu gọn mọi cột document lồng nhau. Dạng JSON: ẩn hoặc khoá hai nút.
  - [ ] Sau khi bấm vẫn mở/thu gọn từng node được như cũ; vùng chọn và thay đổi chưa Commit giữ nguyên.
  - [ ] Với 10.000 document đã tải, Expand All không làm treo giao diện và vẫn cuộn mượt.
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

### R14: Xem chi tiết thay đổi của bản cập nhật mới
- **Mô tả:** Khi có bản cập nhật mới, mục Update trong Settings có thêm nút Detail để xem các thay đổi của bản đó ngay trong app (thêm 2026-12-17). Hiện chỉ có nút mở trang release trên GitHub bằng trình duyệt.
- **Nền tảng:** Cả hai và chế độ SQL (bản cài Windows, nơi mục Update được hiện)
- **Màn hình liên quan:** Settings, mục Update (`UpdateSection.tsx`), modal mới hiện nội dung thay đổi
- **Tiêu chí chấp nhận:**
  - [ ] Nút Detail nằm cùng hàng nút của mục Update, chỉ hiện khi đã tìm thấy bản mới (gồm cả lúc đang tải và đã tải xong); chưa kiểm tra hoặc đang ở bản mới nhất thì không hiện.
  - [ ] Bấm thì mở modal có số phiên bản mới và nội dung thay đổi theo nhóm (Added, Changed, Fixed...), cuộn được khi dài.
  - [ ] Nội dung lấy từ ghi chú của GitHub Release, đã có sẵn trong kết quả kiểm tra cập nhật (`Notes` của `updater.Release`), không gọi mạng thêm. Backend thêm trường này vào `UpdateStateOutput`.
  - [ ] Markdown hiện đúng tiêu đề, danh sách, chữ đậm, code và link; không chạy HTML hay script trong ghi chú. Link mở bằng trình duyệt hệ thống.
  - [ ] Bản không có ghi chú thì báo chưa có nội dung, vẫn mở được trang release.
  - [ ] Đóng modal thì trở lại Settings, các thay đổi chưa Apply trong Settings còn nguyên; tải và cài bản mới hoạt động như cũ.
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

### R15: Nút tiến độ cập nhật trên thanh tiêu đề
- **Mô tả:** Khi bật tự động cập nhật và app đang tải bản mới, hiện một nút icon dạng loading trên thanh tiêu đề để người dùng biết; bấm vào thì hiện tiến độ tải (thêm 2026-12-17). Hiện app báo bằng một toast không tự tắt (`useAppUpdate.tsx`) và trong Settings, thanh tiêu đề không có gì.
- **Nền tảng:** Cả hai và chế độ SQL (bản cài Windows, nơi tính năng cập nhật được hỗ trợ)
- **Màn hình liên quan:** thanh tiêu đề cửa sổ chính (`MainLayout.tsx`), toast cập nhật
- **Tiêu chí chấp nhận:**
  - [ ] Nút nằm bên trái nút Settings, cùng kiểu với các nút trên thanh tiêu đề, hiện ở cả chế độ S3 và SQL.
  - [ ] Đang tải thì icon có hiệu ứng loading; tooltip ghi đang tải phiên bản nào. Không có bản mới hoặc chỉ đang kiểm tra thì không hiện nút.
  - [ ] Bấm thì mở khung nhỏ dưới nút, có phiên bản mới và thanh tiến độ (dùng lại `UpdateProgress`), cập nhật trực tiếp; bấm ra ngoài hoặc Esc thì đóng, việc tải vẫn tiếp tục.
  - [ ] Tải xong thì nút đổi sang trạng thái sẵn sàng cài đặt, khung có nút Install dùng luồng xác nhận hiện có.
  - [ ] Tải lỗi thì vẫn báo lỗi như hiện nay, nút không quay mãi.
  - [ ] Người dùng tự bấm Download khi tắt tự động cập nhật thì nút cũng hiện như vậy.
  - [ ] Tiến độ đổi liên tục không làm render lại cả `MainLayout`; nút hiện/ẩn không đè lên nút khác hay làm hỏng vùng kéo cửa sổ.
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

## Ngoài phạm vi
- R11: thanh thao tác của Navicat (New Table, Design Table, Delete Table, Import/Export Wizard) và danh sách View, Function; người dùng chỉ yêu cầu thông tin bảng.
- Thư mục `sprints/` cũ: không xoá log, ảnh bằng chứng, Excel, file diff (đã chốt 2026-12-17).
- Tách hoặc viết lại các file dài (`MongoTree.tsx`, `MongoGrid.tsx`, `submodule_conn_mng.go`...), trừ phần phải sửa cho R1–R4 (đã chốt 2026-12-17).
- Đo hiệu năng đã hoãn từ sprint-20 (R1–R3).
- Duyệt key Redis, tạo khoá ngoại cho SQLite và chức năng mới khác ngoài R2 và R9–R15.

## Ràng buộc / ghi chú
- Đã chốt 2026-12-17: chuyển hẳn cửa sổ chính sang design mới, không giữ kiểu cũ; Import/Export profile SQL làm trong sprint này; sửa cả ba nhóm lỗi (người dùng gặp, nội bộ mức low, test không ổn định).
- Nguồn thiết kế: `.claude/skills/design/SKILL.md`, `frontend/src/common/theme/design.css`; màn hình mẫu: `frontend/src/pages/erd/`.
- Đề xuất thứ tự: R6 (dọn trước cho nhẹ) → R1 → R2 → R3, R4, R5 → R7. R1 chạm nhiều file nên planner cân nhắc chia nhiều branch, ví dụ nền và component dùng chung, S3, SQL.
- R1 làm lệch `docs/conventions/frontend.md`: nút Huỷ `color="red"`, "Cửa sổ chính chưa dùng `design.css`", "Không import `design.css` vào `App.tsx` hay `main.tsx`". Người dùng cập nhật file này trước khi code R1, vì agent không tự sửa quy ước.
- Đã kiểm lại và bỏ khỏi danh sách vì code hiện tại đã xử lý: `launchOnStartup` vẫn báo chưa lưu sau Apply, đóng được `ExportProfileModal` khi đang gửi, race `CheckUpdate`/`SetUpdateOptions`.

## Câu hỏi đã biết
- R1: thanh tiêu đề theo nav đen của `SKILL.md` hay giữ màu xanh hiện tại?
- R1: màu profile do người dùng chọn đang tô lên những chỗ nào, và có giữ nguyên khi chỉ còn một màu nhấn không?
- R3: nhận biết server không cần mật khẩu bằng cách nào: thử kết nối trước rồi mới hỏi khi bị từ chối, hay thêm lựa chọn "Không dùng mật khẩu" trong profile?
- R2: profile SQL dùng chung đuôi file và định dạng với profile S3 (thêm trường phân loại) hay dùng định dạng riêng?
- R8: khi chưa kết nối, Ctrl+E có bị chặn như nút Run không, hay vẫn tự kết nối rồi chạy? Nếu chặn thì có cần toast báo chưa kết nối không? Bỏ tự kết nối thì phải sửa các test đang kiểm hành vi này và mục Ctrl+E trong hướng dẫn sử dụng (làm cùng R7).
- R9: chỉnh cỡ chữ editor bằng cách nào: nút trên thanh công cụ, phím tắt (Ctrl + lăn chuột, Ctrl+`+`/Ctrl+`-`), mục trong Settings, hay kết hợp? Khoảng cỡ chữ cho phép và mặc định là bao nhiêu?
- R9: cỡ chữ áp dụng chung cho mọi tab SQL hay riêng từng tab, và có lưu lại sau khi đóng app không?
- R10: chỉ lọc Tables/Collections, hay thêm ô lọc cho cả Views, Indexes, Triggers?
- R10: ô lọc luôn hiện khi mở nhóm, hay chỉ hiện khi nhóm có nhiều bảng (ví dụ từ 20) để cây gọn hơn?
- R10: có giữ nội dung lọc khi đóng/mở lại nhóm và khi "Làm mới" không?
- R11: Objects hiện ở đâu: một tab cố định ở đầu dải tab như Navicat (đổi nội dung theo mục đang chọn), hay mỗi database mở một tab riêng?
- R11: click một lần vào database là chuyển ngay sang Objects, hay chỉ cập nhật nội dung và để người dùng tự chuyển tab?
- R11: cần thêm cột nào ngoài tên, số dòng, comment (dung lượng, engine, ngày tạo/sửa...)?
- R11: SQLite không có sẵn số dòng ước lượng (chỉ có khi đã chạy `ANALYZE`): hiện `—`, hay cho đếm chính xác khi người dùng bấm?
- R8: lưới dữ liệu SQL và MongoDB dạng Grid cũng giữ lựa chọn khi click lại số hàng (`selectRow` trong `useGridSelection.ts`): có đổi theo cách bỏ chọn của dạng Tree cho thống nhất không?
- R12: cách nhập điều kiện: dạng Builder (chọn cột, toán tử, giá trị), dạng Text (gõ `WHERE`/`ORDER BY` hoặc document MongoDB), hay cả hai như Navicat?
- R12: có cho bấm vào tiêu đề cột để sắp xếp không? Hiện bấm tiêu đề là chọn cả cột.
- R12, R13: Redis có cần áp dụng không? Muốn có thì phải làm màn hình duyệt key trước, hiện đang ở "Ngoài phạm vi".
- R13: Expand All có mở cả các document tải thêm sau đó không, hay chỉ các document đã tải lúc bấm?
- R14: ghi chú trên GitHub Release chỉ có tiếng Anh (`release-notes.sh` lấy từ `CHANGELOG.md`): hiện tiếng Anh cho mọi ngôn ngữ, hay lấy bản dịch từ `CHANGELOG.<lang>.md`?
- R14: người dùng bỏ qua nhiều bản thì chỉ hiện thay đổi của bản mới nhất, hay gộp mọi bản từ bản đang dùng?
- R14: giữ nút mở trang release hiện có, hay chuyển nó vào trong modal Detail?
- R14: app chưa có thư viện hiển thị Markdown: thêm thư viện hay tự hiển thị phần cú pháp mà CHANGELOG đang dùng?
- R15: có nút rồi thì bỏ toast tiến độ tải không? Giữ cả hai thì hiện trùng thông tin. Toast "đã tải xong, sẵn sàng cài đặt" có giữ không?
- R15: khung tiến độ có cần nút Detail của R14 và nút huỷ tải không? Hiện chưa có chức năng huỷ tải.
