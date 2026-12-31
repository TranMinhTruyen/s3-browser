# API component và lựa chọn nền

Đường dẫn `file:line` tính từ thư mục registry của cargo (`~/.cargo/registry/src/<index>/`), theo đúng phiên bản trong `Cargo.lock`: `gpui-kit` 1.1.0, `gpui-component` và `gpui-base` 1.2.0, `gpui` 0.3.0, `jellyflow*` 0.21.0.

Viết tắt: `GC/` = `gpui-component-1.2.0/src/`, `JK/` = `jellyflow-gpui-kit-0.21.0/src/shared/`, `JF/` = `jellyflow-0.21.0/src/`, `JL/` = `jellyflow-layout-0.21.0/src/`.

## (a) Chữ ký đã kiểm trên source

| Mục trong plan | Chữ ký thật | `file:line` |
|---|---|---|
| Tên trường `ThemeColor` | `pub struct ThemeColor`, mọi trường là `Hsla`: `background`, `foreground`, `border`, `primary`, `primary_hover`, `primary_active`, `primary_foreground`, `secondary`, `muted`, `muted_foreground`, `accent`, `accent_foreground`, `danger`, `success`, `warning`, `ring`, `input`, `caret`, `selection`, `popover`, `popover_foreground`, `overlay`, `title_bar`, `title_bar_border`, `scrollbar`, `scrollbar_thumb`, `switch`, `switch_thumb`, `progress_bar`, `list`, `list_hover`, `table`, `table_head`, `table_row_border` | `GC/theme/theme_color.rs:61` |
| Sửa màu theme | `Theme::change(mode, Option<&mut Window>, cx)` nạp lại màu, bo góc, font của theme đăng ký, nên gọi trước rồi mới `Theme::update(cx, \|t\| ..)`. `update` tự đồng bộ `colors` sang `tokens` | `GC/theme/mod.rs:452`, `:341` |
| `TitleBar`: tắt nút dựng sẵn | `TitleBar::window_controls(false)`; `impl Styled` (cao mặc định 34 px, ghi đè bằng `.h()`) | `GC/title_bar.rs:73`, `:427`, `:509` |
| Vùng kéo cửa sổ | `.window_control_area(WindowControlArea::Drag)` trên phần tử; `Window::start_window_move()` | `gpui-0.3.0/src/elements/div.rs:772`, `gpui-0.3.0/src/window.rs:767`, `:3696` |
| Thu nhỏ, phóng to, đóng | `window.minimize_window()`, `window.zoom_window()`, `window.remove_window()`, `window.is_maximized()`; nút tự vẽ trên Windows khai `WindowControlArea::{Min, Max, Close}` | `gpui-0.3.0/src/window.rs:7670`, `:3683`, `:3039`, `:3136`; mẫu dùng `GC/title_bar.rs:222` |
| Import `menu::` hay `popup_menu::` | `gpui_kit::component::menu::{ContextMenuExt, PopupMenuItem}`; `popup_menu` là module riêng tư | `GC/menu/mod.rs:7`, `:11`, `:16` |
| Cỡ khung minimap | `SceneSettings { minimap: MiniMapLayout { size: ViewSize, placement, insets, min_viewport, inner_padding_px }, .. }`; mặc định 196x126. Đặt bằng `FlowCanvas::with_scene_settings(..)` hoặc `set_scene_settings(.., cx)`. `SceneSettings` là `non_exhaustive`: lấy `Default` hay `profile().scene` rồi gán trường | `JF/profile.rs:507`, `:514`, `:589`; `JK/canvas/settings.rs:108`, `:113` |
| Cách tạo `ZoomRange` | `jellyflow_gpui_kit::jellyflow::ZoomRange::new(min, max)` (`const fn`, mặc định 0,1 đến 4,0; đầu mút không hợp lệ thì dùng mặc định). Không cần dependency `jellyflow` riêng | `JF/viewport.rs:802`; `jellyflow-gpui-kit-0.21.0/src/lib.rs:10` |
| `LayoutDirection` trái sang phải | `LayoutDirection::LeftToRight` (cũng là `Default`) | `JL/request.rs:44` |

Chữ ký còn lại trong §API component của plan đã gặp đúng trên source (`FlowCanvas` `JK/canvas/mod.rs:367`, `JK/canvas/viewport.rs:450`, `:560`, `:599`, `:636`; `CanvasAppearance` `JK/source.rs:74`; `v_virtual_list` `gpui-base-1.2.0/src/virtual_list.rs:156`).

Ghi chú cho U2 trở đi: `Theme::radius` chi phối cả ô `Checkbox` (tối đa 4 px) và `Switch` (dưới 4 px thì vuông) (`GC/checkbox.rs:343`, `GC/switch.rs:294`).

## (b) Component React và nền dùng

Quy tắc (Quyết định 9): bọc thành phần `gpui-kit` khi chỉnh được đủ màu, cỡ, bo góc, trạng thái và phím; thiếu một điểm thì tự vẽ bằng phần tử `gpui`, chỉ dùng `gpui-kit` cho phần nhập chữ và cuộn.

| Component React | Thành phần `gpui-kit` (`file:line`) | Điểm không chỉnh được | Lựa chọn |
|---|---|---|---|
| `ActionIcon` (U2, U5 loading) | `Button` `GC/button/button.rs:205`, `ButtonCustomVariant` `:42` | nền tuỳ biến chỉ tô 20% | tự vẽ; khi loading dùng `Spinner` `GC/spinner.rs:10`; tooltip `Tooltip` |
| `Button` (U2, U5 loading) | `Button` `GC/button/button.rs:205` | như trên | tự vẽ |
| `Group`, `GroupSection` (U5) | `ButtonGroup` `GC/button/button_group.rs:16` | gắn với `Button` của kit, không nhận nút tự vẽ | tự vẽ (hàng flex) |
| `Badge` (U2) | `Badge` `GC/badge.rs:32`, `Tag` `GC/tag.rs:133` | `Badge` là chấm đếm | tự vẽ |
| `ListRow` (`.ds-row`, U2) | không có | – | tự vẽ |
| `TruncatedText` (U2) | `Tooltip` `GC/tooltip.rs:40` | không có phần tử cắt chữ riêng | tự vẽ chữ cắt bằng `gpui`, bọc `Tooltip` |
| `FieldInput` (U2 chữ có icon; U6 đủ loại) | `Input` `GC/input/input.rs:219`, `Textarea` `GC/input/textarea.rs:14`, `NumberInput` `GC/input/number_input.rs:22`, `OtpInput` `GC/input/otp_input.rs:22`, `ColorPicker` `GC/color_picker.rs:55`, `DatePicker` `GC/time/date_picker.rs:603` | khung mặc định theo theme | bọc phần nhập chữ với `.appearance(false)` (`input.rs:441`), tự vẽ khung, nhãn, lỗi; loại chọn thì dùng đúng dòng tương ứng ở bảng này |
| `title_bar` (U2) | `TitleBar` `GC/title_bar.rs:48` | nút cửa sổ dựng sẵn không đổi được hình | bọc, `window_controls(false)` |
| `window_controls` (U2) | nút trong `GC/title_bar.rs` | không công khai | tự vẽ, gọi API cửa sổ ở bảng (a) |
| `CloseButton` (U5) | `Button` `GC/button/button.rs:205` | như `Button` | tự vẽ |
| `EmptyState` (U5) | `Empty` `GC/empty.rs:14` (`impl Styled` cho mọi phần) | không | bọc |
| `StatusDot` (U5) | không có | – | tự vẽ |
| `UpdateProgress` (U5) | `Progress` `GC/progress/progress.rs:15` (`color`, `h`, `value`, `loading`) | không | bọc |
| `WarningIcon` (U5) | `Icon` `GC/icon.rs:146` | không | bọc |
| `ProfileCard` (U5) | không có | – | tự vẽ |
| `CheckBoxInput` (U5) | `Checkbox` `GC/checkbox.rs:27` | bo góc ô theo `theme.radius`, tối đa 4 px; màu lấy từ theme chung; không đặt được hover riêng | tự vẽ |
| `SwitchInput` (U5) | `Switch` `GC/switch.rs:20` (`color` `:126`) | chỉ hai cỡ 36x20 và 28x16; màu tắt và nút gạt lấy từ theme chung | tự vẽ |
| `SelectInput` (U5) | `Select` `GC/select.rs:156` (`appearance(false)` `:919`, `menu_width` `:816`, `menu_max_h` `:822`) | dòng trong danh sách theo màu theme | bọc; danh sách theo token đặt vào `ThemeColor` |
| `TagsInput` (U5) | không có | – | tự vẽ thẻ, phần nhập bọc `Input` |
| `SearchInput` (U5) | `Input` `GC/input/input.rs:219` (`prefix` `:418`, `suffix` `:423`) | khung mặc định | bọc `.appearance(false)`, tự vẽ khung và nút |
| `SegmentedControl` (U5) | `TabBar` kiểu segmented `GC/tab/tab_bar.rs:164`, `GC/tab/tab.rs:65` | cỡ cao cố định theo `Size`, màu chung với tab | tự vẽ |
| `SliderInput` (U5) | `Slider` `GC/slider.rs:109` | không có vạch mốc | tự vẽ |
| `Combobox`, `clear_button`, `options` (U6) | `Combobox` `GC/combobox.rs:831` | có `menu_width`, nhưng nền và bo góc của dòng lấy từ theme chung (`GC/searchable_list/item.rs:107`) nên không có nền chọn 12%, 18%; `clear_button` không nhận tooltip | tự vẽ: danh sách `uniform_list` trong `deferred` + `anchored`, ô tìm bọc `Input`, phím dùng action `Combobox` của kit |
| `AppToaster` (U6) | `Notification` `GC/notification.rs:115` (`impl Styled` `:433`), `NotificationSettings` `:602` (`placement`, `width`) | bo góc mặc định `radius_lg`; bóng mặc định, ghi đè bằng `shadow_none` | bọc |
| `ConfirmModal`, `ExportProfileModal`, `ImportPasswordModal` (U6) | `Dialog` `GC/dialog/dialog.rs:370` (`w` `:599`, `close_button` `:576`, `overlay_closable` `:627`, `impl Styled` `:698`) | không | bọc khung và lớp phủ; nút, ô chọn, tiêu đề dùng component của `gc/` |
| `ModalHeader` (U6) | `Dialog::title` `GC/dialog/dialog.rs:495` | không có lưới 3 cột | tự vẽ, `close_button(false)` |
| `DateTimePickerModal` (U6) | `DatePicker` `GC/time/date_picker.rs:603`, `Calendar` `GC/time/calendar.rs:42` | lưới ngày không bản địa hoá | tự vẽ lưới ngày; giờ, phút, giây dùng `Combobox` của `gc/`; khung bọc `Dialog` |
| `TabFrame`, `SortableTab`, `SortableTabRow`, `TabDragPreview`, `TabScroller`, `tab_const` (U7) | `TabBar` `GC/tab/tab_bar.rs:164`, `Tab` `GC/tab/tab.rs:505` | không kéo đổi chỗ, không vẽ được hình tab Chrome | tự vẽ; kéo thả bằng `gpui` (`on_drag`), cuộn bằng `gpui` |
| `DataGrid` (U8) | `DataTable` `GC/table/data_table.rs:121` | không ghim được ô đang sửa, không chọn ô rời, không sửa ô | tự vẽ bằng phần tử `gpui`; `gpui-kit` chỉ dùng cho ô nhập, thanh cuộn, menu `ContextMenuExt` `GC/menu/context_menu.rs:90`, tooltip |
| `JsonDocumentList` (U9) | `v_virtual_list` `gpui-base-1.2.0/src/virtual_list.rs:156` | không | bọc phần cuộn ảo, dòng tự vẽ |
| `MongoGrid` (U9) | `DataTable` `GC/table/data_table.rs:121` | như `DataGrid`; `DataGrid` chưa có cột mở con, ô lồng, menu `Delete field` | view riêng tự vẽ; dùng lại phần chọn ô, phím, điều kiện lưu và vùng hiện của `DataGrid` |
| `MongoTree` (U9) | `Tree` `GC/tree.rs:32`; `v_virtual_list` | trạng thái mở nằm trong `TreeState` của kit, plan giữ ở `expansion` | tự vẽ dòng trên `v_virtual_list` |
| `MongoDocumentView` (U9) | `v_virtual_list` | – | ghép `MongoGrid`, `MongoTree`, `JsonDocumentList` |

## Component không chuyển

| Component | Lý do |
|---|---|
| `layouts/MainLayout` | khung app: event Wails, workspace, cửa sổ tải của S3 |
| `modals/setting/*` (3 file) | đọc `settingStore`, `updateStore`, mở URL qua Wails |
| `layouts/AppUpdateToast`, `providers/MotionProvider`, `modals/lazyModals`, `tabs/TabStrip` | không có hình riêng, chỉ là lớp nối |
| `pages/*/components`, `pages/*/modals` (gồm `SqlEditor`) | thuộc một màn hình, không nằm trong thư mục dùng chung |
| `modals/modalColors`, `modals/modalLayout` | chỉ là hằng: màu lấy từ token của `gc/`; `MODAL_CHROME_HEIGHT` chỉ dùng cho modal của `pages/*`, không chuyển |
| `dataGrid/{useGridSelection,useGridEdit}`, `mongoView/{mongoValue,useMongoDocs,expansion,pinnedRange}` | hook và logic, không có hình; phần cần cho bản thử viết lại trong view tương ứng của `gc/display/` |

## Điểm khác React của U5

- `TagsInput`: gõ dấu phẩy ở giữa chữ thì tách tại chỗ đó, React lấy cả chữ làm một tag. Chữ dán được nối vào cuối chữ đang gõ rồi mới tách.
- `TagsInput`: tooltip của nút xoá thẻ là tên thẻ, vì `gc/` không giữ chữ cố định.
- `Group`, `GroupSection`: tự vẽ, frontend chưa có nơi dùng.
- `SelectInput`: chữ trong danh sách mở theo cỡ mặc định của kit, nhỏ hơn chữ trong ô.
- `SelectInput` cỡ `xs`: viền là token `line`, đậm hơn viền ô nhập thường, để ô không chìm vào nền hàng của cây.

## Điểm khác React của U6

- File: `modals/confirm/ConfirmModal`, `modals/dateTimePicker/DateTimePickerModal`, `modals/profileFile/{ExportProfileModal,ImportPasswordModal}` để phẳng thành `gc/modals/{confirm_modal,date_time_picker_modal,export_profile_modal,import_password_modal}.rs`; `modals/header/ModalHeader` là `gc/modals/header/modal_header.rs`.
- Ô số bỏ cả lần gõ hay dán có ký tự sai, React chỉ bỏ ký tự đó; gõ `,` bị bỏ, React đổi thành `.`; gõ `-` sau số bị bỏ, React đảo dấu.
- `Pin` chỉ nhận chữ số vì `OtpState` của kit, React nhận cả chữ cái.
- `Color` chỉ hiểu hex 3, 4, 6, 8 chữ số, React hiểu cả `rgb()`, `hsl()`; bảng màu mở khi bấm ô màu, React mở cả khi focus ô chữ; chữ sai khi rời ô về màu cuối ở dạng `#rrggbb`, React về đúng chữ hợp lệ đã gõ; bảng màu là của kit, có alpha.
- Modal ngày giờ: giờ, phút, giây chỉ chọn từ danh sách, React gõ số được.

## Điểm khác React của U7

- Tab bị đóng biến mất ngay, chỉ các tab bên cạnh trượt vào; React còn làm mờ và thu hẹp tab bị đóng.
- Chân cong bị khung cuộn cắt một phần thì chỉ bị cắt, React ẩn cả chân.
- Nút đóng dùng nền hover của nút `Quiet`, React dùng `CloseButton` của Mantine.
- Mũi tên cuộn hiện ngay, không có hiệu ứng phóng to; con lăn ngang cũng được làm mượt.
- Chân trái của tab đầu sau tab cố định hiện đủ như tab giữa; React cắt phần tràn, chỉ còn khoảng 1 px (`--chrome-spill-start`). Khi kéo cũng vậy; React bỏ chân trái của hình đang kéo ở đầu dải.

## Điểm khác React của U8

- Ô số thứ tự của hàng mới, đã sửa, đã xoá không có tooltip trạng thái (`GridEditLabels` không có nhãn đó).
- Menu chuột phải đóng khi lăn chuột trên lưới; React đóng ở mọi lần cuộn.
- Double click mép cột cộng độ rộng từng ký tự như `fit_columns`; React đo nguyên chuỗi.

## Điểm khác React của U9

- Ô kiểu Date chỉ nhận ISO 8601 (`YYYY-MM-DD`, có thể kèm giờ và múi; không ghi múi thì coi là UTC). React dùng `Date.parse`, nhận thêm các dạng khác và coi ngày giờ không ghi múi là giờ máy.
- `trash-2` không có trong bộ icon của `gpui-kit` nên được nhúng từ `src/icons/trash-2.svg`.

## Kiểu kính trong gallery (M4)

Chỉ trong `erd-gpui-gallery`, khi bật kính; tắt thì mọi component như cũ. "Đổi màu" là chuyển màu 140 ms khi rê và nhấn; "giảm chuyển động" thì mọi chuyển động thành tức thời.

| Component | Mặt kính | Đổi màu | Viền sáng lên | Lò xo |
|---|---|---|---|---|
| `Button`, `ActionIcon`, `CloseButton`: `Filled`, `Gray`, `Green`, `Red` | khối phẳng, không viền | có | không | icon của `ActionIcon` co khi nhấn |
| như trên: `Quiet` / `QuietDanger` | `Control` / `Panel` viền mảnh | có | không | như trên |
| như trên: `Nav`, `NavClose` | như cũ | không | không | như trên |
| `GroupSection` (nhãn nhóm) | `Panel` | không | không | không |
| `CheckBoxInput`, `SwitchInput` | rãnh và ô `Control`, bật thì màu nhấn phẳng | chuyển theo trạng thái bật | không | núm của `SwitchInput` |
| `SegmentedControl` | rãnh `Control`, đoạn chọn phẳng | không | không | đoạn chọn trượt, không vượt đích |
| `SliderInput` | rãnh `Control`, phần đã kéo phẳng | không | không | không |
| Ô nhập (`FieldInput`, `SearchInput`, `TagsInput`, ...) | mặt ô nhập | không | không | không |
| `ProfileCard` | `Panel` | không | có (khi rê, nhấn) | không |
| `Badge` | chỉ đổi nền | không | không | không |
| `EmptyState`, `TabFrame`, `JsonDocumentList`, `MongoTree` | một lớp `Panel` | không | không | không |
| `SortableTab` | đổi nền theo `Panel` | không | không | không |
| `DataGrid`, `MongoGrid` | `Panel` tách hai lớp | không | không | không |
| Danh sách của `Combobox`, hộp thoại | `Floating` đục | không | không | không |
| Toast | đục, pha màu theo loại | không | không | không |
| Menu chuột phải, danh sách `Select` của kit | chỉ màu `popover` đục, không viền sáng | không | không | không |
