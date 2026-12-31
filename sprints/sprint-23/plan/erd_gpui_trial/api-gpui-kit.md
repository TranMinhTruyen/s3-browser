# API component: GPUI Kit — SP-23/erd_gpui_trial

- Phần chung của `plan/erd_gpui_trial.md`. API của sơ đồ: [api-so-do.md](api-so-do.md).

## API component
Phiên bản theo Quyết định 2. Trang GPUI Kit: `https://gpui-kit.com/component/<slug>/` (v1.2.0); import dưới `gpui_kit::component::`. Dùng đúng bảng này, không tra lại trang đã có ở đây.

### Khởi động, theme, nền tảng
| API | Dùng ở | Chữ ký, lưu ý | Tài liệu |
|---|---|---|---|
| `root` | U2, U5 | ví dụ 1. `open_window` tự bọc `Root`, cần cho dialog, thông báo, tooltip | slug `root` |
| `Theme` | U2 | ví dụ 2. Trường: `mode`, `colors: ThemeColor`, `font_family: SharedString`, `font_size`, `mono_font_size`, `radius`, `radius_lg: Pixels`, `shadow: bool` (mặc định true), `focus_ring: bool`. `Theme::change(mode, Option<&mut Window>, cx)`; đọc bằng `cx.theme()` (`ActiveTheme as _`). `Theme::change` nạp lại màu, bo góc, phông nên luôn gọi trước `Theme::update`. `ThemeColor` là `non_exhaustive`, mọi trường là `Hsla`; trường cần gán: §Dữ liệu và chữ ký của U2 | https://docs.rs/gpui-component/1.2.0/gpui_component/theme/struct.Theme.html |
| phần tử `gpui` | mọi task | `div().id(..)` có `.on_click`, `.hover(\|s\| s)`, `.active(\|s\| s)`, `.track_focus`, `.track_scroll`, `.on_drag(value, \|&T, Point<Pixels>, &mut Window, &mut App\| -> Entity<W>)`, `.on_drag_move` | https://docs.rs/gpui/0.3.0/gpui/ |
| `canvas`, `PathBuilder` | U3, U7 | `canvas(prepaint, paint)`; `PathBuilder::fill()` hoặc `::stroke(px)`, `move_to`, `line_to`, `curve_to(to, ctrl)`, `cubic_bezier_to(to, a, b)`, `close`, `build() -> Result<Path, _>` | như trên |
| `Window::request_animation_frame`, `App::foreground_journal` | U4 | `bs-1` §2 (có `file:line`); feature `profiler` | – |
| `TitleBar` | U2 | `TitleBar::new().child(..).h(px).bg(..).border_color(..)`, `WindowOptions { window_bounds, ..TitleBar::window_options() }`. Nút cửa sổ dựng sẵn rộng 34 px. Tắt nút dựng sẵn: `.window_controls(false)`. Vùng kéo và nút: `.window_control_area(WindowControlArea::{Drag, Min, Max, Close})`; `window.minimize_window()`, `zoom_window()`, `remove_window()`, `is_maximized()`, `start_window_move()` | slug `title-bar` |

```rust
// 1
use gpui_kit::TaskExt as _;
gpui_kit::application().with_assets(gpui_kit::assets::Assets).run(|cx| {
    gpui_kit::init(cx);
    gpui_kit::open_window(options, cx, |window, cx| cx.new(|cx| Screen::new(window, cx))).detach_and_log_err(cx);
});
```
```rust
// 2
Theme::change(ThemeMode::Dark, None, cx);
Theme::update(cx, |t| {
    t.shadow = false;
    t.radius = px(tokens.radius_md);
    t.font_size = px(tokens.font.sm);
});
```

### Thành phần GPUI Kit
| API (slug) | Dùng ở | Chữ ký, lưu ý |
|---|---|---|
| `icon::{Icon, IconName}` (`icon`) | U2 trở đi | `Icon::new(IconName::X)`, `Icon::empty().path("icons/x.svg")`, `.with_size(px(n))`, `.text_color(c)`; thiếu icon → `icon_assets!` |
| `tooltip::Tooltip` (`tooltip`) | U2 trở đi | `.id(..).tooltip(\|window, cx\| Tooltip::new(text).max_w(..).build(window, cx))`; trễ mặc định 500 ms, đổi bằng `.tooltip_show_delay(Duration)` |
| `scroll::{ScrollableElement, ScrollbarAxis}` (`scrollable`) | U3, U5–U9 | `.overflow_y_scrollbar()`, `.overflow_x_scrollbar()`, `.vertical_scrollbar(&handle)` |
| `v_virtual_list` (`virtual-list`) | U3, U9 | `v_virtual_list(cx.entity().clone(), "id", Rc<Vec<Size<Pixels>>>, \|view, range, window, cx\| -> Vec<_>).track_scroll(&VirtualListScrollHandle)` |
| `input::{Input, InputState, InputEvent}` (`input`) | U2, U5, U6 | ví dụ 3. State: `.placeholder`, `.default_value`, `.masked(true)`, `.validate(\|s, _\| bool)`; `Input`: `.prefix`, `.suffix`, `.mask_toggle()`, `.disabled`, `.appearance(false)` (tắt khung để tự vẽ); `set_value(v, window, cx)` |
| `input::{Textarea, TextareaState}` (`textarea`) | U6 | `TextareaState::new(window, cx).rows(n)`, `.auto_grow(min, max)`; `Textarea::new(&state).h(px)` |
| `input::{NumberInput, NumberInputEvent, StepAction}` (`number-input`) | U6 | `InputState` thêm `.step(f64).min(..).max(..)`; `NumberInput::new(&state).stepper(bool).appearance(false)`; tự kẹp biên khi rời ô |
| `input::{OtpInput, OtpState, OtpEvent}` (`otp-input`) | U6 | `OtpState::new(len, window, cx).masked(bool)`; `OtpInput::new(&state).groups(n).with_size(px)`; giữ `Subscription` trong struct |
| `color_picker::{ColorPicker, ColorPickerState, ColorPickerEvent}` (`color-picker`) | U6 | `ColorPickerState::new(window, cx).default_value(Hsla)`; `ColorPicker::new(&state).featured_colors(Vec<Hsla>)`; `Change(Option<Hsla>)` |
| `checkbox::Checkbox` (`checkbox`) | U5 | `Checkbox::new(id).label(..).checked(b).indeterminate(b).disabled(b).on_change(\|&bool, window, cx\|)` |
| `switch::Switch` (`switch`) | U5 | `Switch::new(id).checked(b).label(..).color(..).disabled(b).on_change(..)`; cỡ dựng sẵn 36x20 và 28x16 |
| `progress::Progress` (`progress`) | U5 | `Progress::new(id).value(0.0..=100.0).loading(bool).color(..).h(px)` |
| `select::{Select, SelectState, SelectEvent}` (`select`) | U5 | `SelectState::new(items, Option<IndexPath>, window, cx)`; `Select::new(&state).placeholder(..).appearance(false).menu_max_h(..)`; `SelectEvent::Confirm(Option<Value>)` |
| `combobox::{Combobox, ComboboxState, ComboboxEvent}` (`combobox`) | U6 | `ComboboxState::new(items, Vec<IndexPath>, window, cx).searchable(true)`; `Combobox::new(&state).render_trigger(\|ctx, _, cx\|).check_icon(..).footer(..)`; `Change(Vec<Value>)`, `Confirm(Vec<Value>)` |
| `WindowExt`, `dialog` (`dialog`) | U6 | `window.open_dialog(cx, \|dialog, _, _\| dialog.title(..).child(..).footer(..).w(px).close_button(b).overlay_closable(b))`, `window.close_dialog(cx)`. Closure chạy lại nhiều lần: tạo entity trước khi mở |
| `notification::{Notification, NotificationType}` (`notification`) | U6 | `window.push_notification(Notification::new().title(..).message(..).with_type(NotificationType::Success).autohide(b).timeout(Some(d)).placement(Anchor::TopCenter), cx)` |
| `table::{DataTable, TableState, TableDelegate, Column}` (`data-table`) | không dùng | U8 tự vẽ (U8 bước 4): không ghim được ô đang sửa, không chọn ô rời, không sửa ô |
| `menu::{ContextMenuExt, PopupMenuItem}` (`menu`) | U8, U9 | `.id("x").context_menu(\|menu, window, cx\| menu.item(PopupMenuItem::new("Copy").on_click(..)).separator())`; import từ `gpui_kit::component::menu` |

```rust
// 3
let input = cx.new(|cx| InputState::new(window, cx).placeholder(text));
let sub = cx.subscribe_in(&input, window, |view, state, event, window, cx| {
    if let InputEvent::Change = event { view.set_query(state.read(cx).value(), cx); }
});
Input::new(&input).prefix(Icon::new(IconName::Search)).appearance(false)
```
