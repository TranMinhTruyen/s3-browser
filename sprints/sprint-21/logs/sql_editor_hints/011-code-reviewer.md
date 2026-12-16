# code-reviewer — SP-21/sql_editor_hints — N9, N10, N11, B6, F11, F12, RG — vòng 1 — 2026-12-14
- Trạng thái: XONG (CHƯA ĐẠT: P1, B1, B2, B3, C1, T1)
- Phản hồi log: 008-verifier.md, 010-verifier.md (không chạy lại bộ kiểm)
## Cần xử lý

### P1 [high] `schemaMetadata` MySQL/MariaDB mất 7–14 s với 1.000 bảng × 50 cột, có thể quá 30 s khi lớn hơn
- Vị trí: [schema.rs](../../../../rust/src/drivers/mysql/schema.rs) hàm `schema_metadata`, câu `SELECT c.TABLE_NAME ... FROM information_schema.COLUMNS c JOIN information_schema.TABLES t ... LEFT JOIN information_schema.KEY_COLUMN_USAGE k`.
- Vấn đề: join các view của `information_schema` với nhau: server phải dựng/tra lại metadata theo từng bảng hoặc từng cột, không dùng được lọc `TABLE_SCHEMA = <hằng>` ở các bảng trong.
- Chi phí (đo trên container tạm, gồm khoảng 0,25 s của `docker exec`):

| Server | Dữ liệu | Câu hiện tại | 3 câu tách rời (TABLES + COLUMNS + KEY_COLUMN_USAGE) |
|---|---|---|---|
| MariaDB 11.4.13 | 1.000 × 50 | 13,1–13,9 s | 0,27 + 0,50 + 0,35 s |
| MySQL 8.4.13 | 1.000 × 50 | 5,9–7,0 s | 0,30 + 0,59 + 0,38 s |
| MySQL 8.4.13 | 3.000 × 50 | 19,6 s | (chưa đo đủ bộ; COLUMNS join TABLES 2,0 s, PK 0,7 s) |

  `metaTimeout` là 30 s (module.go:108): database lớn hơn nữa thì hint thành `error` và không nạp lại. Lệnh chạy trên connection cây của database (actor tuần tự) nên `GetTableInfo`/`GetSchemaTree` phải chờ; chạy lại sau mỗi DDL và Refresh. Tester chỉ đo PostgreSQL.
- Phương án sửa (chỉ trong `mysql/schema.rs::schema_metadata`, không đổi output):
  1. Câu 1: `SELECT TABLE_NAME, TABLE_TYPE FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY BINARY TABLE_NAME` → dựng `tables` (cột rỗng, `view` như hiện tại) và `pos: HashMap<String, usize>` ngay tại đây.
  2. Câu 2: `SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? ORDER BY BINARY TABLE_NAME, ORDINAL_POSITION` → thêm cột vào `tables[pos]` với `pk: 0` (bảng không có trong `pos` thì bỏ).
  3. Câu 3 (thay câu FK): `SELECT TABLE_NAME, CONSTRAINT_NAME, COLUMN_NAME, ORDINAL_POSITION, REFERENCED_TABLE_SCHEMA, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = ? AND (CONSTRAINT_NAME = 'PRIMARY' OR REFERENCED_TABLE_NAME IS NOT NULL) ORDER BY BINARY TABLE_NAME, BINARY CONSTRAINT_NAME, ORDINAL_POSITION`. Ba cột `REFERENCED_*` đọc bằng `Option<String>`; `None` là dòng PK → đặt `pk = ORDINAL_POSITION` cho cột cùng tên trong bảng; `Some` → FK.
  4. Gom FK nhiều cột bằng `match fks.last_mut() { Some(fk) if fk.name == constraint => push, _ => push mới }` như `sqlserver/schema.rs`; bỏ biến `last` và điều kiện `!fks.is_empty()`.
  5. Bỏ bảng không có cột nào đọc được là không cần: giữ bảng với `columns: []`.
- Phương án khác: giữ join, lấy PK từ `COLUMN_KEY`: không có vị trí trong khoá, và MariaDB vẫn mất 6,2 s vì join `TABLES`.
- Lệch plan: N10 ghi "2 truy vấn"; đổi thành 3 (vẫn trong mức "≤ 4 truy vấn, không N+1" của N9). Xem "Báo cho planner".
- Test cần thêm: `rust/tests/mysql_metadata.rs` thêm case 1.000 × 50 ghi `elapsed` cho cả `mysql`, `mariadb` (như `postgres_metadata.rs`; dùng cột `int`, vì 49 cột `varchar(50)` làm MariaDB báo row size too large). Giữ nguyên assert hiện có (PK nhiều cột, FK nhiều cột, tự tham chiếu, view).
- Tiêu chí xong: `elapsed` < 2 s trên cả hai server; test cũ của file pass nguyên trạng.
- Agent sửa: `rust-native` (+ `rust-tester`)

### B1 [high] Mở database lỗi thì tab tự mở lại lần nữa, hiện hai toast lỗi
- Vị trí: [SqlTabDetail.tsx](../../../../frontend/src/pages/sql/components/SqlTabDetail.tsx) effect dùng `autoOpenedRef`.
- Vấn đề: `autoOpenedRef` chỉ được ghi khi effect thấy `ready` hoặc khi chính effect mở. Lượt mở do nơi khác khởi động (`onChangeSelectDatabase`, `loadTree` mở database đăng nhập, người dùng mở trên cây) đặt `loading` đồng bộ nên effect chỉ thấy `loading` và không ghi ref. Lượt đó lỗi → `dbs[db]` bị xoá → `closed`, ref vẫn khác khoá → `openDatabase` lần hai. Vi phạm dòng "rủi ro" đầu tiên của Checklist review (chỉ một toast) và C2.
- Kịch bản: PostgreSQL đã kết nối, tab đang dùng `postgres`; chọn ở combobox một database không có quyền CONNECT → `OpenDatabase` gọi 2 lần, 2 toast lỗi. Tương tự: người dùng đóng database khi đang `loading` ngay sau khi chọn → tab tự mở lại.
- Phương án sửa: ghi ref ở mọi trạng thái đã biết.
  ```ts
  // trước
  const key = `${selectedProfileId}|${effectiveDb}`;
  if (dbStatus === 'ready') {
    autoOpenedRef.current = key;
    if (!hintStatus) void ensureHints(selectedProfileId, provider, effectiveDb);
  } else if (dbStatus === 'closed' && effectiveDb !== null && autoOpenedRef.current !== key) {
    autoOpenedRef.current = key;
    void useDbTreeStore.getState().openDatabase(selectedProfileId, effectiveDb);
  }
  // sau
  if (!dbStatus) return; // cây chưa ready: giữ nguyên ref
  const key = `${selectedProfileId}|${effectiveDb}`;
  // `loading` cũng tính là đã mở: lượt mở do combobox hoặc cây khởi động mà lỗi thì không mở lại.
  const alreadyOpened = autoOpenedRef.current === key;
  autoOpenedRef.current = key;
  if (dbStatus === 'ready') {
    if (!hintStatus) void ensureHints(selectedProfileId, provider, effectiveDb);
  } else if (dbStatus === 'closed' && effectiveDb !== null && !alreadyOpened) {
    void useDbTreeStore.getState().openDatabase(selectedProfileId, effectiveDb);
  }
  ```
- Test cần thêm (`SqlTabDetail.test.tsx`, dùng `openDatabase` thật, mock IPC): (a) tab trên `postgres` `ready`, chọn `sales` ở combobox, `OpenDatabase` trả lỗi → `OpenDatabase` gọi đúng 1 lần cho `sales`; (b) `loading` → `closed` khi chưa từng `ready` → `openDatabase` không được gọi; (c) test sẵn có "ngắt rồi kết nối lại thì mở lại" vẫn pass. Test "opens its closed database exactly once" hiện chỉ giả lập lượt mở do effect khởi động nên không bắt được.
- Tiêu chí xong: a và b pass; bỏ dòng ghi ref ở `loading` thì a fail.
- Agent sửa: `react-frontend` (+ `react-tester`)

### B2 [medium] Tải lại schema lỗi thì hint lỗi bị giữ lại, mở lại database vẫn chỉ có keyword
- Vị trí: [dbTreeStore.ts](../../../../frontend/src/pages/sql/stores/dbTreeStore.ts) `loadDbSchemas`, nhánh `if (!schemas)`.
- Vấn đề: nhánh này đóng database (gọi `CloseDatabase`, xoá `dbs[database]`) nhưng không gọi `invalidateHints`, khác `closeDatabase`.
- Kịch bản: Refresh profile khi mạng chập chờn. Sau `listDatabases`, cây `ready` và `dbs.demo` còn `ready` nên editor gọi `ensureHints` song song với `loadDbSchemas`; cả hai lỗi → `demo` đóng, entry hint = `error`. Người dùng mở lại `demo` thành công → `hintStatus` là `error` → không nạp, editor chỉ có keyword tới khi Refresh lần nữa. Trái C2 ("cho tới khi database được mở lại").
- Phương án sửa: trong nhánh `if (!schemas)`, sau `set(...)` và trước `return false`, thêm `useSqlHintStore.getState().invalidateHints(profileId, database);`. Không đổi `openDatabase`: lượt mở lỗi trước đó chưa có entry nào.
- Test cần thêm (`dbTreeStore.test.ts`, mục "editor hints (R7)"): `refreshProfile` với `dbs.demo` `ready`, `GetSchemaTree` lỗi, đặt sẵn `hints['<id>|demo'] = { status: 'error', meta: null }` trong lúc tải → sau đó entry không còn và `dbs.demo` không còn tại lúc gọi `invalidateHints`.
- Tiêu chí xong: mở lại `demo` sau kịch bản trên thì `GetSchemaMetadata` được gọi lại.
- Agent sửa: `react-frontend` (+ `react-tester`)

### B3 [medium] SQLite có virtual table thiếu module thì mất toàn bộ gợi ý bảng/cột (trước đây vẫn có tên bảng)
- Vị trí: [schema.rs](../../../../rust/src/drivers/sqlite/schema.rs) `schema_metadata`, câu cột của `'table'`.
- Vấn đề: `pragma_table_xinfo` phải nạp module của virtual table; thiếu module thì cả câu lỗi. Code chỉ có đường lùi cho view. Trước branch này tên bảng lấy từ `schemaTree` (không nạp module) nên file như vậy vẫn gợi ý được tên bảng: đây là hồi quy.
- Kịch bản: mở file SpatiaLite (bảng `SpatialIndex` dùng module `VirtualSpatialIndex`). Đã chứng minh câu SQL bằng SQLite 3.50 với bảng `CREATE VIRTUAL TABLE g USING nomod(x)`: câu hiện tại báo `no such module: nomod`; thêm điều kiện loại virtual table thì chạy được, `pragma_foreign_key_list` không lỗi.
- Phương án sửa:
  1. `columns_sql` nhận thêm điều kiện (`extra: &str`).
  2. Câu cột của `'table'` lỗi mà `cancel` chưa bật → chạy lại với `AND m.sql NOT LIKE 'CREATE VIRTUAL TABLE%'`, rồi thêm các virtual table với `columns: []` lấy từ `SELECT m.name FROM main.sqlite_schema m WHERE m.type = 'table' AND m.sql LIKE 'CREATE VIRTUAL TABLE%' AND {USER_OBJECT}`.
  3. Sắp `tables` theo tên **trước** vòng FK (đang dùng `binary_search_by`).
  4. Tách hàm nhỏ đọc tên và dựng `MetaTable` không cột, dùng chung cho đường lùi của view (bỏ luôn bản chép điều kiện `sqlite\_%` ở câu tên view, dùng `USER_OBJECT`).
- Test cần thêm (`rust/tests/sqlite_metadata.rs`): tạo `a(id PK)`, `b(a_id REFERENCES a)`; `PRAGMA writable_schema=1`, chèn vào `sqlite_master` dòng `('table','g','g',0,'CREATE VIRTUAL TABLE g USING nomod(x)')`, mở lại file → `a`, `b` đủ cột, FK của `b` còn, `g` có `columns: []`, thứ tự `a, b, g`.
- Tiêu chí xong: test trên pass; case view hỏng hiện có vẫn pass.
- Agent sửa: `rust-native` (+ `rust-tester`)

### C1 [medium] `redisCommands.ts`: 2 summary sai chữ, cú pháp `XADD` không khớp bản Redis nào
- Vị trí: [redisCommands.ts](../../../../frontend/src/pages/sql/utils/redisCommands.ts).
- Đã đối chiếu cả 93 lệnh với `COMMAND DOCS` của container `redis:7.4.12` (dựng cú pháp theo đúng quy tắc N11) và các trang redis.io của `SPOP`, `LREM`, `SET`, `XADD`. Danh sách lệnh đúng plan (93). Lệch đúng 3 lệnh:

| Lệnh | Đang có | Phải là |
|---|---|---|
| `LREM` summary | Removes elements from a list. Deletes the list if all elements were removed. | `Removes elements from a list. Deletes the list if the last element was removed.` (server và redis.io giống nhau) |
| `SPOP` summary | Returns a random member from a set after removing it. ... | `Returns one or more random members from a set after removing them. Deletes the set if the last member was popped.` (server và redis.io giống nhau) |
| `XADD` syntax | có `[KEEPREF \| DELREF \| ACKED]` (Redis 8.2) | `XADD key [NOMKSTREAM] [<MAXLEN \| MINID> [= \| ~] threshold [LIMIT count]] <* \| id> field value [field value ...]` |

- Vì sao lấy theo 7.4: danh sách này chỉ hiện khi server < 7 hoặc chặn `COMMAND DOCS`; tuỳ chọn của 8.x gây lỗi cú pháp trên server đó. Trang redis.io hiện tại theo 8.6 (`SET` có thêm `IFEQ`..., `XADD` có thêm `IDMP`), còn plan N11/F12 lấy ví dụ `SET` dạng 7.4.
- Phương án sửa: sửa 3 chỗ theo bảng; đổi comment của `ROWS` thành "chữ theo `COMMAND DOCS` của Redis 7.4 (cùng nội dung redis.io/docs/latest/commands cho bản đó)". Các lệnh khác giữ nguyên.
- Test cần thêm (`redisCommands.test.ts`): so `names` đúng bằng 93 tên trong plan F12 bước 2 và đã sắp theo tên (hiện chỉ kiểm 30 tên có mặt); assert nguyên văn 3 dòng trên.
- Agent sửa: `react-frontend` (+ `react-tester`)

### T1 [medium] Thiếu case plan yêu cầu cho N11 và F12
- N11 (plan "Case mới" và tiêu chí xong): `COMMAND DOCS` lỗi → `commands: null`, và huỷ → `cancelled`. `002-rust-tester.md` tự ghi là chưa phủ; nhánh lỗi là lý do danh sách cố định ở FE tồn tại.
  - Thêm vào `rust/tests/unit/drivers/redis/actor.rs` với `Fake::start`: `COMMAND` trả `-ERR unknown command` → `Ok`, `schemas` rỗng, `commands` là `None`; `COMMAND` trả `Answer::Hang` rồi huỷ → `Err` mã `cancelled`.
- F12: "invalidate không lặp khi tải thêm trang" không có test trong `SqlTabDetail.test.tsx`.
  - Thêm: chạy trả 2 statement `[create table..., select ... (cursorId, done: false)]`, gọi `onLoadMore` để `statements` đổi mà `runId` giữ nguyên → `invalidateHints` vẫn đúng 1 lần.
- Agent sửa: `rust-tester`, `react-tester`

### Phát hiện low (không chặn)
- Q1 [low] [schema.rs](../../../../rust/src/drivers/postgres/schema.rs) `schema_metadata`: `JOIN pg_attribute` làm mất bảng không có cột (`CREATE TABLE t()` hợp lệ ở PostgreSQL) → không có trong gợi ý và sau này trong ERD. Sửa: `LEFT JOIN pg_attribute`, đọc `attname` bằng `Option` và chỉ thêm cột khi có. Agent: `rust-native`.

### Báo cho planner
- N10 bước 1: đổi "2 truy vấn" MySQL/MariaDB thành 3 truy vấn không join (P1).
- F11 bước 4: danh sách nơi gọi `invalidateHints` thiếu nhánh lỗi của `loadDbSchemas` (B2).
- F12 bước 5: điều kiện ghi `autoOpenedRef` bỏ sót trạng thái `loading` (B1; code làm đúng chữ của plan nhưng trái C2 và Checklist review).
- N9 bước 4: thêm đường lùi cho virtual table thiếu module (B3); ghi chữ ký có `cancel: &AtomicBool`.
- F12 bước 2: ghi mốc chữ là Redis 7.4, không phải trang redis.io hiện tại (C1).

### Kế hoạch sửa
1. rust-native: P1, B3 (Q1 nếu tiện)
2. react-frontend: B1, B2, C1
3. rust-tester: test cho P1, B3, T1 (phần N11)
4. react-tester: test cho B1, B2, C1, T1 (phần F12)
- Báo cho planner trước: 5 mục trên (chỉ chỉnh chữ plan, không đổi hợp đồng §4.1.3, §4.2.4)
- Cần người dùng quyết trước: không có
- Bỏ qua được: Q1

## Kết quả
- Điểm 1, tham số `cancel: &AtomicBool` của `sqlite::schema::schema_metadata`: chấp nhận, không cần sửa. Plan yêu cầu kiểm cờ huỷ ở nhánh view hỏng nhưng thiếu tham số; không có nó thì câu bị ngắt sẽ rơi vào đường lùi và request đã huỷ vẫn chạy tiếp. Cùng kiểu với `SchemaError::into_db(&AtomicBool)`, hàm chỉ có một nơi gọi (`sqlite/actor.rs`).
- Điểm 2, chữ trong `redisCommands.ts`: xem C1 (90/93 lệnh khớp nguyên văn Redis 7.4.12).
- Checklist review đã đi qua:
  - Bất biến đạt: `signal.aborted` sau `await` trong `sqlHintStore`; nạp hint dùng `showMessage: false`; namespace nhớ bằng `WeakMap`; không N+1 ở Rust; Go chuyển raw JSON. `Object.freeze(meta)` chặn immer duyệt sâu.
  - Method: 14 collection, `getCollection` + 4 db, 5 con trỏ, 7 hàm giá trị trùng `shell.rs`. Nhánh d, e chỉ đi theo `parent`/`firstChild`, dừng được, chịu được node `null`.
  - Quote tên đúng với `lang-sql` đang cài (`addNamespaceObject`, `completeFromSchema`).
  - File "không được đổi" (`useSqlRunner.ts`, `FindReplacePanel.tsx`, `sqlFormat.ts`, `command.rs`, `shell.rs`, `dbConnOf`) không có trong diff. `COLUMNS_SQL` của SQL Server cho ra đúng chuỗi cũ.
  - `frontend/e2e/sql.spec.ts` không có trong diff vì HEAD (PR #72) đã dùng combobox; không phải bỏ sót.
- RG: RG-N9-01..02, RG-N10-01, RG-N11-01, RG-B6-01, RG-F11-01..02, RG-F12-01..05 giữ hành vi cũ theo code. RG-F12-04 có test thật qua `closeDatabase` + `refreshProfile`.
- Đã chạy: script đối chiếu Redis và script SQLite trong thư mục tạm; hai container tạm `mariadb:11.4.13`, `mysql:8.4.13` (đã dừng và tự xoá). Không đụng dữ liệu của container test. SQL Server chưa đo hiệu năng 1.000 × 50.

**Kết luận**: CHƯA ĐẠT, chặn bởi P1, B1, B2, B3, C1, T1 và mục "Báo cho planner".
<!-- end -->
