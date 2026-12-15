# Sprint 21: Nối DB mạng cho chế độ SQL và lưu dữ liệu bảng

## Mục tiêu
Hoàn tất các việc còn lại của sprint-19: chế độ SQL dùng được với các DB mạng (driver Rust đã có), lưu được thay đổi ở tab Data, dọn các known issue mức low và viết tài liệu cho chế độ SQL.

## Yêu cầu

### R1: Nối Go/FE cho 6 DB mạng
- **Mô tả:** Người dùng tạo profile MySQL, MariaDB, PostgreSQL, SQL Server, MongoDB, Redis, Connect, chạy SQL/lệnh, xem cây object và dữ liệu bảng như SQLite hiện nay. Driver Rust đã có từ sprint-19 R3; sprint này nối Go (`modules/db`) và FE theo `sprints/sprint-19/plan.md` mục 10.13.
- **Nền tảng:** chế độ SQL (6 DB mạng)
- **Màn hình liên quan:** modal profile DB, navbar SQL (cây object), tab SQL, tab TableStructure
- **Tiêu chí chấp nhận:**
  - [ ] Lưu `config` theo provider (host, port, database, user, TLS 6 chế độ, `caFile`...), secret mã hoá như hiện nay.
  - [ ] `ConnectDb` chạy với mọi provider. PostgreSQL đã nối thật ở sprint-20 R4, sprint này làm 5 DB còn lại theo cùng cách.
  - [ ] Cây object cho DB mạng hiện mọi database kiểu Navicat như PostgreSQL ở sprint-20 R4 (DB chưa mở icon xám, double click để mở, menu Đóng database): MySQL, MariaDB, SQL Server, MongoDB; Redis hiện các db số (db0–db15 hoặc theo `databases` của server); SQLite giữ nguyên.
  - [ ] Hiển thị kết quả MongoDB (một cột JSON, `FieldInput` type `json`, Q25/Q33) và Redis (RESP3 quy đổi cột, Q26).
  - [ ] Fetch all data, Refresh, Loaded rows hoạt động với DB mạng.
  - [ ] Đo `elapsedMs` trang 10.000 dòng với DB cài trên máy (không qua Docker) theo mục tiêu ở `CLAUDE.md` mục 8.

### R2: Commit dữ liệu bảng ở tab Data
- **Mô tả:** Nút **Commit** của tab Data (hiện bị khoá) ghi các thay đổi đang chờ (sửa ô, thêm dòng, xoá dòng) xuống DB qua Rust, trong một transaction.
- **Nền tảng:** SQLite và các DB mạng của R1 (MongoDB/Redis tuỳ plan)
- **Màn hình liên quan:** tab TableStructure → Data
- **Tiêu chí chấp nhận:**
  - [ ] Tìm dòng theo primary key; bảng không có PK thì theo mọi cột (`ChangeSet` trong `useTableEdits.ts`).
  - [ ] Lỗi một câu thì rollback cả transaction, giữ thay đổi trên lưới và báo lỗi.
  - [ ] Commit xong thì nạp lại dữ liệu, `Changed rows` về 0.
  - [ ] Profile read-only thì không Commit được.

### R3: Known issues mức low từ sprint-19
- **Mô tả:** Sửa các vấn đề đã ghi trong `sprints/sprint-19/report.md` mục "Vấn đề còn lại".
- **Nền tảng:** chế độ SQL, một phần S3
- **Màn hình liên quan:** nhiều màn
- **Tiêu chí chấp nhận:**
  - [ ] R1 sprint-19: P1 (re-render `DbTreeRow` mỗi lần toggle), B3 (cursor tab Data giữ read transaction SQLite), B4 (cây lỗi gọi lại `GetSchemaTree` + toast mỗi lần đổi tab).
  - [ ] #46: B2 (tab đóng mà `open` lỗi thì trả lỗi gốc), `closeAll` không đánh dấu lần mở đang chạy.
  - [ ] R3 sprint-19: T3, T4, C2, P5.
  - [ ] R2 sprint-19: Q6, Q8.
  - [ ] Làm tròn `estimateSize` của virtualizer các list S3 cũ (`ConnectionProfiles`, `BucketListView`, `ObjectListView`, `DataGrid`, `UploadFileList`, `HistoryModal`) như `DbProfiles`.

### R4: Tài liệu chế độ SQL
- **Mô tả:** README, user guide (+ PDF) và ARCHITECTURE có phần chế độ SQL, đủ 7 ngôn ngữ, ảnh có ghi chú bằng `shots.mjs`.
- **Nền tảng:** tài liệu
- **Màn hình liên quan:** toàn bộ chế độ SQL
- **Tiêu chí chấp nhận:**
  - [ ] Viết bản `en` trước rồi dịch, nhãn UI lấy nguyên văn từ locale app.
  - [ ] Ảnh mới có khoá trong `docs/scripts/annotations.json` đủ 7 ngôn ngữ.

### R5: Nhập/xuất file query và kéo thả cho mọi DB hỗ trợ
- **Mô tả:** Mở rộng Open/Save/Save as và kéo thả file của sprint-20 R5 (hiện chỉ nhận `*.sql`) cho mọi DB app hỗ trợ: SQLite, MySQL, MariaDB, PostgreSQL, SQL Server, MongoDB, Redis. Mỗi file thả vào hoặc chọn mở thành một tab mới, chạy được với connection của DB tương ứng sau R1.
- **Nền tảng:** chế độ SQL (7 DB); app desktop Windows
- **Màn hình liên quan:** tab SQL (toolbar, editor), thanh tab SQL, toàn cửa sổ ở chế độ SQL
- **Tiêu chí chấp nhận:**
  - [ ] **Đuôi file theo DB:** DB SQL (SQLite, MySQL, MariaDB, PostgreSQL, SQL Server) dùng `.sql`; MongoDB dùng `.js` và `.mongodb`; Redis dùng `.redis` và `.txt` (đã chốt 2026-12-03).
  - [ ] **Mở file:** hộp thoại Open native có bộ lọc mặc định "Tất cả file query" (mọi đuôi trên) và bộ lọc riêng cho từng nhóm SQL, MongoDB, Redis.
  - [ ] **Kéo thả:** ở chế độ SQL, thả file có một trong các đuôi trên thì mỗi file mở thành một tab mới; file đuôi khác bị bỏ qua và có thông báo như hiện nay. Chế độ S3 giữ nguyên upload.
  - [ ] **Save as:** tab chưa có file thì đuôi mặc định theo provider của tab: MongoDB `query.js`, Redis `query.redis`, DB SQL hoặc tab chưa gắn connection `query.sql`; bộ lọc hộp thoại lưu khớp nhóm đó (đã chốt 2026-12-03).
  - [ ] Tab mở từ file **vẫn chưa gắn connection** như sprint-20, người dùng tự chọn profile/database trước khi chạy (đã chốt 2026-12-03).
  - [ ] Giữ nguyên các hành vi đã có của sprint-20 R5 cho mọi đuôi mới: giới hạn 10 MB, dò encoding và nhớ encoding theo file, không mở tab trùng, hỏi khi file bị sửa bên ngoài, dấu chưa lưu và hỏi lưu khi đóng tab, workspace nhớ đường dẫn file.
  - [ ] Tab mở từ file chạy được với connection của cả 7 DB (kiểm bằng test DB thật sau R1).
  - [ ] Chuỗi mới (tên bộ lọc, thông báo) đủ 7 ngôn ngữ; đúng ở 3 cỡ giao diện.

### R6: ERD cho các DB SQL
- **Mô tả:** Người dùng chuột phải một schema/database trên cây object → "Xem ERD" thì mở sơ đồ trong **cửa sổ ERD riêng** (đổi 2026-12-15, trước đó là tab trong cửa sổ chính), vẽ sơ đồ quan hệ của schema đó bằng `@xyflow/react` (đã có trong `package.json`, bản 13): mỗi bảng là một node có danh sách cột, đường nối theo khoá ngoại. Chỉ xem, không sửa cấu trúc (đã chốt 2026-12-03), trừ việc tạo khoá ngoại bằng nút New Foreign Key (bổ sung 2026-12-15).
- **Nền tảng:** chế độ SQL: SQLite, PostgreSQL, MySQL, MariaDB, SQL Server. MongoDB và Redis không có ERD (không có khoá ngoại).
- **Màn hình liên quan:** navbar SQL (menu chuột phải schema/database), cửa sổ ERD mới
- **Tiêu chí chấp nhận:**
  - [ ] **Dữ liệu một lần gọi:** lệnh Rust mới (ví dụ `schemaRelations {connId, schema}`) trả cột (tên, kiểu, NOT NULL), khoá chính và khoá ngoại (kể cả khoá nhiều cột) của mọi bảng trong schema trong một lần gọi, không gọi `tableInfo` lần lượt từng bảng. Go chỉ chuyển tiếp, timeout metadata như `GetSchemaTree`. MySQL, MariaDB, SQL Server cần đọc schema xong ở R1 trước.
  - [ ] **Node bảng:** tên bảng (kèm schema), danh sách cột có đánh dấu PK/FK và kiểu dữ liệu; view không vẽ hoặc vẽ khác bảng (planner đề xuất).
  - [ ] **Đường nối:** nối từ cột FK sang cột được tham chiếu; khoá tự tham chiếu và khoá trỏ sang schema khác hiển thị được.
  - [ ] **Xếp vị trí:** tự xếp bằng `elkjs` (đã chốt 2026-12-03, thêm dependency mới), chạy trong Web Worker để không khoá UI; người dùng kéo bảng được, không lưu vị trí.
  - [ ] **Thao tác:** kéo, zoom, fit view, minimap; double click một bảng mở tab TableStructure của bảng đó; nút Refresh đọc lại schema.
  - [ ] **Hiệu năng:** màn ERD (`@xyflow/react`, `elkjs`) tải lazy, không làm nặng bundle chính; schema nhiều bảng chỉ render phần đang thấy (`onlyRenderVisibleElements`). Ghi lại thời gian đọc + xếp + vẽ cho schema khoảng 200 bảng.
  - [ ] Schema không có bảng hoặc không có khoá ngoại vẫn vẽ đúng (trạng thái rỗng / các bảng rời).
  - [ ] Theme sáng/tối đúng màu app (CSS `@xyflow/react/dist/style.css` chỉnh theo theme); chuỗi mới đủ 7 ngôn ngữ; đúng ở 3 cỡ giao diện.
  - [ ] **Cửa sổ ERD (bổ sung 2026-12-15, kiểu Model Workspace của Navicat):**
    - Chỉ có một cửa sổ ERD, mỗi profile + database + schema là một tab. Mở schema đã có tab thì chuyển sang tab đó; cửa sổ đang mở thì được đưa lên trước.
    - Đóng cửa sổ ERD không ảnh hưởng cửa sổ chính. Đóng cửa sổ chính thì đóng luôn cửa sổ ERD và thoát app. Không lưu/khôi phục tab ERD khi mở lại app.
    - Ngắt kết nối profile: tab ERD của profile vẫn giữ sơ đồ, vẫn kéo/zoom được, hiện thông báo mất kết nối và tắt Refresh, New Foreign Key; kết nối lại thì dùng lại được.
    - Double click bảng: mở tab TableStructure ở cửa sổ chính và đưa cửa sổ chính lên trước.
    - Theme, ngôn ngữ, phông, cỡ giao diện đổi ở cửa sổ chính thì cửa sổ ERD đổi theo.
  - [ ] **Bố cục như Navicat (bổ sung 2026-12-15):**
    - Trên: thanh công cụ. Giữa: sơ đồ. Có minimap và điều khiển zoom.
    - Panel trái: danh sách bảng và khoá ngoại, có ô tìm kiếm; click thì sơ đồ chọn và nhảy tới đối tượng đó.
    - Panel phải: thuộc tính của bảng hoặc khoá ngoại đang chọn, **chỉ xem**. Sửa thuộc tính không thuộc sprint này.
  - [ ] **Tạo khoá ngoại (bổ sung 2026-12-15, làm chung branch `erd_view`):**
    - Thanh công cụ của ERD có nút New Foreign Key, bấm để bật/tắt chế độ nối.
    - Trong chế độ nối: click cột chứa FK, rồi click cột được tham chiếu; có đường nối tạm theo chuột sau lần click đầu; Esc để huỷ. Mỗi lần tạo một cặp cột (không làm khoá nhiều cột).
    - Chọn đủ 2 cột thì mở hộp thoại xác nhận: tên constraint (điền sẵn, sửa được), ON DELETE, ON UPDATE, câu `ALTER TABLE` xem trước. Chỉ chạy khi bấm Create.
    - Thành công thì đóng hộp thoại và ERD tự tải lại, hiện đường nối mới. Lỗi từ database (sai kiểu, cột đích không UNIQUE/PK, dữ liệu vi phạm, thiếu quyền) hiện ngay trong hộp thoại, giữ nguyên nội dung đã nhập.
    - Áp dụng cho PostgreSQL, MySQL, MariaDB, SQL Server. SQLite: nút bị tắt kèm tooltip giải thích không thêm được khoá ngoại vào bảng có sẵn.

### R7: Hint khi gõ query theo từng loại DB
- **Mô tả:** Khi gõ trong tab SQL, editor gợi ý keyword/hàm đúng loại DB của connection và gợi ý schema, table/view, cột (hoặc collection) của database đang connect. Hiện editor chỉ có dialect `postgresql`/`sqlite` (DB khác dùng `StandardSQL`) và chỉ gợi ý tên table/view lấy từ cây, chưa có cột (`SqlEditor.tsx`, `SqlTabDetail.tsx`).
- **Nền tảng:** chế độ SQL (7 DB)
- **Màn hình liên quan:** tab SQL (editor)
- **Tiêu chí chấp nhận:**
  - [ ] **Dialect theo DB:** SQLite, PostgreSQL, MySQL, MariaDB, SQL Server dùng đúng dialect của `@codemirror/lang-sql` (keyword, hàm, kiểu dữ liệu, cách quote tên). Tab chưa gắn connection dùng `StandardSQL`.
  - [ ] **Object của DB đang connect (DB SQL):** gợi ý schema (PostgreSQL `public.`, SQL Server `dbo.`...), table/view và cột; gõ `tbl.` hoặc alias `t.` thì gợi ý cột của bảng đó; hint hiện kiểu dữ liệu của cột (đã chốt 2026-12-03).
  - [ ] **Nguồn dữ liệu:** lần đầu cần hint của một database thì gọi **một** lệnh Rust lấy tên schema, bảng, view, cột và kiểu của cả database, dùng chung với `schemaRelations` của R6 (planner chốt dạng chung). Cache theo profile + database ở FE; Refresh cây hoặc chạy câu DDL thì nạp lại; đổi database của tab thì dùng cache của database đó. Không gọi `tableInfo` từng bảng khi gõ (đã chốt 2026-12-03).
  - [ ] **MongoDB:** gợi ý tên collection sau `db.` và các method (`find`, `findOne`, `aggregate`, `insertOne`, `updateMany`, `deleteOne`, `countDocuments`...) sau `db.<collection>.`; tên collection lấy từ Rust như trên.
  - [ ] **Redis:** gợi ý tên lệnh và cú pháp tham số (theo bản Redis đang connect nếu lấy được, không thì danh sách lệnh cố định); **không** gợi ý key (không SCAN) (đã chốt 2026-12-03).
  - [ ] **Hiệu năng:** gõ không bị khựng với database khoảng 1.000 bảng × 50 cột; nạp hint không chặn editor (hint hiện khi nạp xong); chỉ nạp khi tab đã gắn connection.
  - [ ] Lỗi nạp hint (mất connection, hết thời gian) không làm hỏng editor: vẫn còn hint keyword, không toast lặp lại mỗi lần gõ.
  - [ ] Đúng ở theme sáng/tối và 3 cỡ giao diện; chuỗi mới (nếu có) đủ 7 ngôn ngữ.

## Ngoài phạm vi
- Export/import dữ liệu bảng, sửa cấu trúc bảng (DDL qua giao diện), trừ tạo khoá ngoại ở ERD (R6).
- Build macOS/Linux.

## Ràng buộc / ghi chú
- Theo `CLAUDE.md` mục 8: mọi việc với DB người dùng do Rust làm, Go chỉ là interface.
- **Chia Go/Rust (đã chốt 2026-12-03, người dùng yêu cầu chuyển sang Rust mọi phần làm được trong R1–R6; phần S3 không đổi ở sprint này):**
  - R1: Rust làm connect, `listDatabases`, `schemaTree`, `tableInfo`, `tableRows`, execute/fetch và quy đổi kết quả MongoDB/Redis cho 5 DB còn lại. Go giữ kiểm/lưu config profile và mã hoá secret (CRUD nhẹ), còn lại chỉ chuyển tiếp.
  - R2: Rust sinh câu INSERT/UPDATE/DELETE từ `ChangeSet` theo từng dialect (quote tên, tìm dòng theo PK hoặc mọi cột), chạy trong transaction, rollback khi lỗi và từ chối khi connection read-only. FE chỉ gửi `ChangeSet`, Go chỉ chuyển tiếp; không sinh SQL ở FE hay Go.
  - R3: sửa tại lớp đang chứa code lỗi, không chuyển lớp.
  - R5: `s3b_file.dll` đọc, dò/đổi encoding, kiểm file bị sửa và ghi file cho mọi đuôi mới. Go giữ hộp thoại Open/Save, sự kiện kéo thả và lọc đuôi file thả vào (việc nhẹ, không đọc đĩa, không nạp DLL chỉ để so đuôi).
  - R6: Rust đọc quan hệ cả schema (`schemaRelations`). Xếp vị trí bằng `elkjs` ở frontend (Web Worker), không làm ở Rust.
  - R7: Rust đọc danh sách schema/bảng/cột/collection (và danh sách lệnh Redis nếu lấy từ server). FE giữ CodeMirror completion và cache; Go chỉ chuyển tiếp.
- Plan chi tiết R1 đã có ở `sprints/sprint-19/plan.md` mục 10.13 và các câu Q25–Q36 đã chốt.
- Test DB thật chạy với `test-env/docker-compose-db.yml`, `S3B_REQUIRE_DB=1`.
- Chưa xác minh từ sprint-19 (test tay): TC-R1-33/34 (bản dịch, WebView2, DPI 125/150%), hộp thoại chọn file native, NSIS/portable có DLL, Go `-race` của #46.

## Câu hỏi đã biết
- Thứ tự làm và chia branch giữa R1–R7 (R4–R7 làm sau R1; R7 dùng chung lệnh Rust với R6 nên làm cùng hoặc ngay trước R6; sprint quá tải thì hoãn R6).
- R7: cách gợi ý cho MongoDB/Redis trong CodeMirror (completion source riêng, ngôn ngữ editor nào cho MongoDB/Redis); SQL Server có dialect sẵn trong `@codemirror/lang-sql` không (`MSSQL`), MariaDB dùng chung `MySQL`/`MariaSQL`.
- R6: API `@xyflow/react` 13 chưa xác minh có khác bản 12 không, tra https://reactflow.dev trước khi lập plan; cách chạy `elkjs` trong Web Worker với Vite 8 và WebView2.
- R5: syntax highlight/ngôn ngữ editor có đổi theo đuôi file (`.js`, `.redis`) không, hay theo provider của connection như hiện nay.
- R2 có áp dụng cho MongoDB/Redis không, hay chỉ DB SQL.
- R3: mục nào thực sự cần sửa, mục nào giữ là known issue.
