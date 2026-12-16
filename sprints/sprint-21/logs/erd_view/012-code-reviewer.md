# code-reviewer — SP-21/erd_view — N21, B9, B10, F13, F26, F14, F27, F28, F15 — vòng 1 — 2026-12-15
- Trạng thái: XONG, kết luận CHƯA ĐẠT (chặn: B1, B2, B3, B4; đều medium)
- Phản hồi log: 007-main-session.md (Sửa thêm), 008, 009, 010, 011

## Cần xử lý

Không có `critical`, `high`.

### B1 [medium] Refresh sau khi schema có bảng mới: sơ đồ xếp lại nhưng giữ khung nhìn cũ
- Vị trí: [erdStore.ts:148-181](frontend/src/pages/erd/stores/erdStore.ts) (`load`)
- Vấn đề: `keepPositions: true` mà có bảng chưa có vị trí thì ELK chạy lại cho mọi bảng, nhưng `t.viewport = keepPositions ? t.viewport : null` vẫn giữ viewport của bố cục cũ. `ErdDiagram` chỉ `fitView` khi `viewport` null. Cùng điều kiện này không so `rootPx`: vị trí tính ở cỡ cũ được giữ, còn `t.rootPx` ghi cỡ mới, nên effect `relayout` ở `ErdCanvas` không chạy nữa.
- Kịch bản:
  1. Phóng to một góc sơ đồ, tạo thêm bảng ở cửa sổ chính, bấm Refresh: các bảng đổi chỗ, khung nhìn đứng ở toạ độ cũ, có thể trống hoặc hiện bảng khác.
  2. Bấm Refresh, trong lúc `loading` đổi cỡ Small sang Large ở cửa sổ chính: node to hơn nhưng toạ độ cũ, các bảng có thể chồng nhau, không tự xếp lại.
- Phương án sửa, trong `load`:
  ```ts
  // trước
  let positions = get().tabs[id]?.positions ?? {};
  if (!(keepPositions && tables.every(t => positions[t.id]))) {
  ...
  t.viewport = keepPositions ? t.viewport : null;
  // sau
  const current = get().tabs[id];
  let positions = current?.positions ?? {};
  const keepLayout = keepPositions && current?.rootPx === rootPx && tables.every(t => positions[t.id]);
  if (!keepLayout) {
  ...
  t.viewport = keepLayout ? t.viewport : null;
  ```
  Cập nhật doc của `load` trong `ErdAction`: giữ vị trí khi mọi bảng đã có vị trí và cỡ giao diện chưa đổi.
- Test cần thêm/sửa (`erdStore.test.ts`, mục `keepPositions`): case "runs ELK when a table has no position yet" assert thêm `viewport` là `null`; case mới: lưu view ở 16px, đổi cỡ gốc sang 18px, `load` với `keepPositions: true` thì ELK chạy một lần, `rootPx` 18, `viewport` null. Case "skips ELK..." giữ nguyên.
- Tiêu chí xong: viewport chỉ được giữ khi ELK không chạy.
- Agent sửa: `react-frontend` (+ `react-tester`)

### B2 [medium] SQLite: khoá ngoại viết khác hoa thường với tên bảng thì ERD vẽ bảng giả
- Vị trí: [schema.rs:216-253](rust/src/drivers/sqlite/schema.rs) (schema metadata của SQLite), [erdGraph.ts:65-77, 95-99](frontend/src/pages/erd/utils/erdGraph.ts)
- Vấn đề: SQLite không phân biệt hoa thường ở tên, nhưng `pragma_foreign_key_list` trả tên bảng và cột đích đúng như đã viết trong `REFERENCES`. Rust chỉ so không phân biệt hoa thường khi điền PK ngầm, không chuẩn hoá `ref_table`, `ref_columns`. FE ghép id theo đúng chữ nên coi là bảng ngoài schema.
- Kịch bản (đã chạy bằng sqlite3 và `bun` trên `buildErdGraph`): `users(id)` và `o(u REFERENCES Users(ID))` → pragma trả `Users`, `ID`; sơ đồ có `main/users` không có đường nối và một bảng ghost `main/Users`.
- Cùng chỗ: khoá ngoại trỏ bảng không tồn tại, không ghi cột (`REFERENCES gone`) cho `refColumns` rỗng → `toEdges` sinh handle `undefined:t`; bảng ghost không có handle đó nên đường nối không có điểm đích hợp lệ.
- Phương án sửa:
  1. `rust-native`: trong vòng `for (ti, _, mut fk) in fks`, tìm bảng đích không phân biệt hoa thường một lần. Dựng trước vòng lặp một `HashMap<String, usize>` từ `name.to_ascii_lowercase()` để không quét cả danh sách cho mỗi FK. Tìm thấy thì gán `fk.ref_table = target.name.clone()`; `ref_columns` rỗng thì điền PK như hiện tại, ngược lại đổi từng cột sang tên thật của cột khớp `eq_ignore_ascii_case` (không khớp thì giữ nguyên).
  2. `react-frontend`: `toEdges` bỏ cặp không có cột đích, ví dụ `fk.columns.flatMap((column, i) => fk.refColumns[i] === undefined ? [] : [{ ... }])`.
- Nơi gọi bị ảnh hưởng: gợi ý editor (R7) dùng cùng metadata, nhận tên đúng của bảng; khoá ngoại viết đúng tên thì kết quả không đổi.
- Phương án khác: hạ chữ thường trong id ở FE. Không chọn vì PostgreSQL phân biệt `"Users"` và `users`.
- Test cần thêm: Rust, `REFERENCES Users(ID)` trả `refTable: "users"`, `refColumns: ["id"]`; bảng đích không tồn tại giữ nguyên tên. FE (`erdGraph.test.ts`): `refColumns: []` → `toEdges` trả rỗng.
- Tiêu chí xong: kịch bản trên cho 2 bảng, 0 ghost, 1 đường nối.
- Agent sửa: `rust-native`, `react-frontend` (+ `rust-tester`, `react-tester`)

### B3 [medium] Panel phải hiện sai hoặc thiếu ON DELETE / ON UPDATE
- Vị trí: [ErdPropertyPanel.tsx:48-72](frontend/src/pages/erd/components/ErdPropertyPanel.tsx) (`sameColumns`, `useFkActions`)
- Vấn đề: chỉ khớp theo `columns` và `refColumns`.
- Kịch bản:
  1. SQLite `v REFERENCES users ON DELETE CASCADE` (không ghi cột đích): metadata đã điền `refColumns: ["id"]`, còn `GetTableInfo` trả `[]` (schema.rs:436-441) → không khớp, panel hiện `—` dù khoá ngoại có CASCADE.
  2. Cùng một cột có hai khoá ngoại, `x → a(id)` CASCADE và `x → b(id)` NO ACTION: chọn khoá thứ hai vẫn hiện CASCADE vì lấy kết quả khớp đầu tiên.
- Phương án sửa: thay điều kiện trong `find` bằng một hàm cấp module. `refTable` của `GetTableInfo` là `bảng`, hoặc `schema.bảng` khi ở schema khác. So bảng và cột đích không phân biệt hoa thường vì `GetTableInfo` của SQLite vẫn trả đúng chữ người dùng đã viết (sau B2 metadata trả tên thật).
  ```ts
  const lower = (names: string[]) => names.map(name => name.toLowerCase());
  const isSameFk = (item: TableForeignKey, fk: ErdFk) =>
    sameColumns(item.columns, fk.columns) &&
    // SQLite để trống cột đích khi khoá ngoại trỏ khoá chính ngầm.
    (item.refColumns.length === 0 || sameColumns(lower(item.refColumns), lower(fk.refColumns))) &&
    lower([fk.refTable, `${fk.refSchema}.${fk.refTable}`]).includes(item.refTable.toLowerCase());
  ```
  `TableForeignKey` lấy kiểu từ bindings (`NonNullable<TableInfoOutput['foreignKeys']>[number]`). Plan F27 chỉ ghi "khớp theo columns và refColumns"; đây là thêm điều kiện, không đổi yêu cầu.
- Test cần thêm (`ErdPropertyPanel.test.tsx`): `refColumns: []` vẫn hiện hành động; hai khoá cùng cột khác bảng đích hiện đúng hành động của khoá đang chọn; `refTable: "other.t"` khớp ghost `other.t`.
- Agent sửa: `react-frontend` (+ `react-tester`)

### B4 [medium] PostgreSQL: tên khoá ngoại dài hơn 63 byte bị báo nhầm là chưa tạo
- Vị trí: [useFkPicker.ts:56-59](frontend/src/pages/erd/hooks/useFkPicker.ts), [foreignKey.ts:29-30](frontend/src/pages/erd/utils/foreignKey.ts) (`sameFkName`)
- Vấn đề: PostgreSQL tự cắt tên còn 63 byte và chỉ gửi NOTICE. Sau khi nạp lại, tên đã cắt khác tên người dùng gõ.
- Kịch bản: PostgreSQL, sửa tên thành 70 ký tự, Create → khoá ngoại đã tạo, có toast thành công, rồi thêm toast `erd.fk.notCreated` nói database không tạo. Tên đề xuất (60 byte + hậu tố) không gặp lỗi này.
- Phương án sửa: trong `createForeignKey` của `useFkPicker.ts`, tính tên sẽ có trong database rồi mới so:
  ```ts
  // PostgreSQL tự cắt tên quá 63 byte.
  const stored = tab.request.provider === 'postgres' ? truncateBytes(outcome.name, 63) : outcome.name;
  ```
  Export `truncateBytes` từ `foreignKey.ts`, thêm hằng `PG_MAX_NAME_BYTES = 63`. `sameFkName` và nội dung toast giữ nguyên.
- Test cần thêm (`useFkPicker.test.tsx`): provider `postgres`, tên 70 ký tự, nạp lại có tên cắt 63 byte → không có cảnh báo; provider `mysql` mà không có khoá ngoại → vẫn cảnh báo.
- Agent sửa: `react-frontend` (+ `react-tester`)

### Thấp (không chặn)
- B5 [low] [useErdEvents.ts:21-38](frontend/src/pages/erd/hooks/useErdEvents.ts), [submodule_conn_mng.go:259-293](internal/modules/db/submodule_conn_mng.go): ngắt kết nối trong lúc cửa sổ ERD đang khởi động thì event bị lỡ và tab vẫn `connected = true`; tương tự khi hai goroutine phát event ngay sau `Unlock` bị đảo thứ tự. Hậu quả chỉ là nút còn bật và thao tác báo lỗi chưa kết nối. Không cần sửa ở branch này.
- Q1 [low] `frontend/src/locales/<7>/pages/erd/erd.json`: key `erd.name` không nơi nào dùng → xoá ở cả 7 ngôn ngữ. Agent: `react-frontend`.

### Kế hoạch sửa
1. rust-native: B2 (bước 1)
2. react-frontend: B1, B2 (bước 2), B3, B4, Q1
3. rust-tester: test B2
4. react-tester: test B1, B2, B3, B4
- Báo cho planner trước: không có. Cần người dùng quyết trước: không có.
- Bỏ qua được: B5, Q1

## Kết quả
- Phạm vi đã đọc: mọi file production của diff (Rust, Go, frontend, CSS, locale `en`); test chỉ đọc phần `keepPositions` của `erdStore.test.ts` và danh sách tên case của vài file. Không chạy lại `s3b-check` và Playwright theo yêu cầu.
- Go: mọi `emitConn` nằm sau `m.mu.Unlock()`. `submoduleErdMng` giữ `mu` khi gọi API cửa sổ nhưng không khoá chết: Wails v3.1.0 chạy mỗi window event ở goroutine riêng (`application.go:719-723`), luồng chính không chờ `mu`. Nút đóng của cửa sổ ERD gọi `Window.Close`, không thoát app.
- Rust: mọi tên qua `quote_ident` đúng dialect (nhân đôi `"`, `` ` ``, `]`), hành động chỉ lấy từ hằng, `dryRun` trả trước khi gửi câu lệnh.
- Frontend: kiểm `signal.aborted` sau mỗi `await` trong `erdStore`; đăng ký event trước `TakeErdRequests`; mọi `Events.On` và listener `window` đều được gỡ; một worker ELK dùng chung; nút Create tự khoá khi đang chạy (`useAutoLoading`). Trang ERD không ghi `tabs.json`, không hiện toast cập nhật.
- `SqlWorkspace` vẫn mount (`display: none`) khi ở chế độ S3 nên nhận được `db:open-table`.
- `design.css` chỉ được import ở `ErdApp.tsx`; trong bản build có sẵn ở `dist`, token `--ds-nav` chỉ có trong `ErdApp-*.css`.
- `button.module.css`: chỉ thêm padding cho nhãn, đọc code không thấy ảnh hưởng chiều cao nút; không tự đo lại pixel, dựa vào log 007.
- Hiệu năng 200 bảng: số đo ở log 007 (layout 307-560 ms trong worker, render 296-716 ms); không thấy chi phí tăng bất thường khi kéo, gõ tìm hay di chuột.
- RG-B9-01, RG-F26-01, RG-F15-01: đọc code thấy hành vi cũ được giữ.
- Còn mở ngoài review: VF-ERD-11 (người dùng kiểm tay), Go `-race` chưa chạy được trên máy này (log 005).
- Kết luận: CHƯA ĐẠT, chặn bởi B1, B2, B3, B4.
<!-- end -->
