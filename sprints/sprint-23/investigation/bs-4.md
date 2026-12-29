# Điều tra bổ sung #4 — R1 component GPUI (đặc tả, thư viện nặng, đối chiếu gpui-component) — 2026-12-29

Tiếp `bs-3.md`. Gốc đường dẫn: `frontend/src/components/`; `design.css` = file token của frontend.

## Câu 3. Đặc tả hình và hành vi

### Token chung (`design.css`)
| Nhóm | Dòng |
|---|---|
| on-dark, accent `#06c`, focus `#0071e3`, radius sm 0.5rem / md 0.6875rem / pill, tab-gap, nav, window-border, nav-height | `:12-40` |
| light / dark / màu theo loại | `:47-62` / `:64-79` / `:86-94` |
| thang gray, blue, dark; map radius; bỏ shadow | `:98-136` / `:131-136` / `:139-143` |
| cỡ chữ: medium 12/14/17/21/28, small 10/12/14/17/21, large 14/17/21/28/34, micro 10/12; map ngữ nghĩa | `:150-173` / `:175-204` |
| focus; press scale .95 | `:206-208` / `:216-224` |
| `.ds-nav`, `.ds-bar`, `.ds-float`; filled green/gray; radius nhỏ | `:231-279` / `:290-296` / `:299-304` |
| `.ds-split`, `.ds-title`, `.ds-label`, `.ds-pill`, `.ds-quiet`, `.ds-row`; cắt placeholder | `:313-385` / `:388-390` |

### Theo component
| Component | Kích thước, biến thể, trạng thái, phím, cắt chữ, tooltip |
|---|---|
| ActionIcon | tooltip delay 300ms, tắt khi aria-expanded (`ActionIcon.tsx:49`); vẫn hover được khi disabled `:50`; onClick async tự loading + disabled `:45-46`; hộp và icon làm tròn px chẵn (`ActionIcon.module.css:8-18`) |
| Button | nhãn một dòng có ellipsis, tooltip chỉ khi bị cắt (`Button.tsx:22-29`); async tự loading; `button.module.css:2-26` |
| CloseButton | X 1rem, size md, kiểu quiet |
| EmptyState | cột giữa, gap xs, p md, chữ sm tối đa 30rem; error: màu lỗi + TriangleAlert |
| StatusDot | 0.625rem, green-6 / red-6 |
| TruncatedText | một dòng ellipsis; tooltip khi bị cắt hoặc alwaysTip (`:17-20`) |
| UpdateProgress | thanh % cỡ sm; total=0 thì animated; chữ tiến độ |
| WarningIcon | 16px (tính theo rem), WARNING_COLOR (yellow-6 / yellow-4), tooltip |
| Badge | canh giữa theo cap-height (`display/badge.module.css`) |
| ProfileCard | nền surface, hover fill, vạch trái 0.25rem màu profile, provider mờ, badge outline |
| FieldInput, CheckBox, Switch, Select, Tags | theo Mantine + theme; error dịch qua `useFieldError`; pin/color không hiện error |
| SearchInput | radius xl; Enter gửi giá trị đã trim; nút X trong ô; nút tìm; disabled |
| SegmentedControl | blue; nhãn canh cap-height, active chữ trắng |
| SliderInput | nhãn phía trên, marks, không floating label |
| Combobox | dropdown rộng theo nội dung, tối thiểu bằng ô; ô tìm; chữ rỗng; clearable; chevron; check mục đang chọn; surface + hairline, hover fill, active accent 12% (đậm 18%) (`combobox.module.css`); list cao tối đa 250 |
| AppToaster | top-center, richColors, nút đóng, 5000ms, rộng 22.25rem, padding 1rem, radius md, viền 1px, không shadow |
| MainLayout header | cao `--ds-nav-height`, logo 1.25rem, SegmentedControl xs trên `--ds-nav-active` |
| WindowControls | 3 nút, maximise đổi thành restore, hover close đỏ |
| ConfirmModal | size sm, giữa màn; icon + title, chữ giữa; Cancel trái, OK phải, nút pill; danger: cancel gray / ok red, thường: red / green |
| ModalHeader | lưới 3 cột, cao tối thiểu 2.75rem, title cắt ellipsis, closeDisabled, hideClose |
| DateTimePickerModal | DatePicker + TimePicker có giây và dropdown; nút Today; theo locale |
| SettingModal | rộng 40rem; SelectInput x3, SliderInput, SwitchInput x3, mục update, hỏi khi chưa lưu |
| Export/Import password | checkbox + mật khẩu tối thiểu 8 ký tự, hiện lỗi validate |
| SortableTab | 12.5rem x 2.125rem, radius md, inactive nền fill, hover ink 8%, hover nút đóng 14%; Space/Enter chọn; Ctrl+Shift+Left/Right đổi chỗ (`SortableTab.tsx:47-56`); fadeCollapse khi đóng |
| SortableTabRow | kéo sau 5px (`:188`), chỉ ngang và bị chặn biên, đổi chỗ khi phủ 50% và ngưỡng quay lại 0.2 (`:35-91`), overlay + lớp chắn, thả 150ms |
| TabScroller | 2 nút mũi tên khi tràn, wheel thành cuộn ngang mượt tau 90ms, click tween 300ms, settle 150ms, tôn trọng reduced motion |
| chromeTab | tab active kiểu Chrome, chân cong bằng radial-gradient (`chromeTab.module.css:243-265`), clip-path `:37-61`, animation theo cuộn `:97-136`, cỡ nút đóng `:273-276` |
| DataGrid | dòng 32px (2rem), cột 160, min 48, max auto 600, index 56, header 32 (`DataGrid.tsx:16-30`); header/index sticky; CSS: header `:14-21`, index `:45-59`, null in nghiêng `:66-69`, resizer `:72-85`, focus outline `:96-99`, chọn accent 12% `:102-104`, trạng thái new/edited/deleted/cellEdited `:107-168`, editor `:171-203`; ô cắt ở 200 ký tự, title native tối đa 1000 |
| Phím lưới | mũi tên + Shift mở rộng (`useGridSelection.ts:279-309`), Shift/Ctrl/Meta chọn nhiều `:255-277`, Ctrl/Cmd+C copy TSV `:301`, kéo chọn `:209-253`, menu chuột phải `:311-333`; F2, Ctrl+0 (NULL), Delete (rỗng), gõ là sửa (`useGridEdit.ts:172-190`), Enter/Escape/Tab `:215-221` |
| Menu lưới | copy, copy kèm header, set NULL, delete/restore (`DataGrid.tsx:457-482`) |

Test React: `frontend/src/test/components/**` phủ gần hết (buttons; DataGrid, DataGridEdit, DataGridFit, useGridEdit, useGridSelection; EmptyState, StatusDot, TruncatedText, UpdateProgress, WarningIcon, JsonDocumentList, mongoView; inputs; layouts, WindowControls; modals; MotionProvider; tabs). Không thấy file test riêng cho ComboboxOptions.

## Câu 4. Thư viện nặng và tính năng dùng thật
Phiên bản: `frontend/package.json:17-47`.

| Vùng | Thư viện | Tính năng dùng |
|---|---|---|
| Editor SQL (`pages/sql/components/sqlEditor/`, ngoài `components/`) | CodeMirror 6 (`SqlEditor.tsx:1-7,137-163`) | số dòng, history, drawSelection, dòng active, bracket matching, indent khi gõ, autocomplete khi gõ + nguồn tuỳ biến, Tab nhận gợi ý, Mod-Shift-z, keymap mặc định; dialect PostgreSQL/SQLite/MySQL/MariaSQL/MSSQL/Standard kèm schema; JavaScript cho Mongo; tooltip; `keepTopLine.ts`, `sqlEditorTheme.ts`; tìm/thay ở `FindReplacePanel.tsx` |
| Lưới | `@tanstack/react-virtual` (`DataGrid.tsx:101-120`) | ảo hoá dòng và cột, overscan 5/2, giữ ô đang sửa `:88-97`, kéo cột, double-click tự vừa, `fitColumns` `:269-287`, tải thêm khi còn 10 dòng |
| Cây Mongo | react-virtual (`MongoTree.tsx:488-494`, overscan 10) | chọn nhiều `:545-552`, sửa inline Enter/Escape/Ctrl+0 `:633-636`, form thêm field, chọn kiểu, tooltip lười `:244-270` |
| Lưới Mongo | react-virtual | mở cột Document/Array, menu (`MongoGrid.tsx:579-605`), F2/IME/gõ để sửa, kéo cột, nút mở ô hiện khi hover |
| JSON list | react-virtual + Mantine JsonInput | cao động (ước 120px, overscan 4, ngưỡng cuối 20), JSON chỉ đọc tối đa 15 dòng, gutter 3rem, màu theo trạng thái |
| Chọn ngày | `@mantine/dates`, dayjs | DatePicker, TimePicker có giây, Today |
| Kéo thả | `@dnd-kit/core, sortable, modifiers` | chỉ tab (SortableTabRow, SortableTab) |
| Animation | `motion` | đóng tab (fadeCollapse), MotionProvider |
| Toast | `sonner` | AppToaster |
| Markdown | không thấy thư viện markdown trong `package.json` | — |
| `@xyflow/react` | chỉ ERD | xem `R1.md` |

## Câu 5. Đối chiếu gpui-kit / gpui-component
Chưa xác minh toàn bộ cột "Dự kiến": registry Cargo trên máy không có crate `gpui*`/`jellyflow*`, nên không có `file:line`. Dữ kiện đã kiểm trước (xem `bs-1.md`): `gpui-kit =1.1.0` resolve `gpui-component` 1.2.0, `gpui` 0.3.0, build được. Plan đã nêu (`plan/erd_gpui_trial.md:50-62`): button, input, theme, title-bar, tooltip, virtual-list; docs `https://gpui-kit.com/component/<name>/`.

| Frontend | Dự kiến trong gpui-component (chưa xác minh) |
|---|---|
| Button, ActionIcon, CloseButton | Button, Icon, Tooltip; loading tự động và Group phải kiểm |
| CheckBox, Switch, Slider, Badge, Progress | thành phần cùng tên |
| FieldInput | Input, NumberInput; pin, color, mask, json, textarea phải kiểm |
| SelectInput, Combobox, TagsInput | Select/Popover + List; tags input chưa chắc có |
| SegmentedControl | chưa chắc có (Tabs hoặc nhóm nút) |
| ConfirmModal, ModalHeader, các modal | Modal/Dialog |
| AppToaster | Notification |
| DataGrid, MongoGrid | Table ảo hoá, VirtualList; chọn vùng ô và sửa inline phải kiểm |
| MongoTree | Tree, List |
| DateTimePicker | DatePicker, Calendar; TimePicker chưa chắc có |
| Editor SQL | code Editor (tree-sitter); autocomplete theo schema và có cần feature riêng phải kiểm |
| Tabs | Tabs; kéo thả, cuộn mượt, hình Chrome tự vẽ |
| Menu chuột phải, WindowControls | ContextMenu, TitleBar |
| Markdown (không dùng ở app) | TextView |

Chỉnh được màu, cỡ, bo góc, trạng thái không; cần feature/crate thêm không: chưa xác minh. Cách kiểm: sau khi task N1 build (crate vào registry) đọc source `gpui-component-1.2.0/src/<tên>` (module, builder `with_size`/`rounded`/`ActiveTheme`, `[features]` trong Cargo.toml), hoặc trang docs trên.

Ràng buộc đã ghi trong yêu cầu: gpui-kit chỉ kèm en, ja, ko, zh-CN (`requirement.md:143`), app có thêm vi, de, ru, zh-TW; màn thử chỉ nhận dữ liệu, có light/dark và 3 cỡ (`requirement.md:23`; map cỡ 14/16/18px ở `plan/erd_gpui_trial.md:50-62`).
