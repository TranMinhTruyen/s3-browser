# Điều tra bổ sung #3 — R1 viết lại component dùng chung bằng GPUI (kiểm kê, phụ thuộc, ERD) — 2026-12-29

Gốc đường dẫn khi không ghi rõ: `frontend/src/components/`. Đặc tả hình/hành vi, thư viện nặng, đối chiếu gpui: `bs-4.md`. Hai file cộng lại vượt 8 KB vì yêu cầu là kiểm kê toàn bộ.
Commit b45de56d (SP-23/erd_gpui_trial chưa kiểm; đọc trên SP-23/db_objects). `graphify update .` thành công.

## Câu 1. Danh sách component dùng chung
Cột "Dùng" = số nơi import, không tính test (xấp xỉ với file dùng nhiều).

| Component (dòng) | Props chính / vai trò | Dùng | CSS module | Bọc |
|---|---|---|---|---|
| `buttons/ActionIcon` (70) | tooltip (bắt buộc, làm aria-label), size=lg, loading, disabled, onClick, variant, color; Group, GroupSection | ~33 | ActionIcon.module.css | Mantine ActionIcon, Tooltip |
| `buttons/Button` (53) | size=sm, filled, gray, loading tự động; Group, GroupSection | 29 | button.module.css | Mantine Button, Tooltip |
| `buttons/CloseButton` (15) | size=md, class `ds-quiet` | 6 | — | ActionIcon, lucide X |
| `display/EmptyState` (24) | text, kind empty/error | 5 | — | Mantine Stack, Text; lucide |
| `display/StatusDot` (19) | connected | 2 | — | chấm màu |
| `display/TruncatedText` (31) | children, label, alwaysTip | ~31 | — | Mantine Text/Tooltip |
| `display/UpdateProgress` (29) | written, total | 2 | — | Mantine Progress |
| `display/WarningIcon` (20) | label, size=16 | 2 | — | lucide, Tooltip |
| `display/badge.module.css` (25) | style Badge, gắn qua `common/theme/appTheme.ts:14-19` | theme | chính nó | Mantine Badge |
| `display/ProfileCard.module.css` (43) | chỉ CSS; dùng ở `pages/s3/navbar/ConnectionProfileItem.tsx:5`, `pages/sql/navbar/DbProfileItem.tsx:6` | 2 | chính nó | — |
| `display/dataGrid/DataGrid` (485) | columns, rows, nullText, hasMore, loading, onEndReached, copyLabels, edit, ref (`:48-65`) | 3 | DataGrid.module.css (203) | react-virtual, Mantine Menu, ActionIcon |
| `dataGrid/useGridSelection` (355), `useGridEdit` (269) | hook chọn ô; hook sửa ô (type GridEdit `:39-55`) | 3, 6 | — | — |
| `display/jsonList/JsonDocumentList` (153) | danh sách document JSON | 1 | 34 dòng | react-virtual, Mantine JsonInput |
| `display/mongoView/MongoDocumentView` (187) | đổi Tree/Grid/JSON, expand/collapse all | 2 | — | SegmentedControl |
| `mongoView/MongoGrid` (609) | lưới document | 1 | MongoGrid.module.css (45) | react-virtual, Mantine Menu |
| `mongoView/MongoTree` (753) | cây BSON sửa được | 1 | MongoTree.module.css (158) | react-virtual, SelectInput, Tooltip |
| `mongoView/{mongoValue (275), useMongoDocs (406), expansion (14), pinnedRange (9)}` | logic, không hiển thị | 2, 3, 3, 2 | — | — |
| `inputs/CheckBoxInput` (7), `SwitchInput` (7), `SelectInput` (7), `TagsInput` (12) | wrapper mỏng | 9, 2, 5, 1 | — | Mantine tương ứng |
| `inputs/FieldInput` (108) | type text/email/url/tel/search/textarea/password/number/json/mask/pin/color, size sm, error | 28 | — | 7+ input Mantine |
| `inputs/SearchInput` (73) | value, placeholder, searchLabel, clearLabel, disabled, onSearch, onClear | 1 | — | Mantine input, ActionIcon |
| `inputs/SegmentedControl` (17) | color blue | 5 | 16 dòng | Mantine |
| `inputs/SliderInput` (29) | label trên, marks | 1 | 18 dòng | Mantine Slider |
| `inputs/combobox/Combobox` (162) | data {name,value}[], value/defaultValue, clearable, searchPlaceholder, emptyText, error, label, asterisk, disabled | 4 | combobox.module.css (27) | Mantine Combobox |
| `combobox/ComboboxClearButton` (35), `ComboboxOptions` (20) | nút xoá; list cuộn max 250 | 3, 3 | dùng chung | Mantine |
| `layouts/AppToaster` (30) | cấu hình toast | 2 | — | sonner |
| `layouts/AppUpdateToast` (8) | không hiển thị, gọi `useAppUpdate` | 1 | — | — |
| `layouts/MainLayout` (197) | khung app, header, lazy workspace | 1 | 28 dòng | Mantine, sonner |
| `layouts/window/WindowControls` (69) | min/max-restore/close | 2 | 5 dòng | lucide |
| `modals/ConfirmModal` (70) | type info/warning, confirmCode, params, danger | 11 | — | Mantine Modal, NiceModal |
| `modals/DateTimePickerModal` (110) | chọn ngày giờ, nút Today | qua `lazyModals.ts:62-64` | — | `@mantine/dates` DatePicker, TimePicker |
| `modals/header/ModalHeader` (38) | title, icon, onClose, closeDisabled, hideClose | 19 | 25 dòng | CloseButton |
| `modals/ExportProfileModal` (159), `ImportPasswordModal` (124) | checkbox + mật khẩu; mật khẩu; kết quả qua callback | qua lazyModals | — | Mantine form |
| `modals/setting/SettingModal` (264), `UnsavedSettingModal` (68), `UpdateSection` (77) | cài đặt; back/discard/save; mục cập nhật | qua lazyModals; UpdateSection 1 | — | inputs ở trên |
| `modals/{lazyModals (98), modalColors (6), modalLayout (3)}` | 15 hàm show; hằng màu; `MODAL_CHROME_HEIGHT` 6.5rem | 14, 11, 4 | — | NiceModal |
| `providers/MotionProvider` (16) | không hiển thị | 1 (`main.tsx:12`) | — | motion LazyMotion |
| `tabs/TabFrame` (88) | tabIds, activeTab, closable, renderLabel, getTabIds, onChangeTab, addTab, closeTab, moveTab | 2 | chromeTab.module.css (282) | Mantine Tabs, ActionIcon |
| `tabs/TabStrip` (74) | prop `useTabStore` | 2 | — | TabFrame |
| `tabs/{SortableTab (113), SortableTabRow (308), TabDragPreview (38), TabScroller (393), tabConst (11)}` | tab kéo thả, cuộn ngang | 1, 1, 1, 1, 3 | SortableTab 47 dòng | dnd-kit, motion, ActionIcon |

Component dùng chung ngoài `components/`:
- Grep import chéo giữa `pages/s3` và `pages/sql` (`components|modals`) không có kết quả; không có `.tsx` component trong `common/` (chỉ `common/hooks/useAppUpdate.tsx`).
- Dùng lại trong cùng một mode (không phải dùng chung toàn app): `DetailRow` (43), `AwsProfileCombobox` (84), `RegionCombobox` (122), `BucketPolicyInput` (51) trong `pages/s3/components/`.
- Chiều ngược: `components/` import từ `pages/s3` tại `layouts/MainLayout.tsx:24-25` (DownloaderWindow, UploaderWindow) và `modals/lazyModals.ts:4` (type).

## Câu 2. Phụ thuộc
"Tách được" = phần hiển thị vẽ được chỉ từ dữ liệu/callback.

| Component | Store | IPC/binding, `@wailsio` | NiceModal | i18n | DOM / khác | Tách được |
|---|---|---|---|---|---|---|
| ActionIcon | — | — | — | — | span bọc để hover khi disabled; `useAutoLoading` `:45-46` | có |
| Button | — | — | — | — | đo cắt chữ `:22-29` | có |
| CloseButton, EmptyState, StatusDot, WarningIcon, SegmentedControl, SliderInput, SearchInput | — | — | — | — | — | có |
| TruncatedText | — | — | — | — | đo khi hover `:17-20` | có |
| UpdateProgress | — | — | — | `:14-20` (namespace appUpdate) | formatFileSize | có (truyền chuỗi) |
| CheckBox/Switch/Select/Tags, FieldInput, Combobox | — | — | — | gián tiếp qua `useFieldError` (TagsInput, `FieldInput.tsx:70-71`, Combobox); ComboboxClearButton `common` button.clear | Combobox: `useSelectCombobox`, `useElementSize` | có |
| DataGrid + 2 hook | — | — | — | nhãn truyền qua props | canvas measureText `:216-267`; kéo cột `:179-208`; onEndReached `:295-300`; `useUiScale`; clipboard `useGridSelection.ts:163-167`; window mousemove/up `:209-253` | có |
| JsonDocumentList | `useSettingStore` (cỡ chữ JSON) `:20,86` | — | — | — | measureElement | có (truyền cỡ chữ) |
| MongoDocumentView | — | — | — | có; toast sonner | — | có |
| MongoGrid, MongoTree | — | không thấy import IPC | date picker qua `showDateTimePickerModal` (`MongoGrid.tsx:37,218`; `MongoTree.tsx:664`) | có | virtualizer, IME `Process` (`MongoGrid.tsx:280`) | có, khối lớn, gắn BSON/EJSON (`mongoValue.ts`) |
| useMongoDocs | — | không thấy trong import | — | — | hook state | không phải phần hiển thị |
| WindowControls | — | `@wailsio` Window/Events `:24-49` | — | có | thuộc tính document `:28,35` | hình có; hành vi thay bằng API cửa sổ native |
| MainLayout | — | `@wails` events, `@wailsio` Events/Window | — | có | lazy workspace, file drop, sonner | chỉ header/khung; phần còn lại gắn app |
| AppToaster | — | — | — | — | sonner | cấu hình hình; cần toast của gpui |
| AppUpdateToast, MotionProvider, lazyModals | — | (AppUpdateToast: `useAppUpdate`) | lazyModals | — | — | không có hình |
| ConfirmModal | — | — | có | mã `confirmCode` | — | có |
| DateTimePickerModal | — | — | có | tableStructure; locale dayjs vi, ja, zh-cn, zh-tw, ru, de | — | có |
| ModalHeader | — | — | — | common button.close | — | có |
| Export/ImportPasswordModal | — | chỉ type `@wails` (Export); IPC do bên gọi | có | mã V000001, V000011, V000012, C000011 | Mantine useForm | có |
| SettingModal | `useSettingStore`, `useUpdateStore` `:42-50` | callback save/apply/revert | có | có | — | hình có; dữ liệu gắn store |
| UpdateSection | `useUpdateStore` `:16-30` | `Browser.OpenURL` `:2,33` | — | có | — | hình có |
| TabFrame | — | — | — | common tab.add | keepMounted | có |
| TabStrip | hook zustand truyền qua prop (useShallow) | — | — | — | mount lười tab đã mở | là lớp nối store |
| SortableTab, SortableTabRow, TabDragPreview, TabScroller | — | — | — | tab.drag/close/scrollLeft/scrollRight | dnd-kit, portal `SortableTabRow.tsx:293-303`, scrollIntoView `:256-261`, ResizeObserver `TabScroller.tsx:177` | có; phải viết lại kéo thả/cuộn |

## Câu 6. Component ERD hiện tại dùng từ `components/`

| Component | Nơi dùng trong `frontend/src/pages/erd/` |
|---|---|
| ActionIcon | `components/ErdCanvas.tsx:22`, `ErdObjectList.tsx:9`, `ErdToolbar.tsx:5` |
| Button | `modals/CreateForeignKeyModal.tsx:12` |
| TruncatedText | ErdObjectList:10, ErdPropertyPanel:5, ErdTableNode:5, ErdTabs:4, CreateForeignKeyModal:13 |
| FieldInput | ErdObjectList:11, CreateForeignKeyModal:14 |
| SelectInput, ModalHeader | CreateForeignKeyModal:15, 16 |
| Combobox | ErdPickers:6 |
| TabFrame | ErdTabs:5 |
| AppToaster, WindowControls, chromeTab.module.css | ErdApp:5, 6, 7 |
| badge/combobox CSS | qua `common/theme/appTheme.ts:2,3` |

Kéo theo gián tiếp: CloseButton, ComboboxClearButton, ComboboxOptions, SortableTabRow, SortableTab, TabDragPreview, TabScroller, tabConst.

## Chỗ plan lệch yêu cầu mới

| Nguồn | Đang ghi | Yêu cầu mới |
|---|---|---|
| `plan/erd_gpui_trial.md:50-62,131` | thư mục `tools/erd-gpui-trial/src/ui/`, 6 component (icon_button, pill_button, search_input, list_row, badge, title_bar), cấm `use crate::erd|schema` | thư mục components sắp giống frontend, mọi component chuyển được |
| `requirement.md:24` | chỉ viết component mà bản thử cần | viết mọi component chuyển được |

`tools/erd-gpui-trial/` chưa tồn tại. Không thấy dòng nào của `investigation.md` sai; file đó chưa có kiểm kê này.

## Điểm chưa rõ từ code

| # | Điều chưa rõ | Căn cứ | Các cách hiểu |
|---|---|---|---|
| B3.1 | Phạm vi "mọi component dùng chung" | `components/` có cả khối gắn BSON, store, Wails | (a) mọi phần hiển thị trong `components/`, dữ liệu giả; (b) chỉ component chỉ nhận props; (c) chỉ nhóm ERD dùng và phụ thuộc của nó |
| B3.2 | Component trong `pages/*/components` (SqlEditor, FindReplacePanel, DetailRow...) có tính không | yêu cầu nhắc editor SQL; `SqlEditor` không nằm trong `components/` | tính / không tính |
| B3.3 | requirement.md:24 mâu thuẫn yêu cầu mới | xem bảng trên | sửa requirement / giữ và hiểu hẹp |
