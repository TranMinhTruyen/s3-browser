# Plan SP-21/erd_view (R6)

- Thứ tự: branch 8/9. Tách từ `origin/SP-21/release` (PR #73 đã merge). Viết lại 2026-12-15 theo Q82–Q90: ERD ở cửa sổ riêng, bố cục Navicat, tạo khoá ngoại.
- Hợp đồng: `plan.md` §4.1.3, §4.1.7 (Rust `createForeignKey`), §4.2.4, §4.2.6 (Go), §4.2.7 (event), §4.3 (DBS002), §4.4 nhóm R6.
- Quyết định: `plan.md` §3 các dòng R6. Rủi ro: §7 #3, #49–#54.
- API `@xyflow/react` lấy theo `node_modules/@xyflow/react/dist/index.d.ts` (đang cài 13.1.0), CSS `@xyflow/react/dist/style.css`.

## Thứ tự chạy
N21 → rust-tester → B9 → B10 → sinh bindings → go-tester → F13 → F26 → F14 → F27 → F28 → F15 → react-tester → e2e-writer → verifier → code-reviewer. Chạy tuần tự: các task F dùng kết quả của nhau, B9 và B10 cùng sửa `module.go`, `events.go`.

## Task native (rust-native)

### N21: Lệnh `createForeignKey`
- Mục tiêu: dựng câu `ALTER TABLE … ADD CONSTRAINT … FOREIGN KEY` theo dialect, trả câu (`dryRun`) hoặc chạy rồi trả câu.
- File: `rust/src/drivers/foreign_key.rs` (tạo); `rust/src/protocol/mod.rs`, `rust/src/dispatch.rs`, `rust/src/drivers/{mod,actor}.rs`, `rust/src/drivers/{postgres,mysql,sqlserver}/actor.rs`, `rust/README.md` (sửa).
- Bước thực hiện:
  1. `protocol/mod.rs`: `CreateForeignKeyParams`, `CreateForeignKeyResult { sql }` đúng §4.1.7.
  2. `foreign_key.rs`: `build_sql(dialect: Dialect, p: &CreateForeignKeyParams, quote: fn(&str) -> String) -> DbResult<String>`, dùng `commit::Dialect`. `name` rỗng sau `trim`, hoặc `onDelete`/`onUpdate` ngoài danh sách của dialect (§4.1.7) → `invalidRequest`. Mọi tên đi qua `quote`; hành động chỉ ghép từ hằng trong danh sách, không ghép chuỗi của người gọi.
  3. `drivers/mod.rs`: `Cmd::CreateForeignKey(Job<…>)` và nhánh ở các `match` đang có `SchemaMetadata` (dòng 75, 91, 107, 124).
  4. `drivers/actor.rs`: field `create_foreign_key` trong `Methods` và `NONE`; method trait mặc định trả lỗi không hỗ trợ; nhánh `run` theo khung `Cmd::SchemaMetadata` (dòng 305).
  5. Ba driver: bật trong `METHODS`, dựng câu bằng `build_sql`, `dry_run` thì trả ngay; ngược lại chạy một câu rồi trả: PostgreSQL `batch_execute` bọc `or_cancel`; MySQL/MariaDB `exec_simple` (`mysql/actor.rs:372`); SQL Server `batch` (`sqlserver/actor.rs:490`).
  6. `dispatch.rs`: route `createForeignKey` theo mẫu `schemaMetadata` (dòng 136). `rust/README.md`: thêm dòng vào bảng method.
- Dùng lại: `Dialect`, `quote_ident` của từng `schema.rs`, `or_cancel`, `exec_simple`, `batch`.
- Hiệu năng: một câu, không đọc schema trước.
- Hành vi cũ phải giữ: lệnh cũ và bảng driver hỗ trợ không đổi (RG-N21-01).
- Không được làm: không bật cho SQLite, MongoDB, Redis; không kiểm kiểu cột (để database báo).
- Phụ thuộc: không có.
- Tiêu chí xong: `dryRun` không tạo gì; chạy thật tạo FK đọc lại được bằng `schemaMetadata`; lỗi database trả `sqlError` kèm thông báo gốc.

## Task backend (go-backend)

### B9: `CreateForeignKey` và event trạng thái kết nối
- Mục tiêu: FE gọi được N21; mọi cửa sổ biết khi một database mở hoặc đóng.
- File: `models/db/query_input.go`, `models/db/schema_output.go`, `models/alias.go`, `internal/modules/db/{module,events,submodule_conn_mng}.go`, `internal/handlers/db_handler.go`, `internal/modules/setting/events.go` (tạo), `frontend/src/locales/<7>/messages/ipcMessage.json` (DBS002).
- Bước thực hiện:
  1. Model §4.2.6 và ba payload `db:*` của §4.2.7 (`models/db/event_output.go`, tạo), kèm alias. `submodule_conn_mng.go`: `createForeignKey(ctx, input)` theo khung `schemaMetadata` (dòng 546), timeout `queryTimeout`; không phải `DryRun` và thành công thì thêm message `DBS002` theo cách `DBS001`. Module và handler chuyển tiếp mỏng.
  2. `events.go`: hằng và `RegisterEvent` cho ba event `db:*` của B9 ở §4.2.7; `setting/events.go`: hai event `setting:*`.
  3. `submodule_conn_mng.go`: `emitConn(profileId, database string, connected bool)` gọi `m.app.Event.Emit`, luôn **sau khi** nhả `m.mu`. Phát ở: `attach` khi không `raced` (`p.Database` nếu `multiDatabase`, không thì rỗng); `openDatabase` khi `keep`; `closeDatabase` khi database đang mở; `removeProfile` khi hồ sơ có trong `mains` (database rỗng = cả hồ sơ; bỏ `defer Unlock`, nhả khoá trước khi phát).
- Dùng lại: `dbConnOf`, `dbConnFail`, `failCall`, `withCallContext`.
- Hiệu năng: event chỉ phát khi trạng thái đổi.
- Hành vi cũ phải giữ: kết quả trả về của connect/disconnect/open/close (RG-B9-01).
- Không được làm: không đổi chữ ký bốn hàm trên; không phát event khi đang giữ khoá.
- Phụ thuộc: N21.
- Tiêu chí xong: gọi xem trước không phát DBS002; ngắt kết nối phát đúng một event.

### B10: Cửa sổ ERD
- Mục tiêu: `OpenErd` mở cửa sổ `erd` hoặc đưa cửa sổ đang mở lên trước; đóng cửa sổ chính thì đóng luôn cửa sổ ERD.
- File: `internal/modules/db/submodule_erd_mng.go` (tạo); `internal/modules/db/{module,events}.go`, `internal/handlers/db_handler.go`, `models/db/erd_input.go` (tạo), `models/alias.go`, `internal/pkg/utils/window.go` (tạo), `main.go` (sửa).
- Bước thực hiện:
  1. `window.go`: `WindowBackground(dark bool) application.RGBA` mang hai màu đang nằm trong `backgroundColour` (`main.go:65`); `backgroundColour` gọi lại hàm này.
  2. `submodule_erd_mng.go`: `mu sync.Mutex`, `pending []ErdRequest`.
     - `open(input)`: giữ `mu`, thêm `input.Request` vào `pending`; `app.Window.GetByName("erd")` có → `UnMinimise()`, `Focus()`; không có → `app.Window.NewWithOptions` với `Name: "erd"`, `Title: "ERD"`, `URL: "/?window=erd"`, `Width: 1280`, `Height: 800`, `MinWidth: 1024`, `MinHeight: 640`, `Frameless: true`, `BackgroundColour: WindowBackground(input.Dark)`. Nhả `mu`, phát `db:erd-requested`.
     - `take()`: trả `pending` và đặt lại rỗng, dưới `mu`.
  3. `main.go`: cửa sổ chính thêm `Name: "main"`; `mainWindow.OnWindowEvent(events.Common.WindowClosing, …)` tìm cửa sổ `erd`, có thì `Close()`. Không gọi `Quit()`: Wails tự thoát khi đóng cửa sổ cuối.
- Dùng lại: mẫu submodule trong `module.go:133`.
- Hiệu năng: cửa sổ chỉ tạo khi người dùng mở ERD.
- Hành vi cũ phải giữ: màu nền và cách đóng cửa sổ chính khi không có ERD (RG-B10-01).
- Không được làm: không bật `EnableFileDrop` cho cửa sổ ERD; không lưu vị trí cửa sổ.
- Phụ thuộc: B9.
- Tiêu chí xong: `OpenErd` hai lần chỉ có một cửa sổ, `TakeErdRequests` trả đủ hai yêu cầu đúng thứ tự, gọi lại trả rỗng.

## Task frontend (react-frontend)

### F13: Dựng đồ thị và xếp vị trí bằng elkjs trong Web Worker
- Mục tiêu: đổi metadata một schema thành node/edge và tính vị trí ngoài luồng chính.
- File: `frontend/package.json`, `frontend/bun.lock` (`bun add elkjs`); `frontend/src/pages/erd/utils/erdGraph.ts`, `erdLayout.ts` (tạo).
- Bước thực hiện:
  1. `erdGraph.ts`:
     - `erdTableId(schema, table)` = hai tên qua `encodeURIComponent`, nối bằng `/` (không trùng khi tên có dấu chấm).
     - `buildErdGraph(meta, schema): { tables: ErdTable[]; fks: ErdFk[] }`: chỉ bảng `view === false`. `ErdTable = { id, schema, table, columns: { name, type, notNull, pk, fk }[], ghost }`. `ErdFk = { id, name, sourceId, columns, targetId, refSchema, refTable, refColumns }`, `id` = `` `${sourceId}#${thứ tự FK trong bảng}` ``. FK trỏ bảng không có trong kết quả → một bảng `ghost: true`, cột là các `refColumns` được tham chiếu, không trùng.
     - `toEdges(fks): Edge[]`: một edge cho mỗi cặp cột, id `` `${fk.id}:${i}` ``, handle `` `${col}:s` `` → `` `${refCol}:t` ``, `type: 'smoothstep'`, `MarkerType.ArrowClosed`, `data.fkId`; `label` = tên FK, chỉ ở cặp đầu.
  2. `erdLayout.ts`: `import ELK from 'elkjs/lib/elk-api'`, `import workerUrl from 'elkjs/lib/elk-worker.min.js?url'`; một instance tạo ở lần gọi đầu. `erdNodeSize(table)`: rộng `16 * rootPx`, cao `(2 + 1.5 * số cột) * rootPx`, `rootPx` là cỡ phông gốc. `layoutErd(tables, fks): Promise<Record<string, { x, y }>>` với `layered`, `RIGHT`, khoảng cách lớp `80`, node `40`, component `60`.
  3. Chạy `wails3 dev`, mở ERD một lần: worker không tải được trong WebView2 → dừng, báo planner; không chuyển sang `elk.bundled.js` ở luồng chính.
- Hiệu năng: ELK trong Worker; dựng đồ thị O(bảng + FK).
- Hành vi cũ phải giữ: không có.
- Không được làm: không import `elkjs`, `@xyflow/react` ngoài `pages/erd`.
- Phụ thuộc: B10 (bindings).
- Tiêu chí xong: 3 bảng + 1 view + FK 2 cột + FK tự tham chiếu + FK sang schema khác → 3 bảng, 1 ghost, 4 edge.

### F26: Trang cửa sổ ERD, store, thanh tab, đồng bộ thiết lập
- Mục tiêu: `/?window=erd` hiện trang ERD có nhiều tab, theo thiết lập và trạng thái kết nối của cửa sổ chính.
- File: `frontend/src/main.tsx`, `frontend/src/App.tsx` (sửa); `frontend/src/common/hooks/useSettingBroadcast.ts`; `frontend/src/pages/erd/ErdApp.tsx`, `pages/erd/stores/erdStore.ts`, `pages/erd/hooks/useErdEvents.ts`, `pages/erd/components/ErdTabs.tsx`; `frontend/src/locales/<7>/pages/erd/erd.json` (tạo); `locales/<7>/resource.ts` (sửa).
- Bước thực hiện:
  1. `main.tsx`: `isErd = new URLSearchParams(location.search).get('window') === 'erd'`. `isErd` → chỉ `await useSettingStore.getState().load()`, rồi `import('@/pages/erd/ErdApp')`; ngược lại → `loadStartupData()` rồi `import('./App')` như cũ. Provider bọc ngoài dùng chung. Trang ERD không gọi `restoreTabsFromDisk`, `useTabPersistence`, `useCredentialExpiring`, `AppUpdateToast`.
  2. `useSettingBroadcast` (gọi trong `App`): `applied` của `settingStore` đổi, hoặc nhận `setting:sync-requested` → `Events.Emit('setting:applied', applied)`.
  3. `erdStore` (`createAppStore`, `SCOPE = 'Erd'`): `tabs: Record<id, ErdTab>`, `order`, `activeTab`. `ErdTab = { request, status: 'loading' | 'ready' | 'error' | 'layoutError', connected, tables, fks, positions, rootPx, viewport, selected: { kind: 'table' | 'fk', id } | null }`; id = JSON của `[profileId, database, schema]`.
     - `openErd(request)`: có tab thì kích hoạt và đặt `connected = true`; `status` là `error` thì nạp lại. Chưa có thì tạo và `load`.
     - `load(id, { keepPositions })`: abort lượt trước của tab → `loadSchemaMetadata(profileId, database || null, schema, signal, true)` → kiểm `signal.aborted` → `buildErdGraph` → `layoutErd`. `keepPositions` và mọi bảng đã có vị trí → bỏ qua ELK. Đo bằng `performance.measure` `erd:fetch`, `erd:layout`; không dùng `console.*`.
     - `relayout(id)`, `closeTab(id)` (abort, chọn tab kề), `setConnected(profileId, database, connected)` (ngắt với database rỗng = mọi tab của hồ sơ; còn lại khớp cả database), `select`, `saveView(id, positions, viewport)`.
  4. `useErdEvents`: đăng ký `db:erd-requested`, `db:connection-changed`, `setting:applied` (→ `applySettings(normalizeSettings(...))`); **sau đó** gọi `TakeErdRequests` và phát `setting:sync-requested`. Kết quả `TakeErdRequests` luôn ghi vào store, kể cả khi effect đã dọn (StrictMode mount hai lần, yêu cầu chỉ lấy được một lần).
  5. `ErdTabs`: Mantine `Tabs` trong `TabScroller`; nhãn `erd.title`, tooltip thêm tên hồ sơ; nút đóng mỗi tab. Đóng tab cuối thì hiện `erd.noTab`, cửa sổ vẫn mở.
  6. `ErdApp`: header kéo được (cùng cách `MainLayout`) chứa `ErdTabs` và `WindowControls`; `Toaster`; canvas gắn `key={activeTab}`.
- Dùng lại: `WindowControls`, `TabScroller`, `loadSchemaMetadata`, `applySettings`, `normalizeSettings`.
- Hiệu năng: chỉ canvas của tab đang chọn được mount; hai entry là hai chunk động.
- Hành vi cũ phải giữ: khởi động cửa sổ chính (RG-F26-01); thiết lập (RG-F26-02).
- Không được làm: cửa sổ ERD không ghi `tabs.json`, `settings.json`.
- Phụ thuộc: F13.
- UI 3 cỡ: header cao bằng header chính, nhãn tab `TruncatedText`.
- Tiêu chí xong: mở `/?window=erd` không đổi `tabs.json`; đổi theme ở cửa sổ chính thì ERD đổi theo.

### F14: Sơ đồ và thanh công cụ
- Mục tiêu: vẽ bảng và FK, kéo/zoom/fit/minimap, Refresh, double click mở TableStructure.
- File: `frontend/src/pages/erd/components/ErdCanvas.tsx`, `ErdTableNode.tsx`, `ErdToolbar.tsx`, `ErdCanvas.module.css` (tạo); `frontend/knip.json` (gỡ `@xyflow/react`).
- Bước thực hiện:
  1. `ErdCanvas({ tabId })` trong `ReactFlowProvider`: node dựng từ `tables` + `positions`, giữ ở state cục bộ; `onNodesChange` dùng `changes.applyTo`; unmount → `saveView`. Prop: `nodeTypes` (hằng ngoài component), `nodesConnectable={false}`, `connectOnClick={false}`, `edgesFocusable={false}`, `deleteKeyCode={null}`, `onlyRenderVisibleElements`, `minZoom={0.1}`, `forceColorMode` theo `useComputedColorScheme('light')`. Con: `Background`, `MiniMap pannable zoomable`. Lần vẽ đầu của tab chưa có `viewport` → `fitView()` và `performance.measure('erd:render')`; có thì khôi phục.
  2. Click node hoặc edge → `select`; click nền → bỏ chọn. Double click node khi `connected` → `Events.Emit('db:open-table', …)`, rồi `Window.Get('main')` `UnMinimise()`, `Focus()`.
  3. `ErdTableNode` (`memo`): rộng `16rem`; header `2rem` `TruncatedText` `schema.table`; mỗi cột `1.5rem`: badge PK/FK `1.75rem`, tên (đậm khi PK, `*` khi NOT NULL), kiểu mờ căn phải tối đa `6rem`. Ghost viền nét đứt. Mỗi hàng hai `Handle` ẩn `isConnectable={false}`.
  4. `ErdToolbar`: Refresh, New Foreign Key (F28), Zoom in, Zoom out, Fit view, ẩn/hiện panel trái, ẩn/hiện panel phải; dùng `ActionIcon` + `tooltip`. Refresh tắt khi `loading` hoặc mất kết nối.
  5. Trạng thái: `loading` → `Loader` + `erd.loading`; `error`, `layoutError`, schema rỗng → chữ tương ứng, Refresh vẫn dùng được. `connected === false` → dải `erd.disconnected` trên sơ đồ, kéo/zoom vẫn chạy.
  6. Cỡ giao diện đổi (`useUiScale`), hoặc tab được chọn có `rootPx` khác hiện tại → `relayout`.
  7. CSS: ghi đè biến `--xy-*` bằng biến Mantine.
- Dùng lại: `TruncatedText`, `ActionIcon`, `useUiScale`.
- Hiệu năng: node `memo`; kéo không ghi vào store; chỉ render phần đang thấy.
- Hành vi cũ phải giữ: không có.
- Không được làm: không dùng `<Controls>`; không lưu vị trí ra đĩa.
- Phụ thuộc: F26.
- UI 3 cỡ: kích thước rem khớp `erdNodeSize`.
- Tiêu chí xong: chuyển tab rồi quay lại giữ vị trí đã kéo và mức zoom.

### F27: Panel trái và panel phải
- Mục tiêu: tìm và nhảy tới bảng/FK; xem thuộc tính đối tượng đang chọn.
- File: `frontend/src/pages/erd/components/ErdObjectList.tsx`, `ErdPropertyPanel.tsx` (tạo), `ErdApp.tsx` (sửa).
- Bước thực hiện:
  1. `ErdApp`: `Splitter` ba vùng 18% / còn lại / 22%.
  2. `ErdObjectList`: `SearchInput`, hai nhóm `erd.tables`, `erd.foreignKeys` kèm số lượng, một danh sách `useVirtualizer`; lọc theo tên, không phân biệt hoa thường. Click → `select` và `setCenter` tới node (FK: node nguồn), giữ mức zoom.
  3. `ErdPropertyPanel`, chỉ xem. Bảng: schema, tên, số cột, danh sách cột (tên, kiểu, PK, NOT NULL). FK: tên, bảng và cột nguồn, bảng và cột đích, ON DELETE, ON UPDATE; hai giá trị sau lấy từ `loadTableInfo` của bảng nguồn (khớp theo `columns` và `refColumns`), abort khi đổi lựa chọn. Mất kết nối hoặc không khớp → hiện `—`, không gọi. Chưa chọn → `erd.noSelection`.
- Dùng lại: `SearchInput`, `loadTableInfo`, `useRemeasureOnScale`, `TruncatedText`.
- Hiệu năng: danh sách ảo hoá; chỉ đọc chi tiết của FK đang chọn.
- Hành vi cũ phải giữ: không có.
- Không được làm: không có ô nhập sửa thuộc tính.
- Phụ thuộc: F14.
- UI 3 cỡ: hàng danh sách `2rem`.
- Tiêu chí xong: gõ tên bảng, click → bảng nằm giữa sơ đồ, panel phải hiện đúng cột.

### F28: New Foreign Key
- Mục tiêu: click hai cột, xác nhận, tạo khoá ngoại, sơ đồ hiện đường nối mới.
- File: `frontend/src/pages/erd/hooks/useFkPicker.ts`, `pages/erd/components/ErdConnectLine.tsx`, `pages/erd/modals/CreateForeignKeyModal.tsx`, `pages/erd/utils/foreignKey.ts` (tạo); `ErdCanvas.tsx`, `ErdTableNode.tsx`, `ErdToolbar.tsx` (sửa).
- Bước thực hiện:
  1. Nút bật/tắt chế độ nối. Tắt nút khi: SQLite (tooltip `erd.fk.sqliteUnsupported`), mất kết nối, chưa `ready`.
  2. `useFkPicker`: `{ active, source: { tableId, column } | null }`, truyền xuống node bằng context. Click cột lần một → `source` (cột của ghost không chọn được, vì không biết đủ cột của bảng đó); lần hai → mở hộp thoại, thoát chế độ nối; click lại đúng cột nguồn → bỏ chọn cột. Esc: có `source` thì bỏ `source`, không có thì thoát. Mất kết nối hoặc đổi tab → thoát. Khi bật: `nodesDraggable={false}`, hàng cột có viền hover, hiện dải `erd.fk.pickSource` / `erd.fk.pickTarget`.
  3. `ErdConnectLine`: `<path>` trong `ViewportPortal`, từ mép hàng nguồn (tính từ vị trí node và `erdNodeSize`) tới con trỏ (`screenToFlowPosition`); cập nhật thẳng `d` qua ref, không setState theo `mousemove`.
  4. `foreignKey.ts`: `FK_ACTIONS` theo provider (§4.1.7); `defaultFkName(table, column, existing)` = `` `fk_${table}_${column}` `` cắt còn 60 byte UTF-8 (không cắt giữa ký tự), trùng tên thì thêm `_2`, `_3`.
  5. `CreateForeignKeyModal`: cột nguồn → cột đích (chỉ xem), tên, ON DELETE, ON UPDATE (mặc định `NO ACTION`), khung SQL xem trước lấy từ `CreateForeignKey` với `dryRun: true` (debounce 300 ms, abort lượt trước). Tên rỗng → lỗi ở ô, tắt Create. Create → `dryRun: false`, `showMessage: false`; lỗi → hiện thông báo và `errorDetail` ngay trong hộp thoại, giữ nội dung. Thành công → `showOutputMessages`, đóng, phát `db:schema-changed`, `load(id, { keepPositions: true })`. Huỷ khi đang chạy → abort, đóng, rồi cũng `load` lại vì câu lệnh có thể đã chạy xong.
  6. Sau khi nạp lại mà không có FK tên đó (so không phân biệt hoa thường) → toast cảnh báo `erd.fk.notCreated` (MySQL bỏ qua FK ở engine không hỗ trợ như MyISAM).
- Dùng lại: `createMantineModal`, `FieldInput`, `SelectInput`; footer Huỷ trái, Create phải, body trong `Paper withBorder`.
- Hiệu năng: di chuột không render lại node.
- Hành vi cũ phải giữ: không có.
- Không được làm: không dựng SQL ở FE; không tạo khoá nhiều cột; không sửa/xoá FK.
- Phụ thuộc: F27.
- UI 3 cỡ: hộp thoại rộng `36rem`; khung SQL xuống dòng.
- Tiêu chí xong: tạo được FK ở PG, MySQL, MariaDB, SQL Server; sai kiểu cột thì lỗi hiện trong hộp thoại.

### F15: Menu "View ERD" và phía cửa sổ chính
- Mục tiêu: mở ERD từ cây; cửa sổ chính phản ứng với yêu cầu từ cửa sổ ERD.
- File: `frontend/src/pages/sql/navbar/DbTreeRow.tsx`, `DbProfiles.tsx`, `frontend/src/pages/sql/SqlWorkspace.tsx`, `frontend/src/components/layouts/MainLayout.tsx`, `frontend/src/locales/<7>/pages/sql/sqlNavbar.json` (sửa).
- Bước thực hiện:
  1. `DbTreeRow`: node `schema` gắn `data-profile-key`, `data-schema`, `data-schema-database` (`meta.database ?? ''`); không gắn `data-database`.
  2. `DbProfiles`: state `menuErd: { database, schema } | null`, đọc ở `onContextMenuRows`: node schema → từ `data-*`; node database `ready` của MySQL/MariaDB → `schema` = tên database; còn lại `null`. Đặt lại ở `onChangeMenu(false)` và `onScroll`. Mục `contextMenu.viewErd` (icon `Network`) chỉ hiện với 5 provider SQL: ở node schema là mục duy nhất, ở database MySQL/MariaDB đứng trên Close database. Handler gọi `OpenErd` với `dark` theo `useComputedColorScheme`.
  3. `MainLayout`: nhận `db:open-table` → `onChangeMode('SQL')`.
  4. `SqlWorkspace` (khi `tabsReady`): `db:open-table` → `openTableTab`; `db:schema-changed` → `invalidateHints(profileId, database || null)`.
- Dùng lại: `openTableTab`, `invalidateHints`, `Menu.ContextMenu` chung.
- Hiệu năng: không thêm menu cho từng hàng.
- Hành vi cũ phải giữ: menu hồ sơ/database (RG-F15-01); `openTableTab` (RG-F15-02); event kéo thả file (RG-F15-03).
- Không được làm: không sửa `sqlTabStore`, `SqlTabPage`, `TabStrip`.
- Phụ thuộc: F28.
- UI 3 cỡ: icon `1rem`.
- Tiêu chí xong: chuột phải schema `public` → "View ERD" mở cửa sổ; MongoDB, Redis không có mục.

## Điều chỉnh sau khi code (2026-12-15, ưu tiên hơn mô tả trong task)

Đã báo người dùng, người dùng cho làm tiếp.

- Giao diện theo `.claude/skills/design/SKILL.md` qua `frontend/src/common/theme/design.css` (chỉ cửa sổ ERD nạp); quy ước ở `docs/conventions/frontend.md` mục "Thiết kế màn hình mới".
- F26: header ERD cao `2.75rem`.
- F14: nút Zoom in, Zoom out, Fit view ở thanh nổi góc dưới trái sơ đồ, không ở toolbar. Tên khoá ngoại chỉ hiện trên đường nối đang chọn. Khoảng cách lớp ELK `120`. Tên bảng trong schema hiện không kèm schema; bảng ngoài schema hiện `schema.table`.
- F27: ô tìm là `FieldInput type="search"` lọc khi gõ, không phải `SearchInput`.
- F28: nút Cancel là pill viền, không `color="red"`.
- F15: mock `@wailsio/runtime` trong 10 file test cũ được sửa vì component import `@wails/events` (assert cũ giữ nguyên, trừ số lần gỡ listener ở `SqlWorkspaceFiles.test.tsx`: giờ có 3 listener).
- Cỡ chữ cửa sổ ERD theo bậc design, đặt ở `design.css` (poll 2026-12-15).
- F14: nền lưới hai cấp, ẩn chữ React Flow (người dùng yêu cầu 2026-12-15).
- F14: khung bảng viền đậm (`--ds-muted`, 1.5px), header bảng nền xanh nhạt; bảng ngoài schema không tô header (người dùng yêu cầu 2026-12-16).
- F14: 4 nút bên phải toolbar (Refresh, hai nút panel, New Foreign Key) là `ActionIcon` light như cửa sổ chính; New Foreign Key chỉ còn icon kèm tooltip, tô đặc khi đang chọn cột (người dùng yêu cầu 2026-12-16).
- F14, hiệu năng sơ đồ trên 1000 bảng (người dùng báo 2026-12-16): zoom dưới 0.3 bảng chỉ vẽ khung (viền dày hơn) và header, vì chữ cột dưới 4px; mỗi bảng một cặp `Handle` ở góc trên thay cho mỗi cột một cặp, `ErdFkEdge` cộng độ lệch tới hàng cột (`toEdges(tables, fks, rootPx)`, bỏ `erdHandleId`); ô chữ của cột là `span` thường, một tooltip cho mỗi bảng; chọn ở danh sách thì sơ đồ trượt thẳng (`interpolate: 'linear'`). Đang chọn cột khoá ngoại mà zoom dưới 0.3 thì thông báo nhắc phóng to (`erd.fk.zoomIn`).
- Thanh tiêu đề ERD tạm dùng màu nền và màu nút của cửa sổ chính (người dùng yêu cầu 2026-12-15).
- Font mặc định cả app là `sf-pro`: SF Pro nếu máy có, không thì Inter đi kèm; người đã lưu thiết lập giữ font cũ (poll 2026-12-15).
- **F29** (người dùng yêu cầu, 4 poll 2026-12-15, thêm vào PR #74): ô chọn hồ sơ, database, schema ở toolbar ERD và nút + thêm tab trống.
  - Đổi ô nào thì tab đang mở chuyển ngay sang sơ đồ đó (giữ vị trí trong dải tab); sơ đồ đã mở ở tab khác thì chuyển tới tab đó, tab trống đang dùng để chọn tự đóng. Không mở được thì tab giữ sơ đồ cũ.
  - Danh sách hồ sơ: chỉ hồ sơ đang kết nối ở cửa sổ chính, trừ MongoDB và Redis (`GetAllDbProfileOutput.ConnectedIds`, nạp lại ở mỗi `DbConnectionChanged`). Chọn hồ sơ thì dùng database đăng nhập đã ghi trong hồ sơ, không có thì chờ chọn database.
  - Database chưa mở thì ERD tự gọi `OpenDatabase`. Ô schema chỉ có ở PostgreSQL và SQL Server, mặc định `public`/`dbo` (không có thì schema đầu tiên). SQLite chỉ có ô hồ sơ.
  - ERD mở database thì cây ở cửa sổ chính cũng mở database đó, nếu cây của hồ sơ đã nạp (người dùng yêu cầu 2026-12-16).
  - Các ô không có nút xoá (`Combobox clearable={false}`): tab luôn phải có đích.
  - File: `ErdPickers.tsx` (mới), `erdStore.ts`, `ErdToolbar.tsx`, `ErdWorkspace.tsx`, `ErdTabs.tsx`, `useErdEvents.ts`, `Combobox.tsx` (`placeholder`, `clearable`), `dbObjectSource.ts` (`loadSchemas` `scope` tuỳ chọn), `submodule_conn_mng.go` (`connectedIds`), `submodule_profile_mng.go` (`getAll`), erd.json ×7.

## Test

### Case mới
| Task | Tester | File / hàm | Case |
|---|---|---|---|
| N21 | rust-tester | unit `foreign_key.rs`; `tests/{postgres,mysql,mssql}_metadata.rs` | câu đúng từng dialect; tên có dấu quote, dấu chấm; hành động ngoài danh sách, tên rỗng → `invalidRequest`; `dryRun` không tạo; tạo thật rồi đọc lại; sai kiểu cột → `sqlError`; huỷ; SQLite/Mongo/Redis không hỗ trợ |
| B9, B10 | go-tester | test tạm `submodule_conn_mng`, `submodule_erd_mng` | message khi `dryRun`/chạy; chưa kết nối DBE014; event ở attach, raced, open, close, remove; `take` lấy một lần |
| F13 | react-tester | `erdGraph`, `erdLayout` (mock `elk-api`) | tiêu chí F13; tên có dấu chấm; ELK lỗi → reject; một instance; 14/16/18 px |
| F26 | react-tester | `erdStore`, `useErdEvents`, `ErdTabs`, `ErdApp`, `useSettingBroadcast` | mở trùng; abort; đóng tab đang nạp; `keepPositions`; ngắt theo hồ sơ/theo database; StrictMode không mất yêu cầu |
| F14, F27 | react-tester | `ErdCanvas`, `ErdTableNode`, `ErdToolbar`, `ErdObjectList`, `ErdPropertyPanel` | mọi trạng thái; chọn; double click khi có/mất kết nối; lưu view; tìm; FK không khớp |
| F28 | react-tester | `useFkPicker`, `ErdConnectLine`, `foreignKey`, `CreateForeignKeyModal` | hai click, Esc, ghost, mất kết nối giữa chừng; tên trùng/dài/CJK; xem trước cũ bị bỏ; lỗi giữ nội dung; huỷ; `notCreated` |
| F29 | react-tester, go-tester | `ErdPickers`, `erdStore.pickTarget/addTab/load*`, `ErdTabs`, `ErdToolbar`, `ErdWorkspace`, `useErdEvents`, `Combobox`; Go `getAll`, `connectedIds` | đổi từng ô; tab trùng; tab trống; mở lỗi; chọn lại khi đang mở; đóng tab giữa chừng; hồ sơ mất kết nối; danh sách rỗng không null |
| F15 | react-tester | `DbTreeRow`, `DbProfiles`, `MainLayout`, `SqlWorkspace` | menu theo provider; hai event |

### Test hồi quy
| Mã | Tester | Đối tượng | Thao tác | Mong đợi cũ |
|---|---|---|---|---|
| RG-N21-01 | rust-tester | `dispatch`, `supported_by` | gọi các lệnh cũ trên 7 driver | kết quả và bảng hỗ trợ như cũ |
| RG-B9-01 | go-tester | connect, disconnect, openDatabase, closeDatabase, DeleteDbProfile | gọi, gồm connect hai lần và đóng lúc đang mở | Output như cũ, không khoá chết |
| RG-B10-01 | go-tester | `backgroundColour` | dark, light, auto × osDark | hai màu như cũ |
| RG-F26-01 | react-tester | `main.tsx`, `startup.ts` | mở `/` | `loadStartupData` chạy trước render, `App` hiện |
| RG-F26-02 | react-tester | `settingStore` | load, save, apply, revert | giá trị và số lần gọi IPC như cũ |
| RG-F15-01 | react-tester | `DbProfiles` menu | chuột phải thẻ hồ sơ; database mở/đóng | mục menu như cũ |
| RG-F15-02 | react-tester | `openTableTab` | mở lại cùng bảng từ cây | chuyển sang tab cũ |
| RG-F15-03 | react-tester | `SqlWorkspace` | phát `db:sql-files-dropped` | mở file như cũ |

- Test cũ phải pass nguyên trạng: toàn bộ `frontend/src/test/pages/sql/**`, `test/components/**`, `rust/tests/**`.
- Test cũ được phép sửa: không có.

## Checklist verifier
- [ ] Coverage ≥ 95% cho mọi file trong `pages/erd/**`, `useSettingBroadcast.ts`, `DbTreeRow.tsx`, `DbProfiles.tsx`, `SqlWorkspace.tsx`, `MainLayout.tsx`.
- [ ] `vite build`: `@xyflow/react`, `elkjs` không nằm trong chunk mà cửa sổ chính tải; có `elk-worker.min.js` trong `dist/assets`.
- [ ] Đo PG 200 bảng, 199 FK: ghi `erd:fetch`, `erd:layout`, `erd:render` (đọc `performance.getEntriesByType('measure')`).
- [ ] Key `erd.*`, `contextMenu.viewErd`, DBS002 đủ 7 ngôn ngữ; `knip` sạch.

## Checklist review
- [ ] Không phát event khi giữ `m.mu`; đăng ký event trước `TakeErdRequests`; kiểm `signal.aborted` sau mỗi `await`.
- [ ] Mọi tên trong SQL qua `quote_ident`; hành động chỉ từ danh sách.
- [ ] Cửa sổ ERD không ghi `tabs.json`, không hiện toast cập nhật/credential lần hai.
- [ ] Đọc lại RG-B9-01, RG-F26-01, RG-F15-01.

## Verify Playwright
Server mode không mở cửa sổ thật: spec bấm "View ERD" ở trang chính và mở trang thứ hai `/?window=erd` trong cùng context.

| Mã | Yêu cầu | Case → mong đợi | Cách | Docker |
|---|---|---|---|---|
| VF-ERD-01 | R6 | PG, "View ERD" ở schema → trang ERD có tab, đủ bảng, đường FK (2 cột, tự tham chiếu, schema khác) | auto-ui | `db` |
| VF-ERD-02 | R6 | Mở lại schema cũ → không thêm tab; mở schema thứ hai → 2 tab; kéo bảng, đổi tab, quay lại → vị trí giữ nguyên | auto-ui | `db` |
| VF-ERD-03 | R6 | Tìm bảng ở panel trái, click → bảng được chọn, panel phải đúng cột; chọn FK → đúng ON DELETE | auto-ui | `db` |
| VF-ERD-04 | R6 | PG: New Foreign Key, click 2 cột → xem trước có `ALTER TABLE`; Create → có đường nối mới, database có constraint | auto-ui | `db` |
| VF-ERD-05 | R6 | PG: chọn cột sai kiểu, Create → lỗi trong hộp thoại, tên đã sửa còn nguyên; Esc khi đang chọn cột → huỷ | auto-ui | `db` |
| VF-ERD-06 | R6 | MySQL, MariaDB, SQL Server: tạo FK với ON DELETE CASCADE → có trong database | auto-ui | `db`, `mssql` |
| VF-ERD-07 | R6 | SQLite: ERD vẽ được, nút New Foreign Key tắt, có tooltip | auto-ui | không cần |
| VF-ERD-08 | R6 | Ngắt kết nối ở trang chính → ERD còn sơ đồ, có thông báo, Refresh và New Foreign Key tắt; kết nối lại → bật | auto-ui | `db` |
| VF-ERD-09 | R6 | Double click bảng → trang chính ở chế độ SQL, mở tab bảng đó | auto-ui | `db` |
| VF-ERD-10 | R6 | Đổi theme, cỡ, ngôn ngữ ở trang chính → trang ERD đổi theo; 3 cỡ không cắt chữ | auto-ui | `db` |
| VF-ERD-12 | R6 F29 | Nút + → tab trống; chọn hồ sơ, database → sơ đồ; chọn database đã mở ở tab khác → chuyển tới tab đó, tab trống đóng | auto-ui | `db` |
| VF-ERD-13 | R6 F29 | Tab đang mở: đổi schema rồi đổi database → tab chuyển tại chỗ, số tab không đổi; MySQL không có ô schema; ngắt kết nối hồ sơ → hết trong danh sách | auto-ui | `db` |
| VF-ERD-11 | R6 | App thật: mở, đưa lên trước, thu nhỏ rồi mở lại; đóng ERD thì app còn chạy; đóng cửa sổ chính thì thoát app; worker ELK chạy ở bản dev và bản build | manual (cửa sổ native) | không cần |

## Tiêu chí xong của branch
- [ ] 5 DB SQL xem được ERD trong cửa sổ riêng, nhiều tab, đủ bố cục; 4 DB tạo được khoá ngoại.
- [ ] VF-ERD-01..10 đạt; VF-ERD-11 người dùng xác nhận.
- [ ] Có số đo 200 bảng trong report.
