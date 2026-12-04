# Plan SP-21/erd_view (R6)

- Thứ tự: branch 8/9. Tách từ `origin/SP-21/release` sau khi PR `SP-21/sql_editor_hints` đã merge (Q2). Dùng lệnh `schemaMetadata` + `GetSchemaMetadata` + `loadSchemaMetadata` (branch 7) — không thêm lệnh Rust/Go.
- Hợp đồng dùng: `plan.md` §4.1.3 (dạng `schemaMetadata`), §4.2.4 (`GetSchemaMetadata` với `schema`), §4.4 nhóm R6.
- Quyết định liên quan (`plan.md` §3): view không vẽ; tab ERD không lưu/khôi phục; `@xyflow/react` 13 (`@xyflow/react/style.css`, `forceColorMode`, `onNodesChange` nhận `NodeChangeset` dùng `changes.applyTo`, `onlyRenderVisibleElements`) — tra reactflow.dev/learn/troubleshooting/migrate-to-v13; `elkjs` qua `elk-api` + `workerUrl`.

## Task native (rust-native)
không có (branch 7 đã có `schemaMetadata` đủ FK).

## Task backend (go-backend)
không có.

## Task frontend (react-frontend)

### F13: Dựng đồ thị và xếp vị trí bằng elkjs trong Web Worker (R6)
- Mục tiêu: đổi metadata một schema thành node/edge của React Flow và tính vị trí bằng ELK ngoài luồng chính.
- File:
  - `frontend/package.json`, `frontend/bun.lock` (sửa: thêm `elkjs` bản mới nhất, `bun add elkjs` trong `frontend/`)
  - `frontend/src/pages/sql/utils/erdGraph.ts` (tạo)
  - `frontend/src/pages/sql/utils/erdLayout.ts` (tạo)
- Bước thực hiện:
  1. `erdGraph.ts`:
     - `export type ErdColumn = { name: string; type: string; notNull: boolean; pk: boolean; fk: boolean }`; `export type ErdTableData = { schema: string; table: string; columns: ErdColumn[]; ghost: boolean }`.
     - `buildErdGraph(meta: SchemaMetadataOutput, schema: string): { nodes: Node<ErdTableData, 'erdTable'>[]; edges: Edge[] }`: chỉ bảng `view === false` của schema đó; node id `` `${schema}.${table}` ``, `type: 'erdTable'`, `position: {x: 0, y: 0}`; cột `fk = true` khi nằm trong `columns` của một FK. Edge cho **mỗi cặp cột** của mỗi FK: id `` `${fk.name}:${i}` ``, `source` bảng có FK, `sourceHandle` `` `${col}:s` ``, `target` `` `${refSchema}.${refTable}` ``, `targetHandle` `` `${refCol}:t` ``, `type: 'smoothstep'`, `markerEnd` `MarkerType.ArrowClosed`. FK trỏ bảng ngoài schema (hoặc bảng không có trong kết quả): thêm một node `ghost: true` cho bảng đó (id theo `refSchema.refTable`, cột = các `refColumns` được tham chiếu, `type` rỗng), không trùng lặp. FK tự tham chiếu giữ `source === target`.
  2. `erdLayout.ts`:
     - `import ELK from 'elkjs/lib/elk-api'` và `import workerUrl from 'elkjs/lib/elk-worker.min.js?url'`; một instance `new ELK({ workerUrl })` tạo lười ở lần gọi đầu, dùng lại cho mọi tab.
     - `layoutErd(nodes, edges, size: (n) => { width: number; height: number }): Promise<Node[]>`: đồ thị ELK gốc `layoutOptions` `{ 'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.layered.spacing.nodeNodeBetweenLayers': '80', 'elk.spacing.nodeNode': '40', 'elk.spacing.componentComponent': '60' }`, mỗi node `{ id, width, height }`, mỗi edge `{ id, sources: [source], targets: [target] }`; trả node với `position` `{x, y}` từ ELK.
     - Kích thước node (px, tính trên cỡ phông gốc hiện tại `rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize)`): `width = 16 * rootPx`, `height = (2 + 1.5 * số cột) * rootPx` (khớp CSS của F14: header 2rem, hàng 1.5rem, rộng 16rem).
     - Bản dev và bản build phải tải được worker trong WebView2: không tải được (lỗi `Worker`/ELK) → `layoutErd` reject; F14 hiện `erd.layoutError`. Agent chạy `wails3 dev` (task `dev`) mở ERD một lần để kiểm; không chạy được trong WebView2 → dừng, báo planner (không chuyển sang `elk.bundled.js` chạy luồng chính).
- Dùng lại: kiểu `Node`, `Edge`, `MarkerType` của `@xyflow/react` (đã cài 13.0.3); `SchemaMetadataOutput` binding (branch 7).
- Hiệu năng: ELK trong Worker (không khoá UI); một instance ELK; dựng đồ thị O(bảng + FK).
- Hành vi cũ phải giữ: không có.
- Không được làm: không import `elkjs` hay `@xyflow/react` từ file nằm trong bundle chính (chỉ từ module lazy của F14); không lưu vị trí.
- Phụ thuộc: không có.
- Tiêu chí xong: unit test `buildErdGraph`: 3 bảng + 1 view + FK 2 cột + FK tự tham chiếu + FK sang schema khác → 3 node bảng + 1 ghost, view không có, 2 edge cho FK 2 cột; `layoutErd` (mock `elkjs/lib/elk-api`) trả vị trí theo id.

### F14: Màn ERD (R6)
- Mục tiêu: tab ERD vẽ bảng (tên kèm schema, cột đánh dấu PK/FK, kiểu), đường nối FK, kéo/zoom/fit/minimap, double click mở TableStructure, nút Refresh; trạng thái tải/rỗng/lỗi.
- File:
  - `frontend/src/pages/sql/components/erd/ErdView.tsx` (tạo, `export default`, chỉ được import qua `React.lazy`)
  - `frontend/src/pages/sql/components/erd/ErdTableNode.tsx` (tạo)
  - `frontend/src/pages/sql/components/erd/ErdView.module.css` (tạo)
  - `frontend/src/locales/<7>/pages/sql/sqlTab.json` (sửa: key `erd.*`)
- Bước thực hiện:
  1. `ErdView({ tabId })`: đọc `profileId`, `database`, `erd.schema` của tab từ `useSqlTabStore`; `ReactFlowProvider` bọc nội dung; import `@xyflow/react/style.css` và CSS module.
  2. Nạp: `load()` = `performance.mark('erd:start')` → `loadSchemaMetadata(profileId, database, schema, signal, true)` → `signal.aborted` → return → `null` → trạng thái `error` → `mark('erd:fetched')` → `buildErdGraph` → `layoutErd` (lỗi → trạng thái `layoutError`) → `mark('erd:laid-out')` → `setNodes`/`setEdges` → sau khung vẽ kế tiếp (`requestAnimationFrame`) `fitView()` và `mark('erd:rendered')`; `performance.measure` `erd:fetch`, `erd:layout`, `erd:render`, `erd:total` và `console.debug('erd', schema, số bảng, các measure)`. Gọi `load()` khi mount và khi bấm Refresh (abort lượt trước); unmount → abort. Cỡ giao diện đổi (`useUiScale`) khi đã có node → chạy lại `layoutErd` với node hiện có (vị trí kéo tay bị thay).
  3. `ReactFlow` props: `nodes`, `edges`, `nodeTypes` (hằng ngoài component: `{ erdTable: ErdTableNode }`), `onNodesChange={changes => setNodes(n => changes.applyTo(n))}`, `nodesConnectable={false}`, `edgesFocusable={false}`, `elementsSelectable` mặc định, `onlyRenderVisibleElements`, `minZoom={0.1}`, `forceColorMode` = `useComputedColorScheme('light')`, `onNodeDoubleClick={(_, node) => openTableTab(profileId, database, node.data.schema, node.data.table)}`, `proOptions={{ hideAttribution: true }}`. Con: `<Background />`, `<MiniMap pannable zoomable />`, `<Panel position="top-right">` chứa `ActionIcon` + `tooltip` (wrapper sẵn có của app) cho Refresh (`erd.refresh`), Fit view (`erd.fitView`), Zoom in (`erd.zoomIn`), Zoom out (`erd.zoomOut`) gọi `useReactFlow().fitView/zoomIn/zoomOut`; không dùng `<Controls>` mặc định (nhãn tiếng Anh cố định).
  4. Trạng thái: đang nạp → `Loader` giữa khung + `erd.loading`; `error` → chữ `erd.loadError` + nút Refresh (toast lỗi do `callIPC` hiện một lần); `layoutError` → chữ `erd.layoutError`; không có bảng → chữ `erd.empty` (vẫn có Panel Refresh). Bảng không có FK → node rời, không edge.
  5. `ErdTableNode` (`memo`): khung rộng `16rem`; header cao `2rem`: `TruncatedText` `` `${schema}.${table}` ``; ghost có viền nét đứt (`border-style: dashed`) và chữ mờ; mỗi cột một hàng cao `1.5rem` (`flex`, `overflow: hidden`): badge `PK` (`erd.primaryKey`) / `FK` (`erd.foreignKey`) bề rộng cố định `1.75rem`, tên cột `TruncatedText` (đậm khi PK), kiểu cột `TruncatedText` màu dimmed căn phải tối đa `6rem`, cột `notNull` thêm dấu `*` sau tên. Mỗi hàng có hai `Handle` ẩn (`opacity: 0`, `isConnectable={false}`): `type="target"` `Position.Left` id `` `${col}:t` `` và `type="source"` `Position.Right` id `` `${col}:s` ``.
  6. CSS module: khung ERD `height: 100%`, `minHeight: 0`; node dùng `var(--mantine-color-body)`, `var(--mantine-color-default-border)`, `var(--mantine-color-text)`, header `var(--mantine-color-default-hover)`; ghi đè biến `--xy-*` của nền, edge, minimap theo biến Mantine (tên biến lấy đúng từ `node_modules/@xyflow/react/dist/style.css`) để sáng/tối đúng màu app.
  7. i18n 7 ngôn ngữ (§4.4 nhóm R6): `erd.title`, `erd.loading`, `erd.loadError`, `erd.layoutError`, `erd.empty`, `erd.refresh`, `erd.fitView`, `erd.zoomIn`, `erd.zoomOut`, `erd.primaryKey`, `erd.foreignKey`.
- Dùng lại: `TruncatedText` (`components/display/TruncatedText`), wrapper `ActionIcon` + `tooltip` của app, `useUiScale`, `openTableTab` (sqlTabStore.ts:302), `loadSchemaMetadata`.
- Hiệu năng: `onlyRenderVisibleElements`; `nodeTypes` hằng; node `memo`; layout trong Worker; ERD và thư viện nằm trong chunk lazy. Ghi `erd:*` cho schema 200 bảng (verifier đo).
- Hành vi cũ phải giữ: không có (component mới).
- Không được làm: không sửa cấu trúc bảng; không lưu vị trí node; không tạo connection riêng cho tab ERD.
- Phụ thuộc: F13.
- UI 3 cỡ: mọi kích thước node bằng rem (16rem / 2rem / 1.5rem / 1.75rem / 6rem), khớp công thức px của `layoutErd`; đổi cỡ → xếp lại (bước 2); chữ dài cắt bằng `TruncatedText`.
- Tiêu chí xong: schema PG 3 bảng có FK → 3 node, edge từ cột FK tới cột PK; double click node → tab TableStructure; Refresh sau khi thêm bảng bằng SQL → node mới; schema rỗng → "No tables in this schema."; theme tối → nền/node tối.

### F15: Tab ERD trong store, nhãn tab, menu "View ERD" (R6)
- Mục tiêu: mở tab ERD từ menu chuột phải schema (và database MySQL/MariaDB), một tab cho mỗi profile + database + schema, đóng theo profile/database, không lưu.
- File:
  - `frontend/src/pages/sql/stores/sqlTabStore.ts` (sửa)
  - `frontend/src/pages/sql/SqlTabPage.tsx` (sửa), `frontend/src/pages/sql/components/SqlTabLabel.tsx` (sửa)
  - `frontend/src/pages/sql/navbar/DbTreeRow.tsx` (sửa), `frontend/src/pages/sql/navbar/DbProfiles.tsx` (sửa)
  - `frontend/src/locales/<7>/pages/sql/sqlNavbar.json` (sửa: `contextMenu.viewErd`)
- Bước thực hiện:
  1. `sqlTabStore.ts`: `SqlTab` thêm `erd?: { schema: string }`; action `openErdTab(profileId: string, database: string | null, schema: string): void` theo đúng khung `openTableTab` (tìm tab cùng `profileId`, `database`, `erd.schema` → kích hoạt; không có → tạo `{ profileId, database, erd: { schema } }`, `queryByTab[tabId] = ''`, kích hoạt). `closeProfileTables`: tab có `table` **hoặc** `erd` đều đóng; điều kiện "còn tab SQL" đổi thành `!table && !erd`. `serializeTabs`/`restoreTabs`: bỏ tab có `erd` như tab có `table`.
  2. `SqlTabPage.tsx`: `const ErdView = lazy(() => import('@/pages/sql/components/erd/ErdView'))`; `TabDetail` chọn theo loại (`table` → `TableStructureDetail`, `erd` → `<Suspense fallback={<Center h="100%"><Loader size="sm" /></Center>}><ErdView tabId={tabId} /></Suspense>`, khác → `SqlTabDetail`); selector trả chuỗi loại (`'table' | 'erd' | 'sql' | undefined`).
  3. `SqlTabLabel.tsx`: tab `erd` → icon `Network` (lucide-react) `1rem` + `TruncatedText` `t('erd.title', { schema })`.
  4. `DbTreeRow.tsx`: node `schema` gắn `data-profile-key={profileKey}`, `data-kind="schema"`, `data-schema={meta.name}`, `data-schema-database={meta.database ?? ''}`; node `database` giữ `data-profile-key`/`data-database` như branch 3 và thêm `data-kind="database"`. Không đặt `data-database` cho node schema (giữ menu database như cũ).
  5. `DbProfiles.tsx`: `onContextMenuRows` đọc thêm `data-kind`, `data-schema`, `data-schema-database` → state `menuErd: { database: string | null; schema: string } | null`: node schema → `{ database: schemaDatabase || null, schema }`; node database của provider `mysql`/`mariadb` có trạng thái `ready` → `{ database, schema: database }`; còn lại `null`. Reset ở `onChangeMenu(false)`. Menu: `menuErd !== null` và provider thuộc `sqlite | postgres | mysql | mariadb | sqlserver` → `Menu.Item` `leftSection={<Network size="1rem" />}` nhãn `contextMenu.viewErd` gọi `openErdTab(menuKey, menuErd.database, menuErd.schema)`; với node schema đây là mục duy nhất (không hiện mục profile/database); với node database MySQL/MariaDB đặt trên mục Close database.
  6. i18n 7 ngôn ngữ: `sqlNavbar.json` `contextMenu.viewErd`.
- Dùng lại: `openTableTab`, `closeProfileTables`, `Menu.ContextMenu` chung, `TruncatedText`.
- Hiệu năng: menu chung không đổi; `TabDetail` selector trả chuỗi (không re-render khi tab khác đổi).
- Hành vi cũ phải giữ: menu database (open/close) và profile như cũ (RG-F15-01); tab bảng mở/đóng/không lưu như cũ (RG-F15-02); `closeProfileTables` tạo tab SQL mới khi không còn tab SQL (RG-F15-03); khôi phục workspace bỏ tab không phải SQL (RG-F15-04).
- Không được làm: không lưu tab ERD vào `tabs.json`; không đổi `submodule_tab_mng.go`, `TabStrip.tsx`.
- Phụ thuộc: F14.
- UI 3 cỡ: icon `1rem`, chữ `TruncatedText` trong `Group wrap="nowrap"` như nhãn tab bảng.
- Tiêu chí xong: chuột phải schema `public` → "View ERD" → tab "ERD public"; mở lần hai chuyển sang tab cũ; MySQL chuột phải database đã mở → "View ERD"; MongoDB/Redis không có mục; ngắt kết nối profile → tab ERD đóng; khởi động lại app → tab ERD không còn.

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| F13 | react-tester | `test/pages/sql/utils/erdGraph.test.ts`, `utils/erdLayout.test.ts` (mock `elkjs/lib/elk-api`) | như tiêu chí F13; ghost không trùng; schema rỗng; layout reject khi ELK lỗi; instance ELK tạo một lần; kích thước theo `rootPx` 14/16/18 |
| F14 | react-tester | `test/pages/sql/components/erd/ErdView.test.tsx`, `ErdTableNode.test.tsx` (mock `@xyflow/react` tối thiểu: `ReactFlow` render node qua `nodeTypes`) | loading/error/layoutError/empty; Refresh abort lượt trước; unmount không set state; double click gọi `openTableTab`; nút Panel gọi `fitView/zoomIn/zoomOut`; node PK/FK/notNull/ghost; đổi scale → layout lại |
| F15 | react-tester | `stores/sqlTabStore.erd.test.ts`, `SqlTabPage.test.tsx`, `SqlTabLabel.test.tsx`, `navbar/DbProfiles.test.tsx`, `navbar/DbTreeRow.test.tsx` | `openErdTab` tạo/kích hoạt; `closeProfileTables` đóng ERD; serialize bỏ ERD; menu schema/database MySQL/Mongo không có; data-attr schema |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-F15-01 | react-tester | `DbProfiles` menu | profile PG đã kết nối, database `ready` và `closed` | chuột phải node database; chuột phải thẻ profile | Close database / Open database; Connect/Disconnect/Refresh/Edit/Delete như cũ |
| RG-F15-02 | react-tester | `openTableTab` | tab bảng đã mở | mở lại cùng bảng | chuyển sang tab cũ, không tạo tab mới |
| RG-F15-03 | react-tester | `closeProfileTables` | chỉ còn tab bảng + tab ERD của profile | gọi | đóng cả hai, tạo một tab SQL mới và kích hoạt |
| RG-F15-04 | react-tester | `serializeTabs`/`restoreTabs` | tab SQL có file + tab bảng + tab ERD | serialize rồi restore | chỉ tab SQL được lưu/khôi phục, `activeTab` như cũ |

- Test cũ phải pass nguyên trạng: `test/pages/sql/stores/sqlTabStore.tables.test.ts`, `sqlTabStore.test.ts`, `sqlTabStore.dirty.test.ts`, `hooks/useSqlTabPersistence.test.ts`, `components/tabs/*` (TabStrip).
- Test cũ được phép sửa theo plan: không có.

## Checklist verifier
- [ ] coverage include: `erdGraph.ts`, `erdLayout.ts`, `components/erd/ErdView.tsx`, `components/erd/ErdTableNode.tsx`, `sqlTabStore.ts`, `SqlTabPage.tsx`, `SqlTabLabel.tsx`, `DbTreeRow.tsx`, `DbProfiles.tsx`.
- [ ] `vite build`: `@xyflow/react`, `elkjs` và `ErdView` nằm trong chunk riêng (không ở chunk entry); `elk-worker.min.js` có trong `dist/assets`.
- [ ] Đo ERD schema PG 200 bảng (Docker, script tạo bảng + 199 FK): ghi `erd:fetch`, `erd:layout`, `erd:render`, `erd:total` (đọc từ `console.debug`) vào log verifier.
- [ ] key `erd.*` (11) và `contextMenu.viewErd` đủ 7 ngôn ngữ; `knip` không báo dependency thừa.
- [ ] test tay (ghi vào report): ERD trong `wails3 dev` và bản build WebView2 (worker tải được), theme sáng/tối, 3 cỡ.

## Checklist review
- [ ] bất biến: `signal.aborted` sau `await` trong `ErdView`; `elkjs`/`@xyflow/react` chỉ import từ module lazy; không lưu vị trí; tab ERD không vào `serializeTabs`.
- [ ] hành vi cũ phải đọc lại: RG-F15-01..04.
- [ ] rủi ro: Worker trong WebView2 (chưa xác minh); React Flow trong tab ẩn `display-none` (fitView chỉ gọi khi đã vẽ); 200 bảng × nhiều cột ở minimap.
- [ ] không được đổi: Rust, Go, `TabStrip.tsx`, `submodule_tab_mng.go`, `vite.config.ts` (không cần cấu hình worker vì dùng `?url`).

## Tiêu chí xong của branch
- [ ] Chuột phải schema (SQLite/PG/SQL Server) hoặc database (MySQL/MariaDB) → "View ERD" → tab vẽ bảng + FK (kể cả nhiều cột, tự tham chiếu, sang schema khác).
- [ ] Kéo, zoom, fit, minimap, Refresh, double click mở TableStructure; schema rỗng/không FK đúng; sáng/tối và 3 cỡ đúng.
- [ ] ERD tải lazy; có số đo 200 bảng.
