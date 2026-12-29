# Điều tra sprint-23

- Cập nhật: 2026-12-28
- Commit gốc: 0308855883c3dd972ebb804654318e8e95c1c2c9 (staging; chưa commit: `frontend/package.json` bump oxlint, `rust/Cargo.lock` thiserror, `memory/MEMORY.md`)

Viết tắt đường dẫn: `fe/` = `frontend/src/`, `sql/` = `frontend/src/pages/sql/`, `t/` = `frontend/src/test/`, `db/` = `internal/modules/db/`, `drv/` = `rust/src/drivers/`.

## 0. Độ mới của graph
- `graphify update .`: thành công (23 file .sql không parse do thiếu tree_sitter_sql).

## 1. R1: Bản thử ERD GPUI
Xem [investigation/R1.md](investigation/R1.md). Không chạm symbol hay file đang có.

## 2. R10: Ô lọc bảng trên cây

### 2.1 Luồng hiện tại
- `sql/navbar/DbProfiles.tsx:230-256` `rows` useMemo → `flattenTreeCached` (:247; `sql/utils/flattenTree.ts:51-55`) → `useVirtualizer` :262-270 (overscan 10) → render :328-460 → `DbTreeRow` :378-386 (`onOpenTable=openTableTab` :384) hoặc `DbTreeStatusRow` :388.
- Cây: `sql/stores/dbTreeStore.ts:131-206` loadTree → `sql/utils/dbObjectSource.ts:115` `buildTreeNodes` / `:147-192` `buildDatabaseNodes`; nhóm = `GroupKind` :26. Không xuống backend.

### 2.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do | Dòng |
|---|---|---|---|
| `sql/navbar/DbProfiles.tsx` | Sửa | chèn hàng lọc/hàng "không khớp", giữ chữ lọc ngoài hàng bị gỡ | :43-55, 230-256, 262-316, 328-460 |
| `sql/navbar/DbTreeFilterRow.tsx` | Tạo (plan cũ) | hàng ô lọc | |
| `sql/utils/treeFilter.ts` | Tạo (plan cũ) | lọc hàng đã flatten | |
| `fe/locales/*/pages/sql/sqlNavbar.json` (7) | Sửa | key lọc | nhóm `tree.*` |

### 2.3 Symbol đang có bị chạm
| Symbol | Vị trí | Khai báo | Nơi gọi trực tiếp | Gián tiếp | Test |
|---|---|---|---|---|---|
| `ListRow` | DbProfiles.tsx:43 | `type ListRow =` | nội bộ | SqlNavbar | DbProfiles*.test.tsx |
| `getRowHeight` | DbProfiles.tsx:50 | `const getRowHeight = (row: ListRow, index: number) =>` | virtualizer nội bộ | SqlNavbar | DbProfiles.test.tsx, DbProfilesTree.test.tsx |
| `DbProfiles` | DbProfiles.tsx:57 | `function DbProfiles()` | SqlNavbar | SqlWorkspace | `t/pages/sql/navbar/{DbProfiles,DbProfilesTree,DbProfilesErd}.test.tsx` |

`flattenTreeCached(nodes: TreeNodeData[], expanded: Record<string, boolean>): FlattenedTreeNodeData[]`: cache WeakMap theo node (`flattenTree.ts:4`), giữ identity cho hàng memo; test `t/pages/sql/utils/flattenTree.test.ts`.

### 2.4 File bị ảnh hưởng (không sửa)
| File | Do | Bậc | Có thể hỏng | Test |
|---|---|---|---|---|
| `sql/navbar/DbTreeRow.tsx` | props/hàng kề | 1 | dblclick :61-66, data attrs :69-75, memo :100 | DbTreeRow.test.tsx, DbTreeRowErd.test.tsx |
| `sql/navbar/SqlNavbar.tsx` | DbProfiles | 1 | chiều cao/cuộn | SqlNavbar.test.tsx |

### 2.5 Dùng lại được
- `fe/components/inputs/SearchInput.tsx:21` (props :7-18): chỉ gửi khi Enter/bấm nút, không theo từng phím; `FieldInput` cùng thư mục.
- `useRemeasureOnScale` `fe/common/hooks/useUiScale.ts:13-20` (đã gọi ở DbProfiles.tsx:272).
- Hàng trạng thái `DbTreeStatusRow` DbTreeRow.tsx:109.

### 2.6 Key, code
- Có: `sqlNavbar` `tree.{tables,collections,views,indexes,triggers,loading,empty,loadError,expand,collapse}`; chưa có key lọc. Key động `t(\`tree.${meta.name}\`)` DbTreeRow.tsx:94.

### 2.7 Hiệu năng
- 10.000 bảng; `rows` tính lại toàn bộ (useMemo :230-256); hàng cao `NODE_HEIGHT=28` (DbTreeRow.tsx:11); `enterDelays`/`slide` DbProfiles.tsx:277-310 chạy theo thay đổi `rows`.
- Menu đóng khi cuộn :316-326; `Menu.ContextMenu` bọc cả list, `onContextMenuRows` :151-159 dựa `[data-profile-key]`; spacer cũng mang key đó (:359).

### 2.8 Bẫy
- pitfalls 2026-12-25: tooltip cắt chữ dùng `TruncatedText`; component < 150 dòng (DbProfiles.tsx đã 463).

### 2.9 E2E
- Đường đi: `switchMode(page,'sql')` (`frontend/e2e/fixtures.ts:79`) → thẻ `[data-profile-key]` → nút `tree.expand` → dblclick nhóm `tree.tables`. Mẫu: `frontend/e2e/sql.spec.ts:75,123` (SQLite seed bằng `node:sqlite`); MongoDB: compose `mongo` profile `db`.
- Cây không có `onKeyDown`; không có hotkey toàn cục ở cửa sổ chính.

## 3. R11: Màn hình Objects

### 3.1 Luồng hiện tại (mẫu để nối lệnh mới)
- Schema: `dbObjectSource.ts` → `GetSchemaMetadata` `internal/handlers/db_handler.go:147-152` → `db/module.go:344` → `db/submodule_conn_mng.go:627-652` (`dbConnOf` :544-560, `dbConnFail` :563-574, `metaTimeout` 30s module.go:147) → `callNativeRaw` `db/submodule_native_mng.go:121` → `rust/src/dispatch.rs:135` → `drv/actor.rs:299-334` → `schema_metadata`.
- Tab: cây dblclick → `sql/stores/sqlTabStore.ts:315-340` `openTableTab` → `sql/SqlTabPage.tsx:9-14` → `TableStructureDetail` | `SqlTabDetail`; khung `fe/components/tabs/TabStrip.tsx:32-70` → `TabFrame.tsx:53-83`.
- Chưa có lệnh lấy thống kê mọi bảng hay đếm dòng.

### 3.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do | Dòng |
|---|---|---|---|
| `rust/src/protocol/mod.rs` | Sửa | params lệnh mới | :119-167 |
| `rust/src/dispatch.rs` | Sửa | route | :52-87, 123-152 |
| `drv/mod.rs` | Sửa | `Cmd`, request, supported_by | :69-144 |
| `drv/actor.rs` | Sửa | trait, run arm | :138-212, 289-334 |
| `drv/{sqlite,postgres,mysql,sqlserver,mongodb}/actor.rs` (+ `sqlite/schema.rs`) | Sửa | cài lệnh, METHODS; SQL đếm/quote | xem 3.7 |
| `rust/README.md` | Sửa | theo quy trình 5 chỗ | :50-62 |
| `models/db/table_stats.go`, `table_stats_json.go`, `models/alias.go` | Tạo/Tạo/Sửa | DTO; alias | alias.go:174-179, 256-259 |
| `db/{module,submodule_conn_mng,submodule_query_mng}.go`, `internal/handlers/db_handler.go` | Sửa | binding + luồng gọi, huỷ | handler :147-189; query_mng :187-264 |
| `sql/utils/dbObjectSource.ts` | Sửa | gọi binding | :243-262 |
| `sql/stores/sqlTabStore.ts` | Sửa | tab Objects cố định: đóng, thứ tự, lưu/khôi phục, ngắt kết nối | :95-130, 288-313, 342-380, 569-622 |
| `fe/components/tabs/{TabStrip,TabFrame}.tsx`, `FixedTab.tsx` (tạo) | Sửa/Tạo | tab không đóng/kéo | TabStrip :17-70; TabFrame :10-24, 59-83 |
| `sql/SqlTabPage.tsx` | Sửa | render Objects | :9-22 |
| `sql/components/objects/{ObjectsView,ObjectRow}.tsx`, `Objects.module.css`, `sql/hooks/useTableStats.ts` | Tạo (plan cũ) | UI, tải/huỷ | |
| `fe/locales/*/pages/sql/{sqlTab,sqlNavbar}.json`, `*/messages/ipcMessage.json` | Sửa | key `objects.*`, mã lỗi | |

`frontend/bindings/**` sinh lại bằng generator.

### 3.3 Symbol đang có bị chạm
| Symbol | Vị trí | Khai báo | Nơi gọi trực tiếp | Gián tiếp | Test |
|---|---|---|---|---|---|
| `Cmd` | drv/mod.rs:69 | `pub enum Cmd {` | dispatch.rs, drv/actor.rs | `ask` | `rust/tests/unit/drivers/mod.rs` |
| `supported_by` | drv/mod.rs:107 | `pub fn supported_by(&self, driver: Option<&str>) -> bool {` | dispatch.rs:76 | mọi lệnh | như trên |
| trait driver | drv/actor.rs:138,158,184 | `fn table_rows<'a>(` … `fn table_info(` `fn schema_metadata(` | run loop :212 | dispatch | `rust/tests/unit/drivers/actor.rs` |
| `dbConnOf` | conn_mng.go:544 | `func (m *submoduleConnMng) dbConnOf(profileId, database string) (uint64, string, error) {` | schemaMetadata và lệnh metadata | handler | `db/submodule_conn_mng_test.go` |
| `openTableTab` | sqlTabStore.ts:315 | `openTableTab: (profileId, database, schema, name) => {` | DbProfiles.tsx:92,384; SqlWorkspace.tsx:64 | cây, event `DbOpenTable` từ ERD | `t/pages/sql/stores/sqlTabStore.tables.test.ts` |
| `closeProfileTables` | :342 | `closeProfileTables: (profileId, database) => {` | DbProfiles.tsx:112,142,179 | ngắt/xoá/đóng database | tables, dirty, file test |
| `canClose` | :95 | `const canClose = (tabList: Record<string, SqlTab>, tabId: string) =>` | :116,:289 | đóng tab (cần >1 tab) | sqlTabStore.test.ts |
| `serializeTabs`/`restoreTabs` | :569/:586 | `serializeTabs: () => {` `restoreTabs: saved => {` | useSqlTabPersistence.ts:28; `sql/utils/sqlTabPersistence.ts:19`; SqlWorkspace.tsx:38 | khởi động, lưu tabs | sqlTabStore.*.test.ts, useSqlTabPersistence.test |
| `moveTab`, `countSqlTabs` | :303, :152 | `const countSqlTabs = () => …` | TabStrip; `addTab` :256-271 | thứ tự = thứ tự key object; đếm tab `!tab.table` | sqlTabStore.test.ts |
| `TabStrip` | TabStrip.tsx:32 | `function TabStrip(...)` (props :17-26) | S3TabPage.tsx:18, SqlTabPage.tsx:20 | S3 và SQL | TabStrip.test.tsx |
| `TabFrame` | TabFrame.tsx | props :10-24 | TabStrip; ERD | S3, SQL, ERD | `t/components/tabs/TabFrame.*.test.tsx` |

`SqlTab` :36-43 (`table?` TabTable :33) chưa có loại tab khác.

### 3.4 File bị ảnh hưởng (không sửa)
| File | Do | Bậc | Có thể hỏng | Test |
|---|---|---|---|---|
| `fe/pages/s3/S3TabPage.tsx` | TabStrip | 1 | tab S3 | S3TabPage*.test (chưa xác minh tên) |
| `pages/erd/components/ErdTabs.tsx` | TabFrame | 1 | tab ERD | test ERD (`t/_helpers/erd.ts`) |
| `sql/components/{SqlTabDetail,SqlTabLabel}.tsx`, `tableStructure/TableStructureDetail.tsx` | sqlTabStore | 1 | tab không có `table`/`profileId` hiện như tab query (SqlTabLabel :21-48) | SqlTabPage*.test.tsx |
| `sql/SqlWorkspace.tsx` | store, persistence | 1 | khôi phục tabs :31-49, thả file :52-59 | `t/pages/sql/SqlWorkspace*.test.tsx` |
| `sql/utils/sqlTabPersistence.ts`, `hooks/useSqlTabPersistence.ts` | serializeTabs | 1 | tab cố định bị ghi vào tabs.json | useSqlTabPersistence test |
| `pages/erd/{stores/erdStore.ts:9,components/ErdPropertyPanel.tsx:9}` | dbObjectSource | 1 | chỉ khi đổi export cũ | dbObjectSource test |

### 3.5 Dùng lại được
- `loadSchemas`/`loadSchemaMetadata`/`toInput`/`TableRef` `dbObjectSource.ts:198,217,245,243`; `selectNode` `dbTreeStore.ts:287-289`.
- `databaseOfNode`/`isNodeOf` `dbObjectSource.ts:57-60`.
- `EmptyState` `fe/components/display/EmptyState.tsx:11` (props chỉ `text`, `kind`; không có `action`).
- `TruncatedText`, `formatFileSize` `fe/common/utils/stringUtils.ts:91`, `SearchInput`.
- Huỷ theo requestId: `execute` `db/submodule_query_mng.go:210-264` (cancels.begin), `CancelDbRequest` `db_handler.go:184`.

### 3.6 Code, key, event
- Mã đã dùng tới `DBE033`, `DBW004`, `DBS004` (`fe/locales/en/messages/ipcMessage.json:97-137`); kế tiếp `DBE034`, `DBW005`, `DBS005`. `DBE007` = bảng không tồn tại.
- Chưa có key `objects.*`.

### 3.7 Hiệu năng
- 10.000 bảng; một lượt gọi. Nơi cài metadata: `drv/sqlite/schema.rs:140` (quote_ident :47), postgres `actor.rs` :117, mysql :153, sqlserver :213, mongodb :105. SQLite/MongoDB không có comment bảng (requirement dòng 69).
- Actor mỗi kết nối xử lý tuần tự: đếm lâu chặn lệnh khác trên cùng kết nối (chưa xác minh kết nối nào dùng: xem `dbConnOf`).

### 3.8 Bẫy
- pitfalls 2026-12-25: huỷ lời gọi Wails reject ngay, bỏ response trễ (callIPC trả null); nhóm bẫy huỷ Rust (dòng 94,96,97,98,111).
- pitfalls dòng 92,93,104,105,107: tab strip.

### 3.9 E2E
- Đường đi: như 2.9, chọn node database/schema → tab Objects; mở bảng tên tab `tableStructure` `tab.data` (`sql.spec.ts:123`).
- test-env: `postgres` (profile `db`), `mysql`, `mariadb`, `mongo` (`db`), `mssql` (profile `mssql`).
- Plan cũ: VF-DBO-01..07.

## 4. R12: Filter & Sort

### 4.1 Luồng hiện tại
- `sql/components/tableStructure/TableDataView.tsx:39-51` → `sql/hooks/useTableRows.ts:40-138` → `dbObjectSource.ts:343-354` `openTableRows` / `:357-362` `fetchTableRows` → `streamCursorRows` :263-337 → `db_handler.go:163-168` → `db/module.go:384` → `submodule_query_mng.go:290-315` `openTableRows` (tabConnOf `conn_mng.go:473-540`, queryTimeout 5m, **không** requestId/cancel registry) → `dispatch.rs:147-152` `tableRows` → `drv/actor.rs:289-298` → `table_rows` từng driver.

### 4.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do | Dòng |
|---|---|---|---|
| `rust/src/protocol/mod.rs` | Sửa | `TableRowsParams` nhận filter/sort | :141-147 |
| `drv/table_filter.rs` | Tạo (plan cũ) | dựng WHERE/ORDER BY | |
| `drv/{mod,actor}.rs`, `dispatch.rs` | Sửa | truyền params | mod :72; actor :138-147, 289-298; dispatch :147-152 |
| `drv/{sqlite,postgres,mysql,sqlserver,mongodb}/actor.rs` | Sửa | áp điều kiện | sqlite :196-203, 694-741; postgres :540, 682-717; mysql :389, 557-585; sqlserver :450, 629-655; mongodb :272, 327-357 |
| `drv/mongodb/shell.rs` | Sửa | parse document filter/sort | :92 |
| `models/db/query_input.go` | Sửa | `OpenTableRowsInput` | :32-39 |
| `db/{submodule_query_mng,module}.go`, `db_handler.go` | Sửa | params, huỷ, lỗi | query_mng :33-39, 290-315 |
| `dbObjectSource.ts`, `useTableRows.ts`, `TableDataView.tsx` | Sửa | giữ điều kiện, nút, khung | :343-354; :22-171; :34-280 |
| `tableStructure/DataFilterPanel.tsx(.module.css)` | Tạo (plan cũ) | UI | |
| `fe/locales/*/pages/sql/tableStructure.json` (7), `ipcMessage.json` | Sửa | key `filter.*` | |

### 4.3 Symbol đang có bị chạm
| Symbol | Vị trí | Khai báo | Nơi gọi trực tiếp | Gián tiếp | Test |
|---|---|---|---|---|---|
| `TableRowsParams` | protocol/mod.rs:141 | `pub struct TableRowsParams {` | dispatch.rs:147 | Go `tableRowsParams` (JSON) | ~23 file `rust/tests` (sqlite_table_rows, sqlite_cursor, sqlite_exec, sqlite_golden, mongo, mssql, mysql, postgres_cancel_race, dispatch_open, unit/drivers/*) |
| trait `table_rows` | drv/actor.rs:138 | `fn table_rows<'a>(` | run loop :289 | dispatch | như trên |
| `tableRowsParams` | query_mng.go:33 | `type tableRowsParams struct` | openTableRows | handler | `submodule_query_mng_test.go` (không có case OpenTableRows) |
| `openTableRows` (Go) | query_mng.go:290 | `func (m *submoduleQueryMng) openTableRows(` | module.go:384 | `DbHandler.OpenTableRows` | không có |
| `OpenTableRowsInput` | query_input.go:32 | `type OpenTableRowsInput struct` | handler, module, query_mng, alias.go:179 | binding FE | không có |
| `openTableRows` (TS) | dbObjectSource.ts:343 | `export const openTableRows = async (tabId: string, ref: TableRef, signal: AbortSignal): Promise<TableRows \| null> => {` | useTableRows.ts | TableDataView | dbObjectSource.test |
| `useTableRows` | useTableRows.ts:22 | `export function useTableRows(tabId: string, profileId: string, database: string \| null, schema: string, table: string) {` | TableDataView.tsx:39 | TableStructureDetail.tsx:143 | useTableRows.test |
| `TableDataView` | :34 | `function TableDataView({ tabId, profileId, database, schema, table }: TableDataViewProps) {` | TableStructureDetail.tsx:7,143 | SqlTabPage | TableDataView.test.tsx |

### 4.4 File bị ảnh hưởng (không sửa)
| File | Do | Bậc | Có thể hỏng | Test |
|---|---|---|---|---|
| `tableStructure/TableStructureDetail.tsx` | TableDataView | 1 | state lọc mất khi đổi tab con | TableStructureDetail{,.data}.test.tsx |
| `sql/hooks/useTableEdits.ts` | rows từ useTableRows | 1 | sửa/commit trên dữ liệu lọc (khoá hàng, dirty) | useTableEdits.test |
| `fe/components/display/{dataGrid,mongoView}` | rows/columns | 2 | trạng thái rỗng còn header | DataGrid, MongoTree/MongoGrid test |

### 4.5 Dùng lại được
- `enum Param` và `is_integer`/`is_canonical_number`/`pg_cast_type` `drv/commit.rs:25-31,98,125,150` (`decode_hex` :169 private).
- `parse_one(text) -> Res<(Document, usize)>` `drv/mongodb/shell.rs:92`; `command.rs:185` parse_shell (private hay không: chưa xác minh).
- Huỷ: xem 3.5. Xác nhận Refresh C000014 `TableDataView.tsx:127-132`.
- `fe/components/inputs/{combobox/Combobox,SelectInput,FieldInput,SegmentedControl}`.

### 4.6 Code, key
- Chưa có `filter.*` trong `tableStructure` (nhóm có: tab, column, index, constraint, fk, edit, picker, mongo, …). Mã: xem 3.6.

### 4.7 Hiệu năng
- Trang 10.000 hàng / 16 MiB (`db/module.go:150,153`); hàng 100k+ giữ trong state cục bộ của hook; cursor `cursorRef` useTableRows.ts:37-38; Fetch all :146-161. MySQL/SQL Server đang `SELECT *` (`actor.rs:581-585`, `:651-655`). Redis không có `table_rows`.

### 4.8 Bẫy
- pitfalls 2026-12-25 huỷ Wails (xem 3.8); pitfalls:99 lỗi Fetch All đến muộn sau khi rời tab.

### 4.9 E2E
- Đường đi: `sql.spec.ts:123` (mở dữ liệu bảng từ cây) → toolbar tab Data (`TableDataView.tsx:175-243`). Seed SQLite; các DB khác như 3.9.

## 5. R14: Chi tiết bản cập nhật

### 5.1 Luồng hiện tại
- `fe/components/modals/setting/UpdateSection.tsx:12-75` (nút view release :33, :67-71) → `fe/common/stores/updateStore.ts:36-80` → `internal/handlers/update_handler.go:22-42` → `internal/modules/update/submodule_update_mng.go:199-266` `runCheck` → `fetchRelease` :270 → Wails `updater.Release` (v3.2.0 `pkg/updater/types.go:36,40` `Notes`; `providers/github/github.go:147` = `rel.Body`).
- Body release = mục `## [version]` của `CHANGELOG.md` + dòng link "**Full changelog**" (`.github/scripts/release-notes.sh`; `release.yml:39,87`, `pre-release.yml:43,89`). Chỉ CHANGELOG tiếng Anh, chỉ một phiên bản.

### 5.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do | Dòng |
|---|---|---|---|
| `models/update/update_state_output.go` | Sửa | thêm ghi chú (chưa có) | struct |
| `internal/modules/update/submodule_update_mng.go` | Sửa | gán khi có bản mới | :250-256 |
| `fe/common/stores/updateStore.ts` | Sửa | setState liệt kê field tường minh; reset | :39-41, 77-80 |
| `UpdateSection.tsx` | Sửa | nút Detail, bỏ nút view release | :16-33, 53-72 |
| `fe/components/modals/lazyModals.ts` | Sửa | mở modal lazy | mẫu `loadModal` |
| `fe/components/display/markdown/{MarkdownText.tsx,parseMarkdown.ts,MarkdownText.module.css}` | Tạo (plan cũ) | render an toàn | |
| `fe/components/modals/updateDetail/UpdateDetailModal.tsx` | Tạo (plan cũ) | modal | |
| `fe/locales/*/components/modals/settingModal.json`, `*/components/layouts/appUpdate.json` | Sửa | `update.detail`, `detail.*`; bỏ `update.viewRelease` | en settingModal.json:30-46 |

### 5.3 Symbol đang có bị chạm
| Symbol | Vị trí | Khai báo | Nơi gọi trực tiếp | Gián tiếp | Test |
|---|---|---|---|---|---|
| `UpdateStateOutput` | models/update | struct {Supported, State, CurrentVersion, Version, ReleaseUrl, Written, Total, ErrorCode} | update_mng (`st`, :228,:249,:490), events.go (`update:state-changed`), alias.go:310, binding | FE `UpdateState` | không có test Go |
| `runCheck` | update_mng.go:199 | `func (m *submoduleUpdateMng) runCheck(ctx context.Context, retry bool) error {` | `check` :193 | module.Check :69 → CheckUpdate | không có |
| `useUpdateStore` | updateStore.ts:36 | `export const useUpdateStore = createAppStore<UpdateState & UpdateAction>(set => {` | useAppUpdate.tsx:25, UpdateSection.tsx:16, SettingModal.tsx:18,45 | App | `t/common/stores/updateStore.test.ts` |
| `UpdateSection` | :12 | `function UpdateSection() {` | SettingModal.tsx:27,238 | Settings | `t/components/modals/setting/UpdateSection.test.tsx` |

### 5.4 File bị ảnh hưởng (không sửa)
| File | Do | Bậc | Có thể hỏng | Test |
|---|---|---|---|---|
| `modals/setting/SettingModal.tsx` | UpdateSection, modal chồng | 1 | thay đổi chưa Apply; z-index (`fe/common/utils/modalUtils.ts:110`, BASE 200) | SettingModal{,FontSize}.test.tsx |
| `fe/common/hooks/useAppUpdate.tsx` | store | 1 | xem 6 | useAppUpdate.test.tsx |

### 5.5 Dùng lại được
- `createMantineModal` `modalUtils.ts:110`; `Browser.OpenURL` UpdateSection.tsx:33; `releaseURL` update_mng.go:556.
- Markdown/sanitizer: không có, đã grep `react-markdown|markdown|dompurify|marked` trong `frontend/package.json`.

### 5.6 Code, key, event
- `appUpdate`: available, downloading, progress, progressUnknown, ready, button.{download,install}. `settingModal.update.*`: title, currentVersion, check, download, install, viewRelease, status.* (động `t(\`status.${state}\`)`); lỗi `ipcMessage:update.${errorCode}`. Event `update:state-changed`.

### 5.7 Hiệu năng
- `onProgress` (update_mng.go:403) phát toàn bộ state ~200 ms: field ghi chú trong state sẽ gửi lại mỗi lần.
- CHANGELOG có heading `###`, list, bold, code span, link.

### 5.8 Bẫy
- pitfalls:88 `await Modal.show()` treo khi thành công (resolve trước hide). pitfalls:117 bản dịch dài tràn.

### 5.9 E2E
- Server mode không chạy updater thật: bơm `window._wails.dispatchWailsEvent({name:'update:state-changed', data})` với `supported:true` (pitfalls:35). Mở Settings bằng ActionIcon tên = `settingModal` `title`. Chưa có spec e2e nào chạm update; mẫu `frontend/e2e/settings.spec.ts`.

## 6. R15: Nút tiến độ trên thanh tiêu đề

### 6.1 Luồng hiện tại
- `App.tsx` → `components/layouts/AppUpdateToast.tsx` → `fe/common/hooks/useAppUpdate.tsx:21-89`: event :60 → `setState`; toast `available` :65, `downloading` + `UpdateProgress` :72-78, `ready` :79, còn lại dismiss :87; lỗi tải :42-43.
- Thanh tiêu đề: `fe/components/layouts/MainLayout.tsx:152-164` (Settings :153, History chỉ S3 :157-161, `WindowControls` :163); không subscribe update store.

### 6.2 File cần sửa / tạo
| File | Sửa/Tạo | Lý do | Dòng |
|---|---|---|---|
| `components/layouts/UpdateButton.tsx(.module.css)` | Tạo (plan cũ) | nút + popover | |
| `components/layouts/MainLayout.tsx` | Sửa | gắn nút trước Settings | :152-155 |
| `common/hooks/useAppUpdate.tsx` | Sửa | bỏ toast downloading | :25-33, 63-89 |
| `locales/*/components/layouts/appUpdate.json` | Sửa | `titleBar.*`; key `downloading` cũ | |

### 6.3 Symbol đang có bị chạm
| Symbol | Vị trí | Khai báo | Nơi gọi trực tiếp | Gián tiếp | Test |
|---|---|---|---|---|---|
| `useAppUpdate` | useAppUpdate.tsx:21 | `export function useAppUpdate() {` | AppUpdateToast.tsx | App.tsx | useAppUpdate.test.tsx, AppUpdateToast.test.tsx, App.test.tsx |
| `MainLayout` | MainLayout.tsx:69 | `function MainLayout() {` | App.tsx | — | `t/components/layouts/MainLayout*.test.tsx` (11 file) |

### 6.4 File bị ảnh hưởng (không sửa)
| File | Do | Bậc | Có thể hỏng | Test |
|---|---|---|---|---|
| `components/display/UpdateProgress.tsx` (props `{written,total}`) | dùng thêm nơi | 1 | bề rộng trong popover | `t/components/display/UpdateProgress.test.tsx` |
| `components/layouts/AppUpdateToast.tsx`, `App.tsx` | useAppUpdate | 1 | toast ready/available | như 6.3; AppBroadcast.test.tsx |

`pages/erd/ErdApp.tsx:67-73` không dùng MainLayout hay toast cập nhật.

### 6.5 Dùng lại được
- `UpdateProgress` (đang dùng ở useAppUpdate.tsx:76, UpdateSection.tsx:52); `install` của store (ConfirmModal C000009/C000010, updateStore.ts:64-75); `components/buttons/ActionIcon`.

### 6.6 Code, key
- Xem 5.6.

### 6.7 Hiệu năng
- Cập nhật ~200 ms (5.7); `useAppUpdate` subscribe `written,total` :25-33.

### 6.8 Bẫy
- pitfalls:90 Mantine Popover 9.9.1 ẩn nội dung trong jsdom (`hideDetached`). Vùng kéo: header `--wails-draggable: drag` :131, nhóm nút `no-drag` + `data-no-maximise` :152; dblclick loại trừ `button, [data-no-maximise]` :111 (dropdown qua portal: chưa xác minh sự kiện React có nổi lên header).

### 6.9 E2E
- Như 5.9; selector: nút trong header cạnh nút Settings.

## 8. Tổng hợp file của sprint
| File | Loại | R | Test sẵn có |
|---|---|---|---|
| Thư mục bản thử + báo cáo | Tạo | R1 | không |
| `sql/navbar/DbProfiles.tsx`; (tạo) `DbTreeFilterRow.tsx`, `utils/treeFilter.ts` | Sửa/Tạo | 10 | DbProfiles*.test |
| `sql/navbar/{DbTreeRow,SqlNavbar}.tsx` | Ảnh hưởng | 10 | có |
| `rust/src/{protocol/mod,dispatch}.rs`, `drv/{mod,actor}.rs`, 5 `drv/*/actor.rs` | Sửa | 11,12 | rust/tests |
| `drv/sqlite/schema.rs`, `rust/README.md` | Sửa | 11 | rust/tests |
| `drv/mongodb/shell.rs`; (tạo) `drv/table_filter.rs` | Sửa/Tạo | 12 | rust/tests/mongo |
| (tạo) `models/db/table_stats{,_json}.go`; `models/alias.go` | Tạo/Sửa | 11 | không |
| `models/db/query_input.go` | Sửa | 12 | không |
| `db/{module,submodule_query_mng}.go`, `handlers/db_handler.go` | Sửa | 11,12 | query_mng_test, db_handler_test |
| `db/submodule_conn_mng.go` | Sửa | 11 | conn_mng_test |
| `sql/utils/dbObjectSource.ts` | Sửa | 11,12 | có |
| `sql/stores/sqlTabStore.ts`, `SqlTabPage.tsx`, `fe/components/tabs/{TabStrip,TabFrame}.tsx`; (tạo) `FixedTab.tsx`, `components/objects/*`, `hooks/useTableStats.ts` | Sửa/Tạo | 11 | có (file cũ) |
| `sql/{SqlWorkspace.tsx,components/SqlTabDetail.tsx,components/SqlTabLabel.tsx,utils/sqlTabPersistence.ts,hooks/useSqlTabPersistence.ts}`, `pages/s3/S3TabPage.tsx`, `pages/erd/{stores/erdStore.ts,components/ErdTabs.tsx,components/ErdPropertyPanel.tsx}` | Ảnh hưởng | 11 | có |
| `sql/hooks/useTableRows.ts`, `tableStructure/TableDataView.tsx`; (tạo) `DataFilterPanel.tsx` | Sửa/Tạo | 12 | có |
| `tableStructure/TableStructureDetail.tsx`, `hooks/useTableEdits.ts`, `display/{dataGrid,mongoView}` | Ảnh hưởng | 12 | có |
| `models/update/update_state_output.go`, `update/submodule_update_mng.go` | Sửa | 14 | không |
| `updateStore.ts`, `UpdateSection.tsx`, `lazyModals.ts`; (tạo) `display/markdown/*`, `modals/updateDetail/*` | Sửa/Tạo | 14 | có |
| `SettingModal.tsx` | Ảnh hưởng | 14 | có |
| `MainLayout.tsx`, `useAppUpdate.tsx`; (tạo) `UpdateButton.tsx` | Sửa/Tạo | 15 | có |
| `AppUpdateToast.tsx`, `App.tsx`, `UpdateProgress.tsx` | Ảnh hưởng | 15 | có |
| locales ×7: `sqlNavbar` (10,11), `sqlTab` (11), `tableStructure` (12), `ipcMessage` (11,12), `settingModal` (14), `appUpdate` (14,15) | Sửa | | |

## 9. Ma trận chồng lấn
| File / symbol | R |
|---|---|
| `drv/{mod,actor}.rs`, `dispatch.rs`, `protocol/mod.rs`, 5 driver | 11, 12 |
| `db/module.go`, `submodule_query_mng.go`, `db_handler.go`, bindings | 11, 12 |
| `dbObjectSource.ts`, `ipcMessage.json` | 11, 12 |
| Cơ chế huỷ requestId | 11, 12 |
| `sqlNavbar.json` | 10, 11 |
| `appUpdate.json`, `updateStore`, `useUpdateStore` | 14, 15 |

## 10. Điểm chưa rõ từ code
| # | R | Điều chưa rõ | Căn cứ | Các cách hiểu |
|---|---|---|---|---|
| Q1 | 1 | Vị trí mã, TDD/coverage, ngưỡng RAM, font, máy đo (câu hỏi mở của requirement) | requirement.md:147-152 | theo đề xuất ở đó hoặc khác |
| Q2 | 1 | "Zoom lớn nhất" không đặt trong code | ErdCanvas.tsx:186 | mặc định React Flow (cần kiểm trong `node_modules`) |
| Q3 | 1 | Chưa có bộ sinh schema 1000/2000 bảng; mốc sprint-21 đo server mode, RAM yêu cầu đo desktop | logs/erd_view/007-main-session.md:38-39 | đo lại bản hiện tại / dùng số cũ cho frame |
| Q4 | 10 | Nhóm Views có ô lọc không; `SearchInput` chỉ gửi khi Enter trong khi yêu cầu lọc khi gõ | requirement:53-54; SearchInput.tsx:7-18 | chỉ Tables/Collections; input mới hay `FieldInput` |
| Q5 | 11 | "Chọn database/schema" khi tab Objects chưa mở và với SQLite (cây phẳng `FLAT_PROVIDERS` :108) | dbObjectSource.ts:108; dbTreeStore.ts:287 | theo node đang chọn / node database suy ra từ profile |
| Q6 | 11 | Tab cố định khác với luật đóng khi còn >1 tab, và thứ tự tab theo key object | sqlTabStore.ts:95,303 | tab thật trong `tabList` / tab ngoài store |
| Q7 | 11,12 | Đếm và lọc cần huỷ được nhưng đường tableRows/metadata không có requestId | query_mng.go:290-315; conn_mng.go:627 | dùng registry như `execute` / cơ chế huỷ của Wails |
| Q8 | 14 | Ghi chú chỉ của bản mới nhất (bỏ qua các bản đã nhảy), tiếng Anh, có dòng "Full changelog" | release-notes.sh | chấp nhận nguyên / lọc dòng link |
| Q9 | 15 | Toast `available` giữ hay bỏ khi đã có nút; nút có hiện ở trạng thái `available` không | useAppUpdate.tsx:65; requirement:119,123 | yêu cầu chỉ nêu downloading/ready |
| Q10 | chung | Wails thực tế v3.2.0, CLAUDE.md ghi v3.1.0 | go.mod:18; frontend/package.json:36 | cập nhật tài liệu (cần người dùng đồng ý) |

Lệch plan sprint-22 đã thấy: `TableRowsParams` nay ở `protocol/mod.rs:141-147` (plan :139-146); `EmptyState` không có prop `action`; `runCheck` vẫn :199-266.

## 11. Lệnh đã chạy
- `graphify update .`; `graphify query/affected` cho dbObjectSource, sqlTabStore, table_rows, useUpdateStore.
- Grep nơi gọi: `openTableTab`, `closeProfileTables`, `serializeTabs`, `useDbTreeStore`, `useUpdateStore`, `tableRows` (rust/tests), mã `DB[EWS]0`.
- `cat .github/scripts/release-notes.sh`; grep `Notes` trong module cache Wails v3.2.0.
