# Plan SP-22/mongo_documents (R4, R13, R8: thanh công cụ tab Data và bỏ chọn; UI-1 tới UI-8)

- Trả lời: Q3=A, Q6=A, Q13=A, Q19–Q23=A, Q24=B, Q25=A
- Đọc thêm: `plan.md` mục 4 (màu nút)

## Thứ tự chạy
- N1–N4, F1–F9: đã xong (log 007–033), không giao lại.
- Nhóm 1 (một task): F10: react-tester (đỏ) → react-frontend (code, đo).
- Sau khi F10 đạt ngưỡng: e2e-writer sửa spec cũ và viết VF-MGD-07 tới 13 → verifier → review vòng 2.

## Hiện trạng và bảng tác động
Căn cứ: `investigation/bs-13.md` (mọi nút), `bs-14.md` (thẻ, cỡ chữ, icon, splitter), `bs-15.md` (test, spec bị hỏng). Cuộn Tree: `bs-16.md`. Gốc đường dẫn UI: `frontend/src/`.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `DbProfileItem`, `ConnectionProfileItem` | `pages/sql/navbar/DbProfileItem.tsx:62`, `pages/s3/navbar/ConnectionProfileItem.tsx:43` | cấu trúc thẻ | low | RG-F4-01 | bs-14 A |
| `Splitter` của `SqlWorkspace`, `S3Workspace` | `pages/sql/SqlWorkspace.tsx:78`, `pages/s3/S3Workspace.tsx:8` | kiểu dải | medium | RG-F4-02 | bs-14 E |
| `SqlTabActionBar`, `settingStore` | `pages/sql/components/SqlTabActionBar.tsx:199-213`, `common/stores/settingStore.ts:180` | thay nút, thêm action | medium | RG-F5-01 | bs-14 B |
| `DbTreeRow`, `BucketItem`, `ObjectItem` | `DbTreeRow.tsx:87-92`, `BucketItem.tsx:96`, `ObjectItem.tsx:90` | màu icon | low | RG-F6-01 | bs-14 D |
| `Button`, `ActionIcon` (wrapper) | `components/buttons/{Button,ActionIcon}.tsx` | mặc định đổi | high | RG-F7-01, RG-F8-01, RG-F8-02 | bs-13 §2, §3 |
| `ConfirmModal` | `components/modals/confirm/ConfirmModal.tsx` | thêm prop | medium | RG-F7-02 | bs-13 §4 |
| `SegmentedControl` (wrapper) | `components/inputs/SegmentedControl.tsx` | màu mặc định | low | RG-F8-03 | bs-13 dòng 140 |
| `MongoTree` | `components/display/mongoView/MongoTree.tsx` | thay hai nút trong hàng | medium | RG-F10-01 | bs-16 §6 |

## Quyết định kỹ thuật
- P1: feature `bench-alloc` mặc định tắt.
- Màu nút đặt bằng prop `color` ở nơi gọi, không thêm component mới. Xanh lá, xám chỉnh trong `design.css` chỉ cho nút (tương phản, bs-13 §1.2).
- Hộp xác nhận chỉ theo Q20 khi là xoá: `C000002`, `C000006`. Bỏ thay đổi (`C000012`–`C000016`) và Commit có xoá hàng (`C000018`) không phải hộp xoá: Huỷ đỏ, OK xanh lá.
- Nút trong toast do Sonner vẽ: không đổi.
- Ngoại lệ với `frontend.md:21` (dùng nút chung): chỉ nút xoá, thêm field trên hàng của Tree là `<button>` thuần (Q25).

## Hợp đồng giữa các lớp
### Rust ↔ Go
Không đổi method, JSON, mã lỗi. Câu lỗi: `invalid command: <lý do> at line L column C (<gợi ý>)`. F4–F8 không đổi Go; `SetSqlEditorFontSize(size)` đã nhận 8..32.

### Key i18n mới
| Namespace | Key | en | Placeholder |
|---|---|---|---|
| `sqlTab` | `tooltip.fontSize` | Editor font size (8–32 px) | |

Xoá `sqlTab` `tooltip.fontDecrease`, `tooltip.fontIncrease` ở 7 ngôn ngữ (F5).

## Task native (rust-native)
### N1–N4: đã xong (R4, log 007–012)
- N3: `$scope` không phải object → `$scope must be an object`. Khoá `aggregate`/`pipeline`/`create` lặp trong tuỳ chọn → `unsupported option <khoá>; it is already set by the call`.
- N4 (`commit.rs`): object là giá trị Extended JSON chỉ khi **khoá đầu** là khoá thẻ; ngược lại là `Document` đủ khoá, đúng thứ tự. Khoá thẻ đứng đầu mà còn khoá khác → `invalid JSON: …`.

## Task frontend (react-frontend)
### F1–F3: đã xong (R8, R13, R4 Q10, Q11; log 013)
- F1: sáu `ActionIcon`; Commit khi chỉ đọc có tooltip `edit.commitReadOnly`, `aria-label` luôn là `edit.commit`.
- F2: click lại hàng đang chọn duy nhất → bỏ chọn (Tree chờ 250 ms).
- F3: `mongoView/expansion.ts`; hai nút ở footer, bên trái `[data-mongo-switch]`, không có ở JSON. Ngưỡng với 10.000 document × 20 trường: Expand All ≤ 500 ms, bật/tắt một node ≤ 50 ms; cuộn: ngưỡng F9.

### F4: đã xong (UI-1, UI-3, UI-5; log 019, 020)
- Hai thẻ: vạch màu là `.card::before`, không còn phần tử stripe. Chữ S3/SQL: `top` theo `data-ui-size`, lệch ≤ 0,5px, chiều cao control như cũ.
- Hai workspace: separator có class `ds-split` (trong suốt; `--ds-accent` khi hover, kéo, focus), `lineSize={1}`, `withHandle={false}`. Splitter của ERD và dải editor/kết quả không đổi.
- Hành vi cũ phải giữ: RG-F4-01, RG-F4-02. Tiêu chí xong: VF-MGD-12.

### F5: đã xong (UI-2; log 021, 022)
- Hành vi đã chốt (`pages/sql/components/EditorFontSizeInput.tsx`, `common/stores/settingStore.ts`):
  1. `settingStore`: thêm `setSqlEditorFontSize: (px: number) => void`: kẹp về 8..32; bằng cỡ đang hiện → không làm gì (giá trị lưu 0 giữ là 0); khác → `set`, huỷ `fontSizeTimer`, 300 ms sau gọi `callIPC(SetSqlEditorFontSize, [size])`. `changeSqlEditorFontSize` giữ chữ ký, dùng chung đoạn `set` + timer.
  2. `EditorFontSizeInput` (không prop): Mantine `Autocomplete`, `w="4.5rem"`, cao `2.125rem` bằng nút cạnh nó, `flexShrink: 0`, `inputMode="numeric"`, `aria-label` và `Tooltip` là `tooltip.fontSize`. `data`: 8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32 (chuỗi); `filter` trả về mọi mục.
  3. State `draft: string | null`; hiện `draft ?? String(px)` với `px = sqlEditorFontSize || SQL_EDITOR_DEFAULT_PX[applied.size]`. Chọn mục, Enter, blur → ghi: chuỗi (đã trim) toàn chữ số → `setSqlEditorFontSize`; rỗng hoặc có ký tự khác → không ghi; cả hai đều đưa `draft` về `null`. Escape → `draft = null`, không ghi. `useEffect` theo `px` đặt `draft = null` để số chạy theo phím tắt.
  4. `SqlTabActionBar`: component này thay hai `ActionIcon` cuối, cùng vị trí.
- Hành vi cũ phải giữ: RG-F5-01.
- Tiêu chí xong: `getByRole('combobox', { name: <tooltip.fontSize> })` có trên thanh; gõ 20, Enter → editor 20px.

### F6: Màu icon theo loại (UI-4, UI-8)
- File (sửa): `common/theme/design.css`, `pages/sql/navbar/DbTreeRow.tsx`, `pages/s3/bucket/BucketItem.tsx`, `pages/s3/object/ObjectItem.tsx`
- Bước thực hiện:
  1. `design.css`, token `--ds-kind-*` = `light-dark(var(--mantine-color-X-8), var(--mantine-color-X-4))`: `database` violet, `schema` grape, `view` teal, `index` orange, `trigger` red; `group` yellow, bản sáng dùng `-9`; `table` = `var(--ds-accent)`.
  2. `DbTreeRow`: `color={`var(--ds-kind-${kind})`}`; collection MongoDB dùng `table`; database Redis dùng `database`; `opacity` khi chưa ready giữ nguyên.
  3. `BucketItem`: icon `var(--ds-kind-database)`; `ObjectItem`: icon thư mục `var(--ds-kind-group)`.
- Test: "Case mới" F6.
- Hành vi cũ phải giữ: RG-F6-01.
- Không được làm: thêm icon cho hàng file; tô màu chữ.
- Tiêu chí xong: `svg` của mỗi loại có `stroke="var(--ds-kind-<loại>)"`.

### F7: Nút nền đặc theo ý nghĩa: nền chung, modal, Settings (UI-6, UI-8, Q19, Q20)
- File (sửa): `common/theme/design.css`, `components/buttons/{Button,ActionIcon}.tsx`, `components/modals/confirm/ConfirmModal.tsx`, ba nơi gọi ở bước 3, và file modal ở bs-13 §3.2, §3.3 (`modals/**`), §3.4 (`modals/**`), §3.5 (`modals/**`)
- Bước thực hiện:
  1. `design.css`, selector `.mantine-Button-root, .mantine-ActionIcon-root`: `--mantine-color-green-filled: #1f7a33`, `-green-filled-hover: #19662b`, `--mantine-color-gray-filled: #6e6e73`, `-gray-filled-hover: #515154`. Chữ và icon trắng.
  2. Hai wrapper: mặc định `variant="filled"`, `color="gray"`, vẫn đứng trước `{...restProps}`. `CloseButton` không sửa: X đóng modal, drawer, panel không nền (Q22).
  3. `ConfirmModal`: prop `danger?: boolean`. Không có: Huỷ `color="red"`, OK `color="green"`. Có: Huỷ `gray`, OK `red`. Truyền `danger` ở `pages/s3/navbar/ConnectionProfiles.tsx:138`, `pages/sql/navbar/DbProfiles.tsx:136` (`C000002`), `pages/s3/object/ObjectListView.tsx:174` (`C000006`).
  4. Mọi nút modal, Settings: bỏ `variant` riêng, giữ `ds-pill`, vị trí, handler; đặt `color`:
     - `red`: mọi `button.cancel`, `oidcCancel`; `removeSelected`, `Trash2` ở `UploadFileList` (bỏ `ds-quiet`, `data-danger`).
     - `green`: nút xác nhận chính bên phải (OK, lưu, tạo, sửa, import, export, upload, gia hạn MFA, Apply, Save, cài bản cập nhật), OK của `DeleteResultModal`.
     - `blue`: `connect`, `oidcLogin`; testConnection, tải bản cập nhật, loadMore của `BucketPicker` (Q21).
     - `gray`: `today`, reset, `back`, `discard`, check, viewRelease, đóng của `HistoryModal`, copy, `chooseFile`, `selectFiles`, chọn file CA/DB.
     - `DeleteBucketModal`, `DeleteConfirmModal`: Huỷ `gray`, Xoá `red` (Q20).
  5. `SqlFileChoiceModal`: Huỷ `red`, primary `green`, secondary theo prop mới `secondaryColor?: 'gray' | 'green'` (mặc định `gray`); nơi gọi có nhãn saveAs (`pages/sql/stores/sqlTabStore.ts:210-215`) truyền `green`, dontSave dùng mặc định.
- Test: "Case mới" F7.
- Hành vi cũ phải giữ: RG-F7-01, RG-F7-02.
- Không được làm: đổi kích thước, thứ tự, điều kiện khoá; đổi màu badge, chữ trạng thái.
- Tiêu chí xong: mọi nút modal, Settings có `--button-bg` là `var(--mantine-color-<màu>-filled)`.

### F8: Nút nền đặc: thanh công cụ, danh sách, ERD, tab Data (UI-6, UI-7, UI-8)
- File (sửa): file ở bs-13 §3.1, §3.3–3.5 ngoài `modals/**`, `common/theme/design.css`, `components/inputs/SegmentedControl.tsx`, `components/inputs/segmentedControl.module.css`, `components/layouts/{MainLayout.tsx,MainLayout.module.css}`
- Bước thực hiện (bỏ `variant` riêng, và bỏ `ds-quiet` ở nút được tô):
  1. `blue`: connect, refresh, retry, openFile, tạo/thêm (profile, bucket, tab ở `TabStrip`, `ErdTabs`, `addRow`, thêm field `MongoTree.tsx:260`).
  2. `green`: `saveFile`, `saveMenu`, execute, commit, xác nhận thêm field (`MongoTree.tsx:223`).
  3. `red`: delete, deleteRow, xoá field, huỷ câu lệnh, `cancelAll`, huỷ một lần truyền, huỷ thêm field (`MongoTree.tsx:226`).
  4. `gray` (mặc định): encoding, fitColumns, rollback, `restoreRow`, back, clearSelected, moreActions, copy, tìm, find/replace/replaceAll, `Ellipsis` chọn giá trị, zoom/fit của ERD, chevron cuộn tab, Settings và lịch sử trên thanh tiêu đề, nút nổi của cửa sổ truyền file, Expand/Collapse All. `TableDataView.tsx:180` đổi màu theo vai trò: Xoá `red`, Khôi phục `gray`.
  5. `blue` (Q21): upload, download, import, export trên thanh công cụ, loadMore của `BucketListView`, `ObjectListView`.
  6. Chế độ đang bật `blue`, tắt `gray` (Q23), giữ `aria-pressed`:
     - Objects, Properties, khoá ngoại của `ErdToolbar`, tuỳ chọn của `FindReplacePanel`: `color={<đang bật> ? 'blue' : 'gray'}`, bỏ `variant` và `ds-quiet`.
     - Wrapper `SegmentedControl`: `color="blue"` đứng trước `{...props}` (áp mọi nơi gọi, gồm ba nơi trong modal). `segmentedControl.module.css`: `.label.label[data-active] { color: var(--mantine-color-white); }`.
     - S3/SQL: xoá `.segmentIndicator`, `.segmentLabel[data-active]` ở `MainLayout.module.css` và khoá `indicator` của `SEGMENT_CLASSES`; giữ `.segment`, `.segmentLabel`.
  7. Giữ không nền (Q19): đóng tab, `ComboboxClearButton`, X của `SearchInput`, `FilePathField`, `ErdObjectList`, `WindowControls`, mũi tên `DbProfileItem`, mũi tên cột/ô `MongoGrid.tsx:365,487`.
- Không được làm: đổi `size` của nút; thêm DOM vào hàng danh sách; làm footer tab Data cao khác nhau giữa Tree, Grid, JSON.
- Test: "Case mới" F8.
- Hành vi cũ phải giữ: RG-F8-01, RG-F8-02, RG-F8-03.
- Tiêu chí xong: mọi nút trong bs-13 §3 có `--button-bg`/`--ai-bg` đúng màu, trừ danh sách bước 7 và `CloseButton`.

### F9: đã đo xong (R13, Q24; log 033), không giao lại
- Ngưỡng (4000px/khung, Chromium, bản production, 5 lượt sau 1 lượt khởi động bỏ đi): trung vị 0 khung > 50 ms, không lượt nào quá 2 khung, max ≤ 67 ms; cuộn 120px/khung không quá 2 khung mỗi lượt.
- Script: `frontend/e2e/.run/mgd-perf/ab.spec.ts` (không commit).
- Kết quả: `overscan: 5`, `contain` không giúp. Chỉ bỏ `ActionIcon` khỏi hàng là giảm rõ (Script 2414 → 492 ms, đạt ở đợt 1; không đo ở đợt 2).

### F10: Nút nhẹ trong hàng Tree (R13, Q24, Q25)
- Mục tiêu: hàng của Tree không mount `ActionIcon`, `Tooltip` khi cuộn; nút nhìn và chạy như cũ.
- File (sửa): `components/display/mongoView/MongoTree.tsx`, `components/display/mongoView/MongoTree.module.css`
- Bước thực hiện:
  1. `MongoTree.tsx`: component nội bộ `MongoRowButton` (không export): một `<button type="button">` không bọc thêm phần tử, nhận `color: 'red' | 'blue'`, `label`, `className` và các prop khác của button. Đặt `aria-label={label}`, `data-variant="filled"`, class `mantine-focus-auto mantine-active` + `classes.rowButton`, `style` có `--ai-bg: var(--mantine-color-<color>-filled)` và `--ai-hover: var(--mantine-color-<color>-filled-hover)` (hai object hằng ngoài component).
  2. Tooltip chỉ mount khi rê chuột: `onMouseEnter` hẹn 300 ms rồi đặt state `hinted`; `hinted` thì render cạnh nút `<Tooltip target={ref} opened label={label} withinPortal>` của Mantine. `onMouseLeave` và unmount: huỷ hẹn giờ, bỏ tooltip. Phần tử `button` không mount lại. Focus bằng phím không hiện tooltip (như cũ).
  3. `.rowButton`: hộp `round(nearest, calc(1.125rem * var(--mantine-scale)), 2px)`, `svg` `round(nearest, 0.875rem, 2px)`, `padding: 0`, `box-sizing: border-box`, viền `calc(0.0625rem * var(--mantine-scale)) solid transparent`, bo `var(--mantine-radius-default)`, `inline-flex` căn giữa, `line-height: 1`, `cursor: var(--mantine-cursor-type)`, nền `var(--ai-bg)`, hover `var(--ai-hover)`, chữ `var(--mantine-color-white)`. Không hex. Đơn vị rem nên đúng ở 3 cỡ giao diện. Không đặt `visibility`, `display` đè `.rowAction`.
  4. Thay đúng hai nút: `data-add-field` (`:260`, blue) và `data-remove-field` (`:375`, red, giữ `classes.rowAction`). Giữ mọi `data-*`, handler, icon, vị trí.
  5. Đo: build bản trước khi sửa code và bản F10, chạy script F9 trên cùng máy, xoay thứ tự hai bản, mỗi bản 1 lượt khởi động + 5 lượt, ở 4000 và 120px/khung; làm **hai đợt** vì đợt 1 của F9 không lặp lại được. Không bỏ lượt nào, không sửa cách đếm `> 50`. Ghi cả hai bảng vào log, kèm Expand All, bật/tắt node (ngưỡng F3); ghi WebView2 "chưa đo".
- Test: "Case mới" F10. Hiệu năng: PERF-F10-02 và bước 5.
- Hành vi cũ phải giữ: RG-F10-01.
- Không được làm: sửa wrapper `ActionIcon`; đổi nút ✓, X của form và nút chọn ngày (`:223`, `:226`, `:361`); dùng nút này ngoài Tree; viết lại `visibleItems`; áp `overscan: 5`, `contain`.
- Tiêu chí xong: test đạt; bản F10 đạt ngưỡng F9 ở **cả hai đợt** và ngưỡng F3. Trượt → dừng, ghi số đo vào "Báo cho planner" để hỏi người dùng; **không thử cách thứ ba**.

## Test
### Case mới

| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| F4–F6 | react-tester | test đã viết, đã xanh (log 019, 021, 023, 025), gồm PERF-F5-01 | chạy lại → đạt |
| F7 | react-tester | bước 2: wrapper | không prop → `gray-filled`; truyền `color`, `variant` → theo nơi gọi; `CloseButton` vẫn `ds-quiet`. Bước 1: VF-MGD-09 |
| F7 | react-tester | bước 3: `ConfirmModal`, ba nơi gọi | không `danger` → Huỷ đỏ, OK xanh lá; có → Huỷ xám, OK đỏ; ba nơi gọi truyền `danger: true`, `C000003` thì không |
| F7 | react-tester | bước 4, 5: từng modal, Settings | mỗi nút đúng màu trong bảng; `secondaryColor` mặc định và `green` |
| F8 | react-tester | bước 1–5 | mỗi thanh công cụ, danh sách: từng nút đúng màu; hàng đánh dấu xoá → nút Khôi phục xám |
| F8 | react-tester | bước 6, 7 | nút bật → `blue-filled`, tắt → `gray-filled`, `aria-pressed` đúng; `SegmentedControl` có `--sc-color` là `blue-filled`, nơi gọi truyền `color` thì theo nơi gọi; nút ở bước 7 vẫn `ds-quiet` hoặc `subtle` |
| F10 | react-tester | bước 1, 4: `MongoTree` | hai nút là `BUTTON`, `type="button"`, `aria-label` đúng, không có class `mantine-ActionIcon-root`; ✓, X của form vẫn có. Bước 3: VF-MGD-08; bước 5: số đo |
| F10 | react-tester | bước 2 (fake timers), cả hai nút | rê 299 ms → 0 tooltip; 300 ms → 1 tooltip đúng chữ, vẫn cùng phần tử `button`; rời trước 300 ms → không hiện; rời sau → mất; unmount khi đang hẹn → không lỗi; focus → 0 tooltip |
| F10 | react-tester | `MongoTree.virtual.test.tsx` | PERF-F10-02: 10.000 document đang mở, có `edit`, render rồi cuộn → 0 `.mantine-ActionIcon-root`, 0 tooltip trong cây; PERF-F10-01 (bỏ: không áp `overscan: 5`) |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N2-01 tới 03, RG-N3-01 tới 04, RG-N4-01 tới 03 | rust-tester | test `rg_n2_*`, `rg_n3_*`, `rg_n4_*`, `rust/tests/mongo*.rs` (đã xanh) | Docker, `S3B_REQUIRE_DB=1` | chạy lại | đạt |
| RG-F1-01 | react-tester | `TableDataView` (đã xanh) | test sẵn có | từng nút | như cũ |
| RG-F2-01 tới 03, RG-F3-01, 02 | react-tester | `DataGrid`, `mongoView`, `SqlResultPanel` (đã xanh) | test sẵn có | chạy lại | như cũ |
| RG-F4-01 | react-tester | hai thẻ profile | đã nối, chưa nối, đang chọn | click, double click, menu | như cũ |
| RG-F4-02 | react-tester | hai workspace | render | đếm separator | đúng 1, `aria-orientation` như cũ, không thumb |
| RG-F5-01 | react-tester | `SqlEditor` | cỡ 14 | Ctrl+=, Ctrl+-, Ctrl+0, Ctrl+lăn | 15, 13, 0 (mặc định), ±1; 1 IPC sau 300 ms |
| RG-F6-01 | react-tester | `DbTreeRow` | hàng đang chọn | render | class của hàng chọn như cũ (CSS ép `currentcolor`) |
| RG-F7-01 | react-tester | mọi modal ở F7 | test sẵn có | bấm Huỷ, xác nhận, Escape | handler, khoá, loading như cũ |
| RG-F7-02 | react-tester | `ConfirmModal` | mã `C000001`, `C000012` | OK, Huỷ | trả `true`, `false` |
| RG-F8-01 | react-tester | thanh công cụ S3, SQL, ERD, tab Data | test sẵn có | bấm từng nút | điều kiện khoá, tooltip, số lần gọi như cũ |
| RG-F8-02 | react-tester | `BucketListView`, `ObjectListView` | 10.000 mục | render | số hàng DOM như cũ |
| RG-F8-03 | react-tester | `SegmentedControl` ở `MainLayout`, `MongoDocumentView` | test sẵn có | đổi mục | `onChange` 1 lần, `aria-label`, class căn chữ như cũ |
| RG-F10-01 | react-tester | `MongoTree` | `MongoTree.test.tsx`, `MongoTree.virtual.test.tsx`, `MongoDocumentView.expansion.test.tsx` | cuộn, phím mũi tên, ô đang sửa ra khỏi khung; bấm, double click nút xoá, thêm | như cũ; không chọn hàng, không mở ô sửa; màu theo `fillOf` như cũ |

- Test cũ phải pass nguyên trạng: `rust/tests/mongo*.rs`, `useGridEdit`, `SqlResultPanel.test.tsx`, `settingStoreFontSize*.test.ts`, `SqlEditor.fontSize.test.tsx`, `DeleteBucketModal.test.tsx:114`.
- Test cũ được phép sửa theo plan:
  - N1–F3: đã sửa xong, không sửa thêm.
  - F4: `SqlWorkspace.test.tsx:50-54`, `S3Workspace.test.tsx:24-28` (hairline → `ds-split`, UI-5).
  - F5: `SqlTabDetail.toolbar.test.tsx:48-49,85-124` (hai nút → ô cỡ chữ, UI-2).
  - F6: `DbTreeRow.test.tsx:168,177,186` (UI-4).
  - F7: `UpdateSection.test.tsx:60-81`, `UploadPickerModal.test.tsx:630-636`, `UploadFileList.test.tsx:145-150` (UI-6). Chỉ thêm prop mới vào kỳ vọng, giữ so khớp nguyên object: `danger: true` ở `ConnectionProfiles.test.tsx:589`, `DbProfiles.test.tsx:544`; `secondaryColor: 'green'` ở `sqlTabStore.file.test.ts:553-557,572-576`.
  - F8: `ErdToolbar.test.tsx:167-173`, `TransferPanel.test.tsx:75-76`, `TransferRow.test.tsx:47-52`, `TableDataView.test.tsx:964,972` (tên test và màu Restore row: red → gray) (UI-6).
  - F10: không file nào; chỉ thêm case mới. `MongoTree.test.tsx:734-777` (màu, `aria-label`) phải đạt nguyên trạng.

## Checklist verifier
- [ ] `cargo test --workspace` và `rust/tests/mongo*.rs` với Docker; `cargo build --release` không có feature đo.
- [ ] coverage include: file FE ở F1–F8, F10.
- [ ] Log có số đo P1 và UI-3 trước/sau, bảng F9, hai bảng F10, tương phản VF-MGD-09. Verifier tự đo lại VF-MGD-07 theo ngưỡng F9 (Chromium); ghi WebView2 "chưa kiểm".

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-MGD-01 | R8 | Thanh công cụ toàn icon, có tooltip; SQLite chỉ đọc → Commit khoá, tooltip "read-only" | auto-ui | `db` |
| VF-MGD-02 | R8 | Tree: click hai lần → bỏ chọn, Delete row khoá; double click giá trị → vào ô sửa, vẫn chọn | auto-ui | `db` |
| VF-MGD-03 | R8 | Lưới SQL và Mongo Grid: như trên | auto-ui | `db` |
| VF-MGD-04 | R13 | Tree: Expand All, đóng một node, tải thêm → document mới mở, node kia vẫn đóng; Grid: mở mọi cột; JSON: không có nút | auto-ui | `db` |
| VF-MGD-05 | R4 | Chạy `db.runCommand({})` ở dòng 2 → lỗi ghi dòng 2; `insertMany` 100.000 số → chạy xong, đếm đủ | auto-ui | `db` |
| VF-MGD-06 | R13 | Bảng SQL → không có hai nút Expand/Collapse | auto-ui | `db` |
| VF-MGD-07 | R13 (P1) | Collection mới 10.000 document × 20 trường, tải hết → Expand All, bật/tắt node, đạt ngưỡng F3; cuộn 120 và 4000px/khung đạt ngưỡng F9 (1 lượt khởi động + 5 lượt); ghi số đo | auto-ui | `db` |
| VF-MGD-08 | R8, R13 (C1) | 3 cỡ giao diện, vùng tab rộng 600px → thanh công cụ tab Data một hàng, không tràn; footer cao bằng nhau ở Tree, Grid, JSON; Tree (F10): nút xoá, thêm field cùng cỡ hộp và icon với nút ✓ của form, rê chuột hiện chữ gợi ý, Tab tới nút thêm có viền focus | auto-ui | `db` |
| VF-MGD-09 | UI-6, 7, 8 | 2 theme: thanh công cụ S3, SQL, ERD, tab Data, một modal, Settings → nút đúng màu theo `plan.md` §4, chữ/icon trên nền ≥ 4,5:1; X đóng tab, modal, drawer không nền; S3/SQL, Lưới/Cây/JSON, Objects của ERD: đang bật xanh dương, bấm tắt/đổi → màu đổi theo | auto-ui | `s3`, `db` |
| VF-MGD-10 | UI-2 | Chọn 20 → chữ editor 20px; gõ 13 Enter → 13px; gõ `abc` → về 13; 99 → 32; Ctrl+- → ô hiện 31; tải lại trang → còn 31 | auto-ui | `db` |
| VF-MGD-11 | UI-4, 8 | Cây PostgreSQL, MySQL, MongoDB, Redis; bucket, thư mục S3 → icon khác màu theo loại, chữ màu thường; hàng chọn icon theo màu chữ | auto-ui | `s3`, `db` |
| VF-MGD-12 | UI-1, 3, 5 | Thẻ profile có màu, S3 và SQL → vạch và ô trạng thái không có khe; chữ S3/SQL lệch tâm ≤ 0,5px ở 3 cỡ; dải sidebar trong suốt, rê chuột → xanh, kéo 100px → rộng thêm | auto-ui | `s3`, `db` |
| VF-MGD-13 | Q20 | Xoá profile → Huỷ xám, OK đỏ; đóng tab SQL chưa lưu và hộp ngắt kết nối → Huỷ đỏ | auto-ui | `db` |

Spec cũ phải sửa (e2e-writer): `openDb` (`:158-160`) chờ màu cũ → `--ds-kind-database`; `:486` `insertText` mất dòng trống → gõ Enter; VF-MGD-05 (`:464-467`) đếm combobox 2 → 3 (thêm ô cỡ chữ).

## Checklist review
- [ ] Vòng 2 chỉ xem F4–F8, F10 (N1–F3 đã review, log 017); diff không còn thay đổi tạm của F9.
- [ ] Nút đúng màu theo `plan.md` §4; không hex ngoài `design.css`; không `ds-quiet` đi cùng `color`; `danger` chỉ ở ba nơi gọi; `<button>` thuần chỉ ở hai nút trên hàng Tree (Q25).
- [ ] không được đổi: `to_raw`, `parse_json`, `ejson.rs`, luồng Commit (trừ N4), JSON mode, Go.

## Tiêu chí xong của branch
- [ ] Đỉnh RAM của `insertMany` 4,4 MB ≤ 200 MB; lưu document có `{a, $code}` không mất khoá.
- [ ] VF-MGD-01 tới 13 đạt.
