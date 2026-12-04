# code-reviewer — SP-21/mysql_mssql_connect — N2, N3, N12, B2, F3, F4 — vòng 1 — 2026-12-04
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mysql_mssql_connect/008-verifier.md, 009-rust-tester.md
## Cần xử lý

### B1 [high] MariaDB: `tableInfo` trả CHECK trùng hoặc sai biểu thức khi bảng khác trong cùng database có CHECK cùng tên
- Vị trí: [schema.rs:259-265](rust/src/drivers/mysql/schema.rs#L259)
- Vấn đề: `CHECK_CONSTRAINTS` được nối chỉ theo `CONSTRAINT_SCHEMA` + `CONSTRAINT_NAME` (đúng chữ của plan N2 bước 4). Với MySQL, tên CHECK là duy nhất trong schema nên đúng. Với MariaDB thì tên CHECK chỉ duy nhất **trong bảng**: CHECK cấp bảng không đặt tên được đặt tự động `CONSTRAINT_1`, `CONSTRAINT_2`... theo từng bảng; CHECK cấp cột lấy tên cột. Vì vậy hai bảng cùng có CHECK không tên (hoặc cùng có CHECK trên cột `price`) sẽ làm LEFT JOIN nhân dòng.
- Kịch bản (đã chạy thử trên container `mariadb:11.4.13` tạm, đã xoá): `create table a(x int, check (x>0)); create table b(y int, check (y<5));` rồi chạy đúng truy vấn ở dòng 259 cho bảng `a` → 2 dòng `CONSTRAINT_1` với biểu thức `` `y` < 5 `` và `` `x` > 0 ``. `create table c(price int check (price>0)); create table e(price int check (price<100));` → bảng `c` có 2 CHECK `price`. Tab Structure > Constraint của MariaDB hiện CHECK của bảng khác. Đây là kiểu schema hay gặp (CHECK không đặt tên).
- Phương án sửa:
  1. `rust/src/drivers/mysql/schema.rs` → `table_info`: chọn câu SQL theo loại server. MariaDB có cột `CHECK_CONSTRAINTS.TABLE_NAME`, MySQL 8 thì không có (đã thử: MySQL 8.4 báo `ERROR 1054 Unknown column 'cc.TABLE_NAME'`), nên không dùng được một câu chung.
  2. Nhận biết MariaDB bằng `conn.server_version().0 >= 10`. `mysql_async` 0.37 lấy version MariaDB từ handshake (bỏ tiền tố `5.5.5-`) nên MariaDB 10/11/12 cho major ≥ 10, còn MySQL là 5/8/9. Không dựa vào tên driver vì người dùng có thể chọn provider `mysql` cho server MariaDB. Ghi comment một dòng giải thích vì sao.
  3. Thêm điều kiện nối cho nhánh MariaDB:
  ```rust
  // trước
  "... LEFT JOIN information_schema.CHECK_CONSTRAINTS cc \
     ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME \
   WHERE ..."
  // sau: hai hằng chỉ khác phần ON; MariaDB thêm `AND cc.TABLE_NAME = tc.TABLE_NAME`
  // (tên CHECK của MariaDB chỉ duy nhất trong bảng, MySQL thì duy nhất trong schema và không có cột TABLE_NAME).
  let con_sql = if conn.server_version().0 >= 10 { CONSTRAINTS_SQL_MARIADB } else { CONSTRAINTS_SQL_MYSQL };
  ```
  Đọc `server_version()` trước lời gọi `exec` vì `exec` mượn `&mut Conn`. Phần ánh xạ dòng giữ nguyên.
- Phương án khác: thử câu MariaDB trước, gặp lỗi 1054 thì chạy câu MySQL. Không chọn vì trên MySQL lần gọi nào cũng tốn thêm một vòng mạng và một lỗi.
- Test cần thêm/sửa (`rust/tests/mysql_schema.rs`, chạy cho cả mysql và mariadb qua `both!`): trong `setup` tạo thêm hai bảng, mỗi bảng có một CHECK cấp bảng không tên (`check (x>0)`, `check (y<5)`), và hai bảng có CHECK cấp cột trên cùng tên cột (`price`). Assert `tableInfo` của từng bảng có đúng 1 constraint `CHECK`, và `expression` chứa đúng cột của bảng đó (`x` chứ không phải `y`).
- Tiêu chí xong: trên Docker mariadb, `tableInfo` bảng `a` trả đúng 1 CHECK với expression chứa `x`; test mysql (8.x) vẫn pass, không có lỗi 1054.
- Ghi chú plan: chữ "nối theo `CONSTRAINT_SCHEMA`+`CONSTRAINT_NAME`" ở plan N2 bước 4 sai với MariaDB; orchestrator nên ghi lại chỗ lệch này khi duyệt.
- Agent sửa: `rust-native` (+ `rust-tester`)

### B2 [medium] Đổi loại DB qua SQLite (hoặc sửa profile SQLite sang loại mạng) giữ cổng mặc định của loại khác — **Cần người dùng quyết**
- Vị trí: [DbProfileModal.tsx:77-87](frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx#L77), test [DbProfileModal.test.tsx:248](frontend/src/test/pages/sql/modals/dbProfile/DbProfileModal.test.tsx#L248)
- Vấn đề: khi `previous === 'sqlite'` thì điều kiện không bao giờ đúng, trừ khi cổng rỗng. Form SQLite vẫn mang cổng ẩn: `getDefaultDbProfileForm` và `toFormValues` của profile SQLite đặt sẵn 5432, hoặc cổng của loại đã chọn trước đó. Kết quả là cổng mặc định của loại cũ bị giữ lại.
- Kịch bản:
  - (a) Tạo profile: mặc định PostgreSQL 5432 → chọn SQLite → chọn MySQL → cổng 5432.
  - (b) Sửa một profile SQLite đã ngắt kết nối sang SQL Server → cổng 5432.
  - (c) MySQL → SQLite → SQL Server → 3306. Test dòng 248 đang assert đúng hành vi này.
  - Tiêu chí của plan F3 ("chọn MySQL → port 3306") không đạt ở (a) và (b). Plan không nói trường hợp loại cũ là SQLite, nên agent đã tự chọn cách hiểu theo chữ.
- Lựa chọn:
  1. **(Recommended)** Loại cũ là SQLite thì đổi cổng nếu cổng đang là cổng mặc định của **bất kỳ** loại mạng nào; cổng người dùng tự gõ (ví dụ 15432) vẫn giữ:
     ```ts
     const isDefault = (p: number | string) =>
       previous === 'sqlite' ? Object.values(DEFAULT_PORTS).includes(Number(p)) : p === DEFAULT_PORTS[previous];
     if (port === '' || isDefault(port)) form.setFieldValue('port', DEFAULT_PORTS[next]);
     ```
     Nếu muốn tránh `Object.values` thì đặt hằng module `const DEFAULT_PORT_SET = new Set(Object.values(DEFAULT_PORTS))`.
  2. Giữ như hiện tại (đi qua SQLite thì giữ cổng); chỉ cập nhật tiêu chí trong plan.
- Test cần thêm/sửa (nếu chọn 1): sửa test dòng 248 thành MySQL → SQLite → SQL Server ra `1433`. Thêm: PG 15432 → SQLite → MySQL vẫn giữ `15432`; sửa profile SQLite → MySQL ra `3306`.
- Tiêu chí xong: kịch bản (a) và (b) ra cổng mặc định của loại mới; cổng tự gõ vẫn giữ; RG-F3-01 (mở modal tạo ra PostgreSQL 5432) vẫn pass.
- Agent sửa: `react-frontend` (+ `react-tester`)

### Low (không chặn)
- Q1 [low] [dbObjectSource.ts:108](frontend/src/pages/sql/utils/dbObjectSource.ts#L108): nhánh `flat` chép lại nguyên object node database của nhánh dưới → gộp thành một return với `children: flat ? (nodes[0]?.children ?? []) : nodes`. Agent: `react-frontend`
- C1 [low] [SqlTabDetail.tsx:67](frontend/src/pages/sql/components/SqlTabDetail.tsx#L67): comment vẫn ghi "PostgreSQL: database đăng nhập..." dù code nay dùng `isMultiDatabase` → đổi thành "DB nhiều database:". Agent: `react-frontend`
- C2 [low] [module.go:204](internal/modules/db/module.go#L204): "(bỏ template và database không cho kết nối)" chỉ đúng với PostgreSQL. [submodule_profile_mng.go:39](internal/modules/db/submodule_profile_mng.go#L39) và [submodule_profile_mng.go:42](internal/modules/db/submodule_profile_mng.go#L42) vẫn ghi "hồ sơ postgres"/"của postgres" → đổi thành "provider mạng". Agent: `go-backend`
- Q2 [low] [.vscode/settings.json](.vscode/settings.json): thêm cấu hình Markdown Preview Enhanced, không thuộc task nào trong plan → để ngoài commit của branch (nếu là chỉnh sửa riêng của người dùng thì người dùng tự giữ). Agent: không (orchestrator/git-flow khi commit)
- B3 [low, chưa xác minh] [schema.rs:345](rust/src/drivers/mysql/schema.rs#L345): `SHOW CREATE VIEW` cần quyền `SHOW VIEW`; user chỉ có `SELECT` trên view thì cả `tableInfo` lỗi thay vì chỉ thiếu `ddl`. Cần thử với user giới hạn quyền; nếu đúng thì lỗi của riêng bước DDL nên thành `ddl: None`. Agent: `rust-native`

## Kết quả

### Đánh giá các điểm bên gọi yêu cầu
- Test cũ bị sửa ngoài danh sách plan (DbProfiles.test.tsx, dbTreeStore.test.ts, dbProfileStore.test.ts, sqlFormat.test.ts, rust/tests/mysql.rs, mssql.rs, dispatch_open.rs): **hợp lệ**.
  - FE: chỉ thêm `provider: 'postgres'` và tham số thứ 4 của `buildDatabaseNodes` (do đổi chữ ký theo plan F4), hoặc thêm case/mở rộng `toEqual` cho provider mới. Assert cũ không bị nới.
  - Rust: `mysql.rs`/`mssql.rs` trước đây assert `schemaTree` là `invalidRequest`; hành vi này nay sai theo R1. Phần hợp đồng còn lại (thiếu `schema` vẫn là `invalidRequest`, connection dùng tiếp được) vẫn giữ. `dispatch_open.rs` đổi vòng lặp sang `["mongodb", "redis"]` vẫn assert đúng RG-N2-02, và thêm test cho mysql/mariadb/sqlserver.
  - Planner bỏ sót các file này ở "Test cũ được phép sửa". Orchestrator nên ghi nhận để dòng FAIL "Test cũ nguyên trạng" của 008 được đóng.
- Lệch plan F3:
  - `SegmentedControl` → `SelectInput`: chấp nhận. Mục "UI 3 cỡ" của plan đã ghi "Select loại DB dùng wrapper input sẵn có". Cùng wrapper với ô SSL mode trong modal nên rủi ro 3 cỡ thấp. Agent đã ghi "chưa xem tay" đúng quy ước; đưa vào danh sách test tay.
  - `FLAT_PROVIDERS` không export: chấp nhận (knip chặn export thừa); test phủ qua `buildTreeNodes(..., true)`/`buildDatabaseNodes`.
- N12 `tls.rs`: có 2 `#[allow(deprecated)]` cấp hàm (`install_provider`, `provider`), mỗi chỗ có comment lý do ngay trên. Comment thứ hai ("Giữ `ring` có chủ ý, lý do như `install_provider`.") đúng plan bước 2. `mssql_provider.rs` đặt `allow` trên câu `let`, có comment. Không có `allow` cấp file/crate. Provider vẫn `ring`.

### Checklist review của branch
- Bất biến: Go không chạy SQL; Rust truy vấn catalog theo gom (MySQL: cây 3 câu + `DATABASE()`, tableInfo 5 câu + DDL; SQL Server: cây 3 câu, tableInfo 6 câu), không N+1. Tên định danh ghép vào SQL luôn qua `quote_ident` (`SHOW CREATE`, `SELECT *`), còn lại truyền bằng tham số `?`/`@P1`. Không có log mới.
- Rủi ro: 7 phép so provider đã thay bằng `multiDatabase` với cùng chiều logic, không đổi thứ tự lock (race #46/#58 giữ nguyên). SQL Server `TableRows` chạy trên kết nối tab TableStructure, `SELECT` không làm phiên bẩn; metadata chạy trên kết nối chính rồi `release_if_stale` đúng chỗ.
- Không được đổi: `submodule_query_mng.go`, `common.rs`, `DbTreeRow.tsx`, `DbProfiles.tsx`, `sqlTabStore.ts` không có trong diff.

### Hành vi cũ (đọc code)
| Mã | Kết quả |
|---|---|
| RG-N2-01 | giữ: đường `execute`/`fetch` MySQL không đổi (`drive` chỉ đổi visibility) |
| RG-N2-02 | giữ: `supported_by` chỉ thêm mysql/mariadb/sqlserver; mongodb/redis vẫn bị chặn, có test |
| RG-N3-01 | giữ: `execute` SQL Server, `in_tx`/`cancel_safe`/`reset_notice` không đổi |
| RG-N12-01 | giữ: thân `install_provider`/`provider` không đổi |
| RG-B2-01 | giữ: postgres database rỗng → `defaultDatabases["postgres"]` = `postgres` |
| RG-B2-02 | giữ: `dbConnOf` SQLite trả `main.connId` |
| RG-B2-03 | giữ: `open` bọc `openError` cho mọi driver khác sqlite |
| RG-F3-01 | giữ: form mặc định `postgres` + `DEFAULT_PORTS.postgres` |
| RG-F3-02 | giữ: `showKeepPassword`, `secret: values.password` không đổi |
| RG-F4-01 | giữ: `flat=false` cho sqlite/postgres, cây như cũ |
| RG-F4-02 | giữ: `loginDb` null với sqlite nên không có combobox |
| RG-F4-03 | giữ: `dbTypeToDialect` vẫn trả `dbType ?? 'sql'` cho postgresql/sqlite/null |

### Kiểm chứng đã chạy
- B1: container tạm `mariadb:11.4.13` và `mysql:8.4.13` (đã dừng, `--rm`): tái hiện lỗi trên MariaDB; câu sửa có `cc.TABLE_NAME` chạy đúng trên MariaDB và báo lỗi 1054 trên MySQL (lý do phải tách nhánh).
- Không chạy lại build/lint/test (verifier 008 đã chạy; 009 đã sửa test flaky `mssql_schema`/`mysql_schema`).
- Còn mở từ verifier: đo `db-bench` bị BỎ QUA (execution policy PowerShell), là mục của verifier hoặc người dùng đo tay, không thuộc review code.

### Kế hoạch sửa
1. rust-native: B1 (B3 nếu xác minh được)
2. go-backend: C2 (low, tuỳ chọn)
3. react-frontend: B2 (sau khi người dùng chọn), Q1, C1 (low)
4. rust-tester: test cho B1 (mysql_schema.rs, CHECK không tên/trùng tên cột trên MariaDB)
5. react-tester: test cho B2 (sửa DbProfileModal.test.tsx:248, thêm 2 case)
- Cần người dùng quyết trước: B2
- Bỏ qua được (low, không chặn): Q1, Q2, C1, C2, B3

### Vấn đề có sẵn
- không có

### Cần cập nhật CLAUDE.md
- không có

Kết luận: CHƯA ĐẠT, chặn bởi B1 (high), B2 (medium, cần người dùng quyết) và dòng FAIL "Test cũ nguyên trạng" của 008 (cần orchestrator ghi nhận là hợp lệ).
<!-- end -->
