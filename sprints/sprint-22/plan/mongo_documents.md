# Plan SP-22/mongo_documents (R4, R13, R8: thanh công cụ tab Data và bỏ chọn; UI-1 tới UI-16; TAB-1, TAB-2; nâng dependency)

- Trả lời: Q3=A, Q6=A, Q13=A, Q19–Q23=A, Q24=B, Q25=A, Q35–Q44=A
- Đọc thêm: `plan.md` mục 4 (màu nút)

## Thứ tự chạy
- N1–N4, B1, F1–F15, UI-13: đã xong (log 007–096), không giao lại.
- Bước 1: react-tester viết test F16 (đỏ).
- Bước 2: react-frontend làm F16 (xanh).
- Bước 3: e2e-writer viết VF-MGD-18. Lỗi spec E1, E2 của VF-MGD-16, 09 đã sửa ở log 102, chưa chạy lại.
- Bước 4: verifier chạy VF-MGD-01 tới 18, gồm VF-MGD-16 đủ S3, SQL, ERD → review phần đổi sau log 096.
- Bước 5: người dùng kiểm tay trên app desktop (mục "Người dùng kiểm tay").

## Hiện trạng và bảng tác động
Căn cứ: `investigation/bs-13.md` (mọi nút), `bs-14.md` (thẻ, cỡ chữ, icon, splitter), `bs-15.md` (test, spec bị hỏng). Cuộn Tree: `bs-16.md`. Bo góc: `bs-17.md`, `bs-18.md`. Gốc đường dẫn UI: `frontend/src/`.
- Bo của tab: `--mantine-radius-md` = 0.6875rem (9,625/11/12,375px ở Nhỏ/Vừa/Lớn). Bo mặc định hiện nay: `--ds-radius-sm` = 0.5rem (7/8/9px).
- `components/buttons/CloseButton.tsx` (X của modal, panel) là `ActionIcon` cỡ `md`; class `mantine-CloseButton-root` chỉ có ở nút X của Mantine (đóng tab, xoá ô chọn).

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| Symbol của F4–F15 | bs-13, bs-14, bs-16 | đã xong | — | RG-F4-01 tới RG-F15-01 | `plan/history.md` §Nội dung đã xong |
| Token bo góc | `common/theme/design.css:19-22,131-136,289-297,360-363` | đổi bo mặc định 0.5 → 0.6875rem, thêm ngoại lệ ô nhỏ | high (mọi màn hình) | RG-F16-01 | `bs-17.md`, `bs-18.md` Đ7–Đ9 |
| Nơi tự đặt bo | các file ở F16 bước 3–5 | đổi token | low | RG-F16-01 | `bs-17.md` |
| `FilePathField`, `AuthOidcFields`, `UploadPickerModal` | dòng ghi ở F16 bước 6 | thêm `className="ds-pill"` cho 4 nút | low | RG-F16-01 | test cùng tên |

## Quyết định kỹ thuật
- P1: feature `bench-alloc` mặc định tắt.
- Màu nút đặt bằng prop `color` ở nơi gọi, không thêm component mới. Xanh lá, xám chỉnh trong `design.css` chỉ cho nút (tương phản, bs-13 §1.2).
- Hộp xác nhận chỉ theo Q20 khi là xoá: `C000002`, `C000006`. Bỏ thay đổi (`C000012`–`C000016`) và Commit có xoá hàng (`C000018`) không phải hộp xoá: Huỷ đỏ, OK xanh lá.
- Khung tab dùng một DOM duy nhất, là DOM của S3/SQL (`role="tablist"` ở dải, chứa cả nút +); ERD chuyển theo.
- Bo góc (Q41–Q44): đổi giá trị token mặc định, không sửa từng nơi gọi. Hai token: `--ds-radius-md` (mọi hộp), `--ds-radius-sm` (chỉ ô nhỏ, cao ≤ 22px ở cỡ Vừa). `--mantine-radius-sm` giữ 0.5rem vì nhãn Slider dùng nó.
- Chấp nhận khi bo lớn hơn: vạch màu thẻ profile bị xén thêm chút ở góc; hộp lồng nhau cùng độ bo; thanh Progress 5px vẫn trông như viên thuốc.
- Ngoại lệ với `frontend.md:21` (dùng nút chung): chỉ nút xoá, thêm field trên hàng của Tree là `<button>` thuần (Q25).

## Hợp đồng giữa các lớp
### Rust ↔ Go
Không đổi method, JSON, mã lỗi. Câu lỗi: `invalid command: <lý do> at line L column C (<gợi ý>)`. F4–F8 không đổi Go; `SetSqlEditorFontSize(size)` đã nhận 8..32.

### Key i18n mới
F14, F15, F16 không có key mới. `sqlTab` `tooltip.fontSize` đã thêm ở F5.

## Task native (rust-native)
### N1–N4: đã xong (R4, log 007–012)
- N3: `$scope` không phải object → `$scope must be an object`. Khoá `aggregate`/`pipeline`/`create` lặp trong tuỳ chọn → `unsupported option <khoá>; it is already set by the call`.
- N4 (`commit.rs`): object là giá trị Extended JSON chỉ khi **khoá đầu** là khoá thẻ; ngược lại là `Document` đủ khoá, đúng thứ tự. Khoá thẻ đứng đầu mà còn khoá khác → `invalid JSON: …`.

## Task backend (go-backend)
### B1: đã xong (giữ bản dependency đã nâng, người dùng chốt 2026-12-24; log 068, 070)
- Phạm vi: commit `39bab9dc` và thay đổi chưa commit ở `go.mod`, `go.sum`, `frontend/package.json` (Wails 3.1.0 → 3.2.0, `@wailsio/runtime` ^3.2.0). Đối chiếu bindings và release notes v3.2.0: log 068.
- Không được làm: hạ hoặc nâng thêm bản nào; sửa tay `go.sum`, `frontend/bindings/**`.
- Hành vi cũ phải giữ: RG-B1-01.

## Task frontend (react-frontend)
### F1–F3: đã xong (R8, R13, R4 Q10, Q11; log 013)
- F1: sáu `ActionIcon`; Commit khi chỉ đọc có tooltip `edit.commitReadOnly`, `aria-label` luôn là `edit.commit`.
- F2: click lại hàng đang chọn duy nhất → bỏ chọn (Tree chờ 250 ms).
- F3: `mongoView/expansion.ts`; hai nút ở footer, bên trái `[data-mongo-switch]`, không có ở JSON. Ngưỡng với 10.000 document × 20 trường: Expand All ≤ 500 ms, bật/tắt một node ≤ 50 ms; cuộn: ngưỡng F9.

### F4: đã xong (UI-1, UI-3, UI-5; log 019, 020)
- Hai thẻ: vạch màu là `.card::before`. Chữ S3/SQL lệch ≤ 0,5px, chiều cao control như cũ.
- Hai workspace: separator class `ds-split` (trong suốt; `--ds-accent` khi hover, kéo, focus). Splitter của ERD và dải editor/kết quả không đổi.
- Hành vi cũ phải giữ: RG-F4-01, RG-F4-02. Tiêu chí xong: VF-MGD-12.

### F5: đã xong (UI-2; log 021, 022; hành vi: `plan/history.md` §Nội dung đã xong)
- Hành vi cũ phải giữ: RG-F5-01. Tiêu chí xong: VF-MGD-10.

### F6: đã xong (màu icon theo loại; UI-4, UI-8; log 023–025; hành vi: `plan/history.md` §Nội dung đã xong)
- Hành vi cũ phải giữ: RG-F6-01. Tiêu chí xong: VF-MGD-11.

### F7: đã xong (nền nút chung, modal, Settings; UI-6, UI-8, Q19, Q20)
- Hành vi đã chốt: màu theo `plan.md` §4.
  1. Hai wrapper mặc định `variant="filled"`, `color="gray"`; `CloseButton` không nền (Q22). Xanh lá, xám của nút đặt ở `design.css`.
  2. `ConfirmModal` có prop `danger?: boolean`: không có → Huỷ `red`, OK `green`; có → Huỷ `gray`, OK `red`. Chỉ ba nơi gọi truyền: `ConnectionProfiles`, `DbProfiles` (`C000002`), `ObjectListView` (`C000006`).
  3. `SqlFileChoiceModal`: prop `secondaryColor?: 'gray' | 'green'` (mặc định `gray`); saveAs truyền `green`.
- Hành vi cũ phải giữ: RG-F7-01, RG-F7-02. Tiêu chí xong: VF-MGD-09, VF-MGD-13.

### F8: đã xong (nút thanh công cụ, danh sách, ERD, tab Data; UI-6, UI-7, UI-8)
- Hành vi đã chốt: màu theo `plan.md` §4. Khôi phục hàng `gray`; upload, download, import, export, loadMore `blue` (Q21); chế độ đang bật `blue`, tắt `gray`, giữ `aria-pressed` (Q23); wrapper `SegmentedControl` mặc định `color="blue"`, chữ mục đang chọn trắng.
- Không nền (Q19): đóng tab, `ComboboxClearButton`, X của `SearchInput`, `FilePathField`, `ErdObjectList`, `WindowControls`, mũi tên `DbProfileItem`, mũi tên cột/ô của `MongoGrid`.
- Hành vi cũ phải giữ: RG-F8-01, RG-F8-02, RG-F8-03. Tiêu chí xong: VF-MGD-09.

### F9: đã đo xong (R13, Q24; log 033), không giao lại
- Ngưỡng (4000px/khung, Chromium, bản production, 5 lượt sau 1 lượt khởi động bỏ đi): trung vị 0 khung > 50 ms, không lượt nào quá 2 khung, max ≤ 67 ms; cuộn 120px/khung không quá 2 khung mỗi lượt.

### F10: đã xong (R13, Q24, Q25; log 034, 035, đo lại ở log 037), không giao lại
- `MongoTree.tsx`: `MongoRowButton` nội bộ là một `<button type="button">` thuần cho đúng hai nút `data-add-field` (blue), `data-remove-field` (red); tooltip chỉ mount sau khi rê chuột 300 ms, focus không hiện. Kiểu ở `.rowButton`: đơn vị rem, không hex.
- Hành vi cũ phải giữ: RG-F10-01. Tiêu chí xong: đạt ngưỡng F9 và F3.

### F11: đã xong (UI-12; log 069, 070), không giao lại
- Hành vi đã chốt: tab chọn của ERD cùng màu với S3/SQL, thanh công cụ ERD nền body (`.toolbar.toolbar` ở `ErdApp.module.css`); đang kéo tab có lớp chắn `[data-tab-drag-shield]` nên không tooltip; nhãn tab ERD giữ `request` cuối nên không trống khi đổi schema; tab đầu không có chân cong trái.
- Hành vi cũ phải giữ: RG-F11-01. Tiêu chí xong: VF-MGD-14.

### F12, F13, UI-13: đã xong (TAB-1, TAB-2; log 072–083), không giao lại
- F12: khung thanh tab của S3, SQL, ERD chỉ ở `components/tabs/TabFrame.tsx`; `SortableTabRow`, `chrome.strip`, `chrome.root` chỉ được dùng ở đó (`STRIP_STYLE`: thêm `TabDragPreview.tsx`, F14).
- F13: tab đầu thẳng trái, tab cuối thẳng phải (biến `--chrome-cut-left`, `--chrome-cut-right`), tab giữa đủ hai chân.
- Hành vi cũ phải giữ: RG-F12-01, RG-F13-01. Tiêu chí xong: VF-MGD-15.

### F14, F15: đã xong (UI-14, UI-15; log 087–092, 096; chi tiết: `plan/history.md` §Nội dung đã xong), không giao lại
- Hành vi đã chốt: kéo tab chưa chọn thì chọn luôn; ảnh kéo trông như tab đang chọn, dừng ở mép dải; tab bên nhường khi bị phủ một nửa, trả chỗ khi kéo ngược thêm khoảng 20px; thả thì trượt vào chỗ 150 ms, giảm chuyển động thì vào ngay.
- Hành vi cũ phải giữ: RG-F14-01, RG-F15-01. Tiêu chí xong: VF-MGD-16, VF-MGD-17.

### F16: Mọi góc bo theo góc của tab (UI-16; Q41–Q44)
- Mục tiêu: mọi hộp chữ nhật trong app bo đúng bằng tab (0.6875rem) ở cả 3 cỡ; viên thuốc, hình tròn và ô nhỏ giữ như cũ; 4 nút trong modal thành viên thuốc.
- File (sửa):
  - `common/theme/design.css`, `style.css`
  - `components/display/mongoView/MongoTree.module.css`
  - `pages/erd/components/ErdCanvas.module.css`, `pages/erd/modals/CreateForeignKeyModal.tsx`
  - `pages/sql/components/sqlEditor/sqlEditorTheme.ts`, `pages/sql/components/FindReplacePanel.tsx`
  - `pages/s3/modals/connect/fields/FilePathField.tsx`, `pages/s3/modals/connect/fields/AuthOidcFields.tsx`, `pages/s3/modals/upload/UploadPickerModal.tsx`
  - `docs/conventions/frontend-ui.md` (chỉ dòng 21; người dùng đã đồng ý)
- Bước thực hiện:
  1. `design.css`, token: thêm `--ds-radius-md: 0.6875rem;` sau `--ds-radius-sm`; xoá `--ds-radius-lg`; giữ `--ds-radius-sm: 0.5rem`. Đặt `--mantine-radius-md`, `--mantine-radius-lg`, `--mantine-radius-default` cùng bằng `var(--ds-radius-md)`; `xs`, `sm`, `xl` giữ nguyên. Comment dòng 19 thành `/* md: góc của tab, mọi hộp chữ nhật; sm: chỉ ô cao tới 22px ở cỡ Vừa; pill: nút trong hộp thoại, ô tìm. */`. `.ds-row` dùng `var(--ds-radius-md)`.
  2. Ô nhỏ giữ 0.5rem: trong khối class tĩnh của Mantine ở `design.css` (dòng 289–297) thêm luật có bốn selector viết tách bằng dấu phẩy, không dùng `:is()`: `.mantine-Checkbox-input`, `.mantine-CloseButton-root`, `.mantine-ActionIcon-root[data-size="xs"]`, `.mantine-ActionIcon-root[data-size="sm"]`, nội dung `--mantine-radius-default: var(--ds-radius-sm);`. `MongoTree.module.css` `.rowButton` (dòng 105): `border-radius: var(--ds-radius-sm)`.
  3. Khối code: cùng khối đó thêm `.mantine-Code-root.mantine-Code-root { border-radius: var(--ds-radius-md); }` (lặp class để thắng luật của Mantine).
  4. Nơi tự đặt bo, đổi thành `var(--ds-radius-md)`: `ErdCanvas.module.css` dòng 31 (bản đồ nhỏ), 48 (`.node`); `MongoTree.module.css` `.addName, .addValue` (dòng 143); `sqlEditorTheme.ts:52` (`.cm-tooltip`); `FindReplacePanel.tsx:178` (`borderRadius`). `CreateForeignKeyModal.tsx:152`: xoá prop `radius="lg"`.
  5. `style.css:260-265`, luật nút trong toast (`[data-button]`): thêm `border-radius: var(--ds-radius-md);`.
  6. Thêm `className="ds-pill"`, giữ nguyên mọi prop khác, cho 4 nút: `FilePathField.tsx:75`, `AuthOidcFields.tsx:196` (`key="oidc-login"`), `UploadPickerModal.tsx:269` và `:278`.
  7. `frontend-ui.md:21`, thay cả dòng bằng: "- Góc bo chuẩn là góc của tab trên thanh tab S3/SQL/ERD: token `--ds-radius-md` (0.6875rem = 9.625/11/12.375px ở Nhỏ/Vừa/Lớn), cũng là `--mantine-radius-md` và bo mặc định của Mantine nên không đặt `radius` ở nơi gọi. Mọi hộp chữ nhật (nút, ô nhập, khung, bảng, modal, menu, tooltip, thông báo và nút trong thông báo) dùng đúng độ bo đó. Ngoại lệ: hình tròn; hình viên thuốc, gồm mọi nút trong hộp thoại và Settings (`ds-pill`), ô tìm kiếm (`SearchInput`, `radius="xl"`); ô nhỏ cao tới 22px xét ở cỡ Vừa (checkbox, `ActionIcon` cỡ `xs`/`sm`, nút đóng tab, nút xoá ô chọn, nút trong hàng của Tree) dùng `--ds-radius-sm` (0.5rem)."
- Ba cỡ giao diện: mọi giá trị là rem nên tự theo cỡ; ngưỡng ô nhỏ chỉ xét ở cỡ Vừa, một ô không đổi nhóm khi đổi cỡ (Q43).
- Test: "Case mới" F16. Hành vi cũ phải giữ: RG-F16-01.
- Hiệu năng: chỉ đổi giá trị CSS, không thêm phần tử hay JS; không cần đo.
- Không được làm: sửa file ở `components/tabs/`, `AppToaster.tsx`, `appTheme.ts`; thêm `radius` ở nơi gọi; đổi `.ds-float`, `SearchInput`, ô tìm và nút zoom của ERD, `PolicyBadge`, chấm trạng thái, Badge; bo góc cho các chỗ ở `bs-17.md` mục "Cố ý vuông"; đổi màu, cỡ, chữ của nút.
- Phụ thuộc: F15.
- Tiêu chí xong: test F16, RG-F16-01 đạt; VF-MGD-18 đạt.

## Test
### Case mới

| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| F4–F8, F10–F15, UI-12, UI-13 | react-tester | test đã viết, đã xanh (log 019–096), gồm PERF-F5-01, PERF-F10-02, PERF-F15-01; PERF-F10-01 (bỏ: không áp `overscan: 5`) | chạy lại → đạt |
| F16 | react-tester | bước 1: file mới `test/common/theme/radiusTokens.test.ts`, tự `import '@/common/theme/design.css'`, `'@/style.css'`, đọc luật qua `_helpers/styleRules.ts` | `--ds-radius-md` = `0.6875rem`, `--ds-radius-sm` = `0.5rem`; `--mantine-radius-md`, `-lg`, `-default` = `var(--ds-radius-md)`; `-sm` = `var(--ds-radius-sm)`; `-xl` = `var(--ds-radius-pill)`; không luật nào khai báo `--ds-radius-lg`; `.ds-row` có `border-radius: var(--ds-radius-md)` |
| F16 | react-tester | bước 2: cùng file, theo mẫu `tokenOf` của `buttonTokens.test.ts` | phần tử class `mantine-Checkbox-input`, `mantine-CloseButton-root`, `mantine-ActionIcon-root` với `data-size` `xs`, `sm` → `--mantine-radius-default` = `var(--ds-radius-sm)`; `ActionIcon` `data-size="md"`, `"lg"` và `mantine-Button-root` → rỗng (theo mặc định). Import `MongoTree.module.css`: `.rowButton` → `var(--ds-radius-sm)` |
| F16 | react-tester | bước 3, 5: cùng file | `.mantine-Code-root` → `var(--ds-radius-md)`; luật `[data-button]` của toast → `var(--ds-radius-md)`, `height` vẫn `1.5rem` |
| F16 | react-tester | bước 4: cùng file (CSS module), `sqlEditorTheme.test.ts`, `FindReplacePanel.test.tsx`, `CreateForeignKeyModal.test.tsx` | `.node`, luật bản đồ nhỏ của `ErdCanvas.module.css`, `.addName`, `.addValue` → `var(--ds-radius-md)`; luật `.cm-tooltip` của theme → cùng giá trị; panel tìm có inline `border-radius: var(--ds-radius-md)`; khung modal khoá ngoại không có `--paper-radius` inline |
| F16 | react-tester | bước 6: `FilePathField.test.tsx`, `AuthOidcFields.test.tsx`, `UploadPickerModal.test.tsx` | 4 nút có class `ds-pill`; click từng nút gọi đúng handler như trước |
| F16 | — | bước 7 | không test được: tài liệu; reviewer đối chiếu từng chữ |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N2-01 tới 03, RG-N3-01 tới 04, RG-N4-01 tới 03 | rust-tester | test `rg_n2_*`, `rg_n3_*`, `rg_n4_*`, `rust/tests/mongo*.rs` (đã xanh) | Docker, `S3B_REQUIRE_DB=1` | chạy lại | đạt |
| RG-F1-01, RG-F2-01 tới 03, RG-F3-01, 02, RG-F4-01, 02, RG-F5-01, RG-F6-01, RG-F7-01, 02, RG-F8-01 tới 03, RG-F10-01 | react-tester | test đã viết, đã xanh (chi tiết: `plan/history.md` §Nội dung đã xong) | test sẵn có | chạy lại toàn bộ test FE | đạt nguyên trạng |
| RG-F11-01, RG-F12-01, RG-F13-01, RG-F14-01, RG-F15-01 | react-tester | thanh tab S3, SQL, ERD (đã xanh) | mọi test ở `src/test/components/tabs/`, `S3TabPage*`, `SqlTabPage*`, `ErdApp*`, `ErdTabs.test.tsx` | chạy lại: thêm, chọn, đóng, kéo, Esc, Ctrl+Shift+mũi tên, cuộn khi tràn, rê chuột | đạt nguyên trạng |
| RG-F16-01 | react-tester | tab, khung toast, viên thuốc, ô tìm; 4 nút của F16 bước 6 | test đang khoá bo góc (`bs-18.md` Đ9): `App.test.tsx:79`, `AppToaster.test.tsx:34`, `TabDragPreview.test.tsx:53,71`, `SortableTab.test.tsx:373-376`, `TabStrip.test.tsx:191`, `ErdApp.test.tsx:220`, `UpdateSection.test.tsx:71,81`, `DbTreeRow.test.tsx:341`, `buttonTokens.test.ts`; test sẵn có của `FilePathField`, `AuthOidcFields`, `UploadPickerModal` | chạy lại; bấm 4 nút khi bật, khi khoá, khi đang tải | đạt nguyên trạng; 4 nút giữ màu, nhãn, handler, `disabled`, `loading` |
| RG-B1-01 | go-backend chạy, verifier kiểm | mọi test Go, Rust, FE sẵn có | bản dependency mới | chạy lại | đạt nguyên trạng |

- Test cũ phải pass nguyên trạng: `rust/tests/mongo*.rs`, `useGridEdit`, `SqlResultPanel.test.tsx`, `settingStoreFontSize*.test.ts`, `SqlEditor.fontSize.test.tsx`, `DeleteBucketModal.test.tsx:114`.
- Test cũ được phép sửa theo plan:
  - N1–F15, UI-10, UI-13: đã sửa xong, không sửa thêm (danh sách: `plan/history.md` §Test cũ đã sửa của mongo_documents).
  - F16: không dòng nào (không test nào khoá giá trị bo cũ, `bs-18.md` Đ9); chỉ thêm case mới vào file sẵn có.
  - Test cũ đỏ → dừng, "Báo cho planner".

## Checklist verifier
- [ ] Verify đủ 3 lớp vì B1 (Go, Rust, frontend), kể cả lớp không có code đổi.
- [ ] `cargo test --workspace` và `rust/tests/mongo*.rs` với Docker; `cargo build --release` không có feature đo.
- [ ] B1: test Go toàn bộ; bản desktop build được, mở được cửa sổ chính và ERD, kéo, phóng to; đóng app khi có tab SQL chưa lưu, hai lần liên tiếp → không treo, không mất hộp hỏi (app có hỏi hay không: chưa xác minh). Không chạy được desktop → ghi "chưa kiểm" và đưa vào danh sách test tay.
- [ ] coverage include: mọi file FE đã đổi của branch, gồm bốn file của F14, F15 và năm file `.tsx`, một file `.ts` của F16.
- [ ] Log có số đo P1 và UI-3 trước/sau, bảng F9, hai bảng F10, tương phản VF-MGD-09. Verifier tự đo lại VF-MGD-07 theo ngưỡng F9 (Chromium); ghi WebView2 "chưa kiểm".

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-MGD-01 tới 13 | R4, R8, R13, UI-1 tới UI-8, Q20 | spec có sẵn, đã đạt (log 080) → chạy lại, đạt nguyên trạng | auto-ui | `s3`, `db` |
| VF-MGD-14, 15 | UI-12, TAB-1, TAB-2 | spec có sẵn (màu tab ERD, không tooltip khi kéo; cạnh thẳng tab đầu, cuối) → chạy lại, đạt | auto-ui | `s3`, `db` |
| VF-MGD-16 | UI-14 | S3, SQL, ERD, mỗi nơi ba tab, 2 theme, 3 cỡ. Kéo tab giữa chưa chọn → được chọn ngay, nội dung đổi theo; ảnh cùng màu tab chọn, liền nội dung, đủ hai chân. Kéo quá đầu, quá cuối dải → dừng đúng chỗ tab đầu, tab cuối (≤ 1px), cạnh ngoài thẳng, không đè viền trái và nút +. Nhiều tab tới tràn → dừng ở mép khung cuộn. Kéo thật nhanh quá cuối rồi thả → vào vị trí cuối | auto-ui | `s3`, `db` |
| VF-MGD-17 | UI-15 | SQL ba tab: phủ 45% tab bên → chưa nhường, 55% → nhường; rung ±3px quanh ngưỡng 30 lần → không đổi thêm lần nào; kéo ngược 10px → chưa trả chỗ, 30px → trả. Thả lệch chỗ → tab trượt vào, xong trong 300 ms, lệch ≤ 1px, không thấy hai bản; giảm chuyển động (`reducedMotion`) → vào ngay. Esc → về chỗ cũ, vẫn được chọn. S3, ERD: một lượt kéo đổi chỗ và thả | auto-ui | `s3`, `db` |
| VF-MGD-18 | UI-16 | 3 cỡ; ảnh chụp ở 2 theme. Đo bo góc trên của tab đang chọn, rồi so (chênh ≤ 0,1px) với: nút thanh công cụ, ô nhập, thẻ profile, khung nội dung, hàng cây, menu, tooltip, modal, toast và nút trong toast, node ERD, panel tìm và popup gợi ý của editor → bằng tab. Checkbox, nút đóng tab, `ActionIcon` cỡ `sm`, nút trong hàng Tree → 0.5rem. Ô tìm, nút trong modal và Settings, gồm nút "Chọn file" (kết nối), "Đăng nhập OIDC", "Chọn file" và "Bỏ mục đã chọn" (upload) → bo ≥ nửa chiều cao. Chữ và icon không bị góc cắt | auto-ui | `s3`, `db` |

- VF-MGD-01 tới 17: bước nào so giá trị bo cũ (0.5rem) thì e2e-writer sửa theo F16.
- Trang sập ở lượt kéo dài thứ 13 trên Edge ẩn (log 084): mỗi case kéo ≤ 8 lượt một trang, xong thì mở trang mới. Sập ở lượt ≤ 8 → ghi "Lỗi", không chạy lại cho qua.

### Người dùng kiểm tay (app desktop)
UI-16: ở cỡ Nhỏ, Vừa, Lớn, xem cửa sổ chính (S3, SQL), cửa sổ ERD, Settings, hộp thoại kết nối và upload. Mong đợi: các hộp bo giống tab; nút trong hộp thoại là viên thuốc; góc cửa sổ và nút đóng cửa sổ không bị cắt lạ.

UI-14, UI-15 (Q40): lưu câu SQL trước. Ở S3, SQL rồi ERD: kéo một tab qua lại hết dải 20 lượt liền, mỗi lượt thả một lần. Mong đợi: ảnh theo sát con trỏ, không giật, cửa sổ không sập. Còn giật hoặc sập → báo lại màn hình nào, lượt thứ mấy; orchestrator gọi investigator đo trên WebView2.

## Checklist review
- [ ] Vòng này chỉ xem phần đổi sau log 096: F16.
- [ ] F16: không còn `--ds-radius-lg`; `--ds-radius-sm` chỉ dùng cho ô nhỏ và `--mantine-radius-sm`; không thêm `radius` ở nơi gọi; 4 nút chỉ thêm `className`; `frontend-ui.md:21` đúng câu ở bước 7, dòng khác không đổi.
- [ ] không được đổi: Go, Rust, dependency, màu nút, mọi file ngoài danh sách File của F16, trừ test ở "Case mới" F16.

## Tiêu chí xong của branch
- [ ] Đỉnh RAM của `insertMany` 4,4 MB ≤ 200 MB; lưu document có `{a, $code}` không mất khoá.
- [ ] VF-MGD-01 tới 18 đạt; 3 lớp đạt với bản dependency mới.
- [ ] Người dùng kiểm tay UI-14, UI-15, UI-16 trên desktop xong.
