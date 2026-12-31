//! `DataGrid` theo `frontend/src/components/display/dataGrid/`. Nơi dùng giữ dữ liệu, lưới chỉ báo callback.

use std::collections::HashMap;
use std::ops::Range;
use std::rc::Rc;

use gpui_kit::assets::IconName;
use gpui_kit::component::input::{
    Enter, Escape, IndentInline, Input, InputEvent, InputState, OutdentInline,
};
use gpui_kit::component::menu::{ContextMenuExt, PopupMenu, PopupMenuItem, ShowContextMenu};
use gpui_kit::component::scroll::ScrollableElement;
use gpui_kit::component::tooltip::Tooltip;
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, AppContext, ClipboardItem, Context, Corners, CursorStyle, DismissEvent,
    DispatchPhase, Div, Entity, FocusHandle, Focusable, Font, FontWeight, Hsla, InteractiveElement,
    IntoElement, KeyDownEvent, MouseButton, MouseDownEvent, MouseMoveEvent, MouseUpEvent,
    ParentElement, Pixels, Point, Render, ScrollEvent, ScrollHandle, SharedString, Size, Stateful,
    StatefulInteractiveElement, Styled, Subscription, TextRun, WeakEntity, Window, canvas, div,
    point, px, transparent_black,
};

use super::edit::{EditAction, GridEdit, GridPicker, key_action, should_save};
use super::rows::GridRows;
use super::selection::{Arrow, Cell, GridSelection, SelKind, to_tsv};
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::glass::layer;
use crate::gc::{ComponentStyle, ControlSize, TOOLTIP_DELAY, VisualState};
use crate::theme::glass::{self, Surface};
use crate::theme::{AppTheme, rem, tokens};

/// Độ rộng cột tính bằng px ở cỡ medium, như bản React.
const COLUMN_WIDTH: f32 = 160.0;
const MIN_COLUMN_WIDTH: f32 = 48.0;
const MAX_AUTO_WIDTH: f32 = 600.0;
/// Đệm hai bên ô và viền phải.
const CELL_EXTRA: f32 = 17.0;
const END_THRESHOLD: usize = 10;
const MAX_CELL_CHARS: usize = 200;
const MAX_TITLE_CHARS: usize = 1000;
const MAX_SCROLL_STEP: f32 = 40.0;
const ROW_OVERSCAN: usize = 5;
const COLUMN_OVERSCAN: usize = 2;

pub type Handler<A> = Rc<dyn Fn(A, &mut Window, &mut App)>;

pub struct GridLabels {
    pub null: SharedString,
    pub copy: SharedString,
    pub copy_with_headers: SharedString,
}

pub struct GridEditLabels {
    pub set_null: SharedString,
    pub delete_rows: SharedString,
    pub restore_rows: SharedString,
}

/// Hàng tính theo vị trí trên lưới: hàng mới đứng trước, hàng đã tải theo sau.
#[derive(Clone)]
pub struct GridData {
    pub columns: Rc<Vec<String>>,
    pub rows: Rc<GridRows>,
    pub has_more: bool,
    pub loading: bool,
    pub edit: Option<Rc<GridEdit>>,
}

impl GridData {
    fn new_count(&self) -> usize {
        self.edit.as_ref().map_or(0, |edit| edit.new_rows.len())
    }

    fn count(&self) -> usize {
        self.new_count() + self.rows.len()
    }

    fn value(&self, row: usize, col: usize) -> Option<&str> {
        let Some(loaded) = row.checked_sub(self.new_count()) else {
            return self.edit.as_ref()?.new_rows[row].get(col)?.as_deref();
        };
        let edited = self
            .edit
            .as_ref()
            .and_then(|edit| edit.edited.get(&loaded)?.get(&col));
        match edited {
            Some(value) => value.as_deref(),
            None => self.rows.get(loaded, col),
        }
    }

    /// Màu trạng thái của hàng và của riêng ô (ô đã sửa).
    fn marks(&self, row: usize, col: usize, p: &tokens::Palette) -> Marks {
        let mut marks = Marks::default();
        let Some(edit) = &self.edit else {
            return marks;
        };
        let Some(loaded) = row.checked_sub(edit.new_rows.len()) else {
            marks.row = Some(p.row_new);
            return marks;
        };
        let edited = edit.edited.get(&loaded);
        // Ô đã sửa vẫn được tô khi hàng bị đánh dấu xoá.
        marks.cell = edited.is_some_and(|cells| cells.contains_key(&col));
        if edit.deleted.contains(&loaded) {
            marks.row = Some(p.red);
            marks.deleted = true;
        } else if edited.is_some() {
            marks.row = Some(p.row_edited);
        }
        marks
    }

    /// Mọi hàng đều đã tải và đang bị xoá.
    fn all_deleted(&self, rows: &[usize]) -> bool {
        let Some(edit) = &self.edit else {
            return false;
        };
        !rows.is_empty() && rows.iter().all(|row| !edit.can_edit(*row))
    }
}

#[derive(Default)]
struct Marks {
    row: Option<Hsla>,
    cell: bool,
    deleted: bool,
}

/// Có đủ `edit_hooks` và `data.edit` thì sửa được.
pub struct GridEditHooks {
    pub labels: GridEditLabels,
    pub on_set_cell: Handler<(usize, usize, Option<String>)>,
    pub on_set_cells: Handler<(Vec<usize>, Vec<usize>, Option<String>)>,
    pub on_toggle_delete_rows: Handler<Vec<usize>>,
    pub on_selection_change: Handler<Vec<usize>>,
    pub picker: Option<GridPicker>,
}

/// Các mục trong khung cộng `overscan` mỗi phía, luôn nằm trong `0..count`.
pub fn visible_range(
    offset: f32,
    viewport: f32,
    item: f32,
    count: usize,
    overscan: usize,
) -> Range<usize> {
    let offset = offset.max(0.0);
    let first = (offset / item).floor() as usize;
    let end = ((offset + viewport) / item).ceil() as usize;
    first.saturating_sub(overscan).min(count)..(end + overscan).min(count)
}

/// Độ rộng cột (px ở cỡ medium) vừa với chữ rộng `measured` px ở tỷ lệ `scale`.
pub fn fit_width(measured: f32, scale: f32) -> f32 {
    ((measured / scale).ceil() + CELL_EXTRA).clamp(MIN_COLUMN_WIDTH, MAX_AUTO_WIDTH)
}

/// Cắt theo ký tự, để một giá trị rất dài không làm chậm khung hình.
pub fn clip(text: &str, chars: usize) -> &str {
    text.char_indices()
        .nth(chars)
        .map_or(text, |(end, _)| &text[..end])
}

/// Style của ô dữ liệu thường; `border` là viền phải, ô con trỏ (`focused`) là khung trong.
pub fn style(state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    let (border, border_width) = if state.focused {
        (p.accent, 2.0)
    } else {
        (p.grid_major, 1.0)
    };
    ComponentStyle {
        bg: if state.selected {
            tokens::fade(p.accent, 0.12)
        } else {
            transparent_black()
        },
        fg: p.ink,
        border,
        border_width,
        height: rem(theme.size, 2.0),
        radius: 0.0,
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: rem(theme.size, 0.5),
        opacity: 1.0,
    }
}

/// Chỉ xét hàng đã tải, vì trang sau có thể ít hàng hơn cỡ trang.
pub fn should_load_more(
    last_index: usize,
    new_count: usize,
    loaded: usize,
    has_more: bool,
    loading: bool,
    requested_at: Option<usize>,
) -> bool {
    has_more
        && !loading
        && requested_at != Some(loaded)
        && last_index + END_THRESHOLD + 1 >= new_count + loaded
}

/// Tốc độ tự cuộn khi con trỏ ở `at`, ngoài khoảng `low..high`.
fn scroll_step(at: f32, low: f32, high: f32) -> f32 {
    if at < low {
        -((low - at) / 4.0).ceil().min(MAX_SCROLL_STEP)
    } else if at > high {
        ((at - high) / 4.0).ceil().min(MAX_SCROLL_STEP)
    } else {
        0.0
    }
}

/// Vị trí cuộn để đoạn `start..start + len` nằm trong khung.
fn reveal(offset: f32, viewport: f32, start: f32, len: f32) -> f32 {
    if start < offset {
        start
    } else {
        offset.max(start + len - viewport).min(start)
    }
}

struct Editing {
    cell: Cell,
    base: Option<String>,
    typed: bool,
}

#[derive(Clone, Copy)]
enum Drag {
    Select,
    Resize {
        col: usize,
        start_x: f32,
        start_width: f32,
    },
}

/// Phần lưới phải dựng trong khung hình này, tính bằng px của cỡ hiện tại.
struct Frame {
    theme: AppTheme,
    rows: Vec<usize>,
    /// (cột, mép trái, độ rộng).
    cols: Vec<(usize, f32, f32)>,
    scroll: Point<f32>,
    total: Size<f32>,
    row_height: f32,
    index_width: f32,
    /// Nền đục của header và cột số thứ tự.
    chrome: Hsla,
}

pub struct DataGrid {
    data: GridData,
    labels: GridLabels,
    on_end_reached: Option<Handler<()>>,
    hooks: Option<GridEditHooks>,
    selection: GridSelection,
    /// px ở cỡ medium.
    widths: Vec<f32>,
    scroll: ScrollHandle,
    focus: FocusHandle,
    editor: Entity<InputState>,
    editing: Option<Editing>,
    drag: Option<Drag>,
    pointer: Point<Pixels>,
    viewport: Size<Pixels>,
    font: Font,
    requested_at: Option<usize>,
    reported: Vec<usize>,
    /// Lần bấm chuột phải cuối rơi vào một ô.
    menu_on_cell: bool,
    menu: Option<WeakEntity<PopupMenu>>,
    _subscription: Subscription,
}

impl DataGrid {
    pub fn new(
        data: GridData,
        labels: GridLabels,
        on_end_reached: Option<Handler<()>>,
        edit_hooks: Option<GridEditHooks>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let editor = cx.new(|cx| InputState::new(window, cx));
        let subscription = cx.subscribe_in(&editor, window, Self::on_editor_event);
        Self {
            selection: GridSelection::new(data.count(), data.columns.len()),
            widths: vec![COLUMN_WIDTH; data.columns.len()],
            data,
            labels,
            on_end_reached,
            hooks: edit_hooks,
            scroll: ScrollHandle::new(),
            focus: cx.focus_handle().tab_stop(true),
            editor,
            editing: None,
            drag: None,
            pointer: Point::default(),
            viewport: Size::default(),
            font: window.text_style().font(),
            requested_at: None,
            reported: Vec::new(),
            menu_on_cell: false,
            menu: None,
            _subscription: subscription,
        }
    }

    pub fn set_data(&mut self, data: GridData, window: &mut Window, cx: &mut Context<Self>) {
        let (before, after) = (self.data.new_count(), data.new_count());
        if let Some(editing) = &mut self.editing
            && after != before
        {
            if after > before {
                // Hàng mới chèn lên đầu nên hàng đang sửa lùi xuống.
                editing.cell.row += after - before;
                self.close_edit(true, window, cx);
            } else {
                self.editing = None;
                self.focus.focus(window, cx);
            }
        }
        if data.columns != self.data.columns {
            self.widths = vec![COLUMN_WIDTH; data.columns.len()];
        }
        self.data = data;
        let (count, cols) = (self.data.count(), self.data.columns.len());
        if after == before {
            self.selection.set_count(count, cols);
        } else {
            self.selection = GridSelection::new(count, cols);
        }
        let gone = |editing: &Editing| editing.cell.row >= count || editing.cell.col >= cols;
        if self.editing.as_ref().is_some_and(gone) {
            self.editing = None;
        }
        if after > before {
            self.scroll.set_offset(Point::default());
            self.start_edit(Cell { row: 0, col: 0 }, None, window, cx);
        }
        self.report_selection(window, cx);
        cx.notify();
    }

    /// Mọi cột vừa với tiêu đề và giá trị đã tải.
    pub fn fit_columns(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let mut chars = HashMap::new();
        for col in 0..self.widths.len() {
            self.widths[col] = self.measure_column(col, &mut chars, window, cx);
        }
        cx.notify();
    }

    /// Mở menu chuột phải trên ô đầu, không cần chuột (`--open grid_menu`).
    pub fn open_menu(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.menu_on_cell = self.selection.context(Some(Cell { row: 0, col: 0 }));
        self.focus.focus(window, cx);
        window.dispatch_action(Box::new(ShowContextMenu), cx);
        cx.notify();
    }

    /// Cộng độ rộng từng ký tự đã đo thay vì đo từng giá trị.
    fn measure_column(
        &self,
        col: usize,
        chars: &mut HashMap<char, f32>,
        window: &mut Window,
        cx: &App,
    ) -> f32 {
        let size = cx.global::<AppTheme>().size;
        let scale = rem(size, 1.0) / 16.0;
        let font_size = px(tokens::font_sizes(size).sm);
        let text_width = |window: &mut Window, text: SharedString, font: Font| {
            let run = TextRun {
                len: text.len(),
                font,
                color: transparent_black(),
                background_color: None,
                underline: None,
                strikethrough: None,
            };
            let line = window
                .text_system()
                .shape_line(text, font_size, &[run], None);
            f32::from(line.width)
        };
        let bold = Font {
            weight: FontWeight::SEMIBOLD,
            ..self.font.clone()
        };
        let header = self.data.columns[col].replace('\n', " ");
        let mut widest = text_width(window, header.into(), bold);
        let cap = (MAX_AUTO_WIDTH - CELL_EXTRA) * scale;
        for row in 0..self.data.count() {
            if widest >= cap {
                break;
            }
            let value = self.data.value(row, col).unwrap_or_default();
            let mut width = 0.0;
            for c in clip(value, MAX_CELL_CHARS).chars() {
                width += *chars.entry(c).or_insert_with(|| {
                    let c = if c == '\n' { ' ' } else { c };
                    text_width(window, c.to_string().into(), self.font.clone())
                });
            }
            widest = widest.max(width);
        }
        fit_width(widest, scale)
    }

    fn editable(&self) -> bool {
        self.hooks.is_some() && self.data.edit.is_some()
    }

    fn report_selection(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let rows = self.selection.selected_rows();
        if rows == self.reported {
            return;
        }
        self.reported.clone_from(&rows);
        if let Some(hooks) = &self.hooks {
            emit(&hooks.on_selection_change, rows, window, cx);
        }
    }

    fn changed(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.report_selection(window, cx);
        cx.notify();
    }

    fn start_edit(
        &mut self,
        cell: Cell,
        typed: Option<String>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let allowed = self.editable()
            && cell.row < self.data.count()
            && cell.col < self.data.columns.len()
            && self
                .data
                .edit
                .as_ref()
                .is_some_and(|edit| edit.can_edit(cell.row));
        if !allowed {
            return;
        }
        let base = self.data.value(cell.row, cell.col).map(str::to_owned);
        let text = typed.clone().or_else(|| base.clone()).unwrap_or_default();
        self.editor.update(cx, |editor, cx| {
            let end = text.len();
            editor.set_value(text, window, cx);
            editor.set_selected_range(end..end, cx);
            editor.focus(window, cx);
        });
        self.editing = Some(Editing {
            cell,
            base,
            typed: typed.is_some(),
        });
        self.selection.click(cell, false, false);
        self.changed(window, cx);
    }

    /// Đóng ô sửa rồi trả focus về lưới.
    fn close_edit(&mut self, save: bool, window: &mut Window, cx: &mut Context<Self>) {
        let Some(editing) = self.editing.take() else {
            return;
        };
        let text = self.editor.read(cx).value();
        if let Some(hooks) = &self.hooks
            && save
            && should_save(editing.base.as_deref(), &text, editing.typed)
        {
            let Cell { row, col } = editing.cell;
            let change = (row, col, Some(text.to_string()));
            emit(&hooks.on_set_cell, change, window, cx);
        }
        if self.editor.focus_handle(cx).is_focused(window) {
            self.focus.focus(window, cx);
        }
        cx.notify();
    }

    fn on_editor_event(
        &mut self,
        editor: &Entity<InputState>,
        event: &InputEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        match event {
            InputEvent::Change => {
                if let Some(editing) = &mut self.editing {
                    editing.typed = true;
                }
            }
            // Blur cũ của ô trước tới muộn khi ô mới đã có focus.
            InputEvent::Blur if !editor.focus_handle(cx).is_focused(window) => {
                self.close_edit(true, window, cx);
            }
            _ => {}
        }
    }

    fn editor_key(&mut self, key: &str, shift: bool, window: &mut Window, cx: &mut Context<Self>) {
        let Some(action) = key_action(key, false, shift, true) else {
            return;
        };
        let Some(from) = self.editing.as_ref().map(|editing| editing.cell) else {
            return;
        };
        cx.stop_propagation();
        self.close_edit(action != EditAction::Cancel, window, cx);
        self.focus.focus(window, cx);
        if let EditAction::CommitMove(step) = action {
            let cols = self.data.columns.len();
            let last = (self.data.count() * cols).saturating_sub(1);
            let next = (from.row * cols + from.col)
                .saturating_add_signed(step as isize)
                .min(last);
            let cell = Cell {
                row: next / cols,
                col: next % cols,
            };
            self.selection.click(cell, false, false);
            self.scroll_to(cell, cx);
            self.changed(window, cx);
        }
    }

    fn fill(&mut self, value: Option<&str>, window: &mut Window, cx: &mut Context<Self>) {
        let (rows, cols) = self.selection.target();
        if let Some(hooks) = &self.hooks
            && !rows.is_empty()
        {
            let change = (rows, cols, value.map(str::to_owned));
            emit(&hooks.on_set_cells, change, window, cx);
        }
    }

    fn copy(&self, with_headers: bool, cx: &mut App) {
        let (rows, cols) = self.selection.target();
        if cols.is_empty() {
            return;
        }
        let columns: Vec<String> = cols
            .iter()
            .map(|col| self.data.columns[*col].clone())
            .collect();
        let values: Vec<Vec<Option<String>>> = rows
            .iter()
            .map(|row| {
                cols.iter()
                    .map(|col| self.data.value(*row, *col).map(str::to_owned))
                    .collect()
            })
            .collect();
        let text = to_tsv(&columns, &values, with_headers);
        cx.write_to_clipboard(ClipboardItem::new_string(text));
    }

    fn on_key(&mut self, event: &KeyDownEvent, window: &mut Window, cx: &mut Context<Self>) {
        if !self.focus.is_focused(window) || self.data.count() == 0 {
            return;
        }
        let key = &event.keystroke;
        let modifiers = key.modifiers;
        let command = modifiers.control || modifiers.platform;
        let arrow = match key.key.as_str() {
            "left" => Some(Arrow::Left),
            "right" => Some(Arrow::Right),
            "up" => Some(Arrow::Up),
            "down" => Some(Arrow::Down),
            _ => None,
        };
        if let Some(arrow) = arrow {
            cx.stop_propagation();
            self.selection.key(arrow, modifiers.shift);
            if let Some(cursor) = self.selection.cursor() {
                self.scroll_to(cursor, cx);
            }
            self.changed(window, cx);
        } else if command && key.key == "c" && self.selection.cursor().is_some() {
            cx.stop_propagation();
            self.copy(false, cx);
        } else if self.editable() {
            let modifier = command || modifiers.alt;
            // Chữ gõ ra (kể cả dấu cách) nằm ở `key_char`; `key` là tên phím.
            let typed = key.key_char.as_deref().filter(|text| {
                !modifier && text.chars().count() == 1 && !text.chars().any(char::is_control)
            });
            let name = typed.unwrap_or(&key.key);
            let action = key_action(name, modifier, modifiers.shift, false);
            if modifiers.alt && action == Some(EditAction::SetNull) {
                return;
            }
            self.grid_action(action, window, cx);
        }
    }

    fn grid_action(
        &mut self,
        action: Option<EditAction>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        match action {
            Some(EditAction::Open(typed)) => {
                if let Some(cursor) = self.selection.cursor() {
                    self.scroll_to(cursor, cx);
                    self.start_edit(cursor, typed, window, cx);
                }
            }
            Some(EditAction::SetNull) => self.fill(None, window, cx),
            Some(EditAction::SetEmpty) => self.fill(Some(""), window, cx),
            _ => return,
        }
        cx.stop_propagation();
    }

    /// Mép trái từng cột và tổng độ rộng, px ở cỡ hiện tại.
    fn column_spans(&self, theme: &AppTheme) -> (Vec<(usize, f32, f32)>, f32) {
        let mut left = 0.0;
        let spans = self.widths.iter().enumerate().map(|(col, width)| {
            let width = rem(theme.size, width / 16.0).round();
            left += width;
            (col, left - width, width)
        });
        let spans = spans.collect();
        (spans, left)
    }

    fn frame(&self, theme: AppTheme) -> Frame {
        let row_height = style(VisualState::default(), &theme).height;
        let (spans, width) = self.column_spans(&theme);
        let count = self.data.count();
        let total = Size {
            width,
            height: row_height * count as f32,
        };
        let view = self.viewport.map(f32::from);
        let offset = self.scroll.offset();
        let scroll = point(
            (-f32::from(offset.x)).clamp(0.0, (total.width - view.width).max(0.0)),
            (-f32::from(offset.y)).clamp(0.0, (total.height - view.height).max(0.0)),
        );
        let mut rows: Vec<usize> =
            visible_range(scroll.y, view.height, row_height, count, ROW_OVERSCAN).collect();
        let first = spans.partition_point(|(_, left, width)| left + width <= scroll.x);
        let end = spans.partition_point(|(_, left, _)| *left < scroll.x + view.width);
        let shown = first.saturating_sub(COLUMN_OVERSCAN)..(end + COLUMN_OVERSCAN).min(spans.len());
        let mut cols: Vec<_> = spans[shown.clone()].to_vec();
        // Ô đang sửa luôn được dựng để giữ focus khi cuộn khuất.
        if let Some(Editing { cell, .. }) = &self.editing {
            if !rows.contains(&cell.row) {
                rows.push(cell.row);
            }
            if !shown.contains(&cell.col) {
                cols.push(spans[cell.col]);
            }
        }
        Frame {
            theme,
            rows,
            cols,
            scroll,
            total,
            row_height,
            index_width: rem(theme.size, 3.5),
            chrome: tokens::palette(theme.mode).chrome,
        }
    }

    fn scroll_to(&self, cell: Cell, cx: &App) {
        let theme = *cx.global::<AppTheme>();
        let row_height = style(VisualState::default(), &theme).height;
        let (spans, _) = self.column_spans(&theme);
        let Some((_, left, width)) = spans.get(cell.col).copied() else {
            return;
        };
        let view = self.viewport.map(f32::from);
        let offset = self.scroll.offset();
        let x = reveal(-f32::from(offset.x), view.width, left, width);
        let top = row_height * cell.row as f32;
        let y = reveal(-f32::from(offset.y), view.height, top, row_height);
        self.scroll.set_offset(point(px(-x), px(-y)));
    }

    fn scroll_by(&self, x: f32, y: f32) {
        let max = self.scroll.max_offset();
        let offset = self.scroll.offset();
        self.scroll.set_offset(point(
            (offset.x - px(x)).clamp(-max.x, px(0.0)),
            (offset.y - px(y)).clamp(-max.y, px(0.0)),
        ));
    }

    /// Ô dưới con trỏ khi đang kéo chọn; con trỏ ngoài thân thì lấy ô ở mép.
    fn hit(&self, at: Point<Pixels>, cx: &App) -> Option<Cell> {
        let theme = *cx.global::<AppTheme>();
        let body = self.scroll.bounds();
        let inside = |at: Pixels, low: Pixels, high: Pixels| {
            f32::from(at.clamp(low + px(1.0), high - px(1.0).min(high - low)) - low)
        };
        let offset = self.scroll.offset();
        let x = inside(at.x, body.left(), body.right()) - f32::from(offset.x);
        let y = inside(at.y, body.top(), body.bottom()) - f32::from(offset.y);
        let row_height = style(VisualState::default(), &theme).height;
        let (spans, _) = self.column_spans(&theme);
        let col = spans.partition_point(|(_, left, width)| left + width <= x);
        let row = (y / row_height).max(0.0) as usize;
        Some(Cell {
            row: row.min(self.data.count().checked_sub(1)?),
            col: col.min(spans.len().checked_sub(1)?),
        })
    }

    fn drag_select(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(cell) = self.hit(self.pointer, cx) else {
            return;
        };
        if self.selection.cursor() != Some(cell) {
            self.selection.drag_to(cell);
            self.changed(window, cx);
        }
    }

    /// Một khung hình kéo chọn: con trỏ ra ngoài thân thì cuộn theo.
    fn drag_tick(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if !matches!(self.drag, Some(Drag::Select)) {
            return;
        }
        let body = self.scroll.bounds();
        let (x, y) = (f32::from(self.pointer.x), f32::from(self.pointer.y));
        let step_x = scroll_step(x, body.left().into(), body.right().into());
        let step_y = scroll_step(y, body.top().into(), body.bottom().into());
        let before = self.scroll.offset();
        self.scroll_by(step_x, step_y);
        if self.scroll.offset() != before {
            self.drag_select(window, cx);
            cx.notify();
        }
    }

    fn pointer_moved(
        &mut self,
        event: &MouseMoveEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        if event.pressed_button != Some(MouseButton::Left) {
            self.drag = None;
            return;
        }
        self.pointer = event.position;
        match self.drag {
            Some(Drag::Select) => self.drag_select(window, cx),
            Some(Drag::Resize {
                col,
                start_x,
                start_width,
            }) => {
                let scale = rem(cx.global::<AppTheme>().size, 1.0) / 16.0;
                let moved = (f32::from(event.position.x) - start_x) / scale;
                if let Some(width) = self.widths.get_mut(col) {
                    *width = (start_width + moved).max(MIN_COLUMN_WIDTH);
                    cx.notify();
                }
            }
            None => {}
        }
    }

    fn press_cell(
        &mut self,
        cell: Cell,
        event: &MouseDownEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        if self.editing.is_some() {
            self.close_edit(true, window, cx);
        }
        self.focus.focus(window, cx);
        if event.button == MouseButton::Right {
            self.menu_on_cell = self.selection.context(Some(cell));
        } else if event.click_count == 2 {
            self.start_edit(cell, None, window, cx);
            // Không để lưới lấy lại focus của ô sửa vừa mở.
            window.prevent_default();
        } else {
            let modifiers = event.modifiers;
            self.selection.click(
                cell,
                modifiers.shift,
                modifiers.control || modifiers.platform,
            );
            self.drag = Some(Drag::Select);
            self.pointer = event.position;
        }
        self.changed(window, cx);
    }

    fn press_resizer(
        &mut self,
        col: usize,
        event: &MouseDownEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        cx.stop_propagation();
        if event.click_count == 2 {
            self.drag = None;
            let mut chars = HashMap::new();
            self.widths[col] = self.measure_column(col, &mut chars, window, cx);
        } else {
            self.drag = Some(Drag::Resize {
                col,
                start_x: event.position.x.into(),
                start_width: self.widths[col],
            });
        }
        cx.notify();
    }

    fn header(&self, frame: &Frame, cx: &mut Context<Self>) -> Div {
        let theme = frame.theme;
        let p = tokens::palette(theme.mode);
        let cells = frame.cols.iter().map(|&(col, left, width)| {
            let selected = self.selection.kind() == Some(SelKind::Col)
                && self.selection.contains(Cell { row: 0, col });
            let name = self.data.columns[col].clone();
            let title = SharedString::from(clip(&name, MAX_TITLE_CHARS).to_owned());
            let base = style(VisualState::default(), &theme);
            div()
                .id(("header", col))
                .absolute()
                .top_0()
                .left(px(left - frame.scroll.x))
                .w(px(width))
                .h_full()
                .border_r_1()
                .border_color(base.border)
                .when(selected, |this| {
                    this.bg(tokens::mix(p.accent, p.chrome, 0.12))
                })
                .child(text_box(clip(&name, MAX_CELL_CHARS), &base))
                .tooltip(move |window, cx| Tooltip::new(title.clone()).build(window, cx))
                .tooltip_show_delay(TOOLTIP_DELAY)
                .on_mouse_down(
                    MouseButton::Left,
                    cx.listener(move |grid, event: &MouseDownEvent, window, cx| {
                        let modifiers = event.modifiers;
                        grid.selection.select_col(
                            col,
                            modifiers.shift,
                            modifiers.control || modifiers.platform,
                        );
                        grid.changed(window, cx);
                    }),
                )
                .child(self.resizer(col, &theme, cx))
        });
        div()
            .absolute()
            .top_0()
            .left(px(frame.index_width))
            .right_0()
            .h(px(frame.row_height))
            .overflow_hidden()
            .bg(frame.chrome)
            .border_b_1()
            .border_color(p.grid)
            .font_weight(FontWeight::SEMIBOLD)
            .children(cells)
            .on_scroll(cx.listener(Self::on_wheel_outside))
    }

    fn resizer(&self, col: usize, theme: &AppTheme, cx: &mut Context<Self>) -> Stateful<Div> {
        let line = tokens::palette(theme.mode).line;
        div()
            .id(("resizer", col))
            .absolute()
            .top_0()
            .right_0()
            .w(px(rem(theme.size, 0.5)))
            .h_full()
            .occlude()
            .cursor(CursorStyle::ResizeColumn)
            .hover(|this| this.bg(line))
            .on_mouse_down(
                MouseButton::Left,
                cx.listener(move |grid, event, window, cx| {
                    grid.press_resizer(col, event, window, cx);
                }),
            )
    }

    fn on_wheel_outside(
        &mut self,
        event: &ScrollEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let delta = event.delta.pixel_delta(window.line_height());
        self.scroll_by(-f32::from(delta.x), -f32::from(delta.y));
        cx.notify();
    }

    fn index_column(&self, frame: &Frame, cx: &mut Context<Self>) -> Div {
        let theme = frame.theme;
        let p = tokens::palette(theme.mode);
        let rows = frame.rows.iter().map(|&row| {
            let marks = self.data.marks(row, 0, &p);
            let mark = marks.row;
            let base = style(VisualState::default(), &theme);
            div()
                .id(("index", row))
                .absolute()
                .left_0()
                .top(px(row as f32 * frame.row_height - frame.scroll.y))
                .w_full()
                .h(px(frame.row_height))
                .flex()
                .items_center()
                .justify_end()
                .px(px(base.padding_x))
                .border_b_1()
                .border_color(p.grid)
                .text_color(p.muted)
                .when(marks.deleted, |this| this.line_through())
                .child((row + 1).to_string())
                .when_some(mark, |this, color| {
                    let bar = div().absolute().top_0().left_0().h_full();
                    this.child(bar.w(px(rem(theme.size, 0.1875))).bg(color))
                })
                .on_mouse_down(
                    MouseButton::Left,
                    cx.listener(move |grid, event: &MouseDownEvent, window, cx| {
                        let modifiers = event.modifiers;
                        grid.selection.select_row(
                            row,
                            modifiers.shift,
                            modifiers.control || modifiers.platform,
                        );
                        grid.changed(window, cx);
                    }),
                )
        });
        div()
            .absolute()
            .top(px(frame.row_height))
            .left_0()
            .bottom_0()
            .w(px(frame.index_width))
            .overflow_hidden()
            .bg(frame.chrome)
            .border_r_1()
            .border_color(p.grid_major)
            .children(rows)
            .on_scroll(cx.listener(Self::on_wheel_outside))
    }

    fn corner(&self, frame: &Frame) -> Div {
        let p = tokens::palette(frame.theme.mode);
        div()
            .absolute()
            .top_0()
            .left_0()
            .w(px(frame.index_width))
            .h(px(frame.row_height))
            .bg(frame.chrome)
            .border_r_1()
            .border_b_1()
            .border_color(p.grid_major)
    }

    fn body(&self, frame: &Frame, cx: &mut Context<Self>) -> Div {
        let p = tokens::palette(frame.theme.mode);
        let rows = frame.rows.iter().map(|&row| {
            let cells = frame.cols.iter().map(|&(col, left, width)| {
                let cell = Cell { row, col };
                let slot = div()
                    .absolute()
                    .top_0()
                    .left(px(left))
                    .w(px(width))
                    .h_full();
                let editing = self.editing.as_ref().is_some_and(|e| e.cell == cell);
                if editing {
                    self.editor_cell(slot, cell, &frame.theme, cx)
                } else {
                    self.data_cell(slot, cell, &frame.theme, cx)
                }
            });
            div()
                .absolute()
                .left_0()
                .top(px(row as f32 * frame.row_height))
                .w(px(frame.total.width))
                .h(px(frame.row_height))
                .border_b_1()
                .border_color(p.grid)
                .children(cells)
        });
        let content = div()
            .relative()
            .w(px(frame.total.width))
            .h(px(frame.total.height))
            .children(rows);
        div()
            .absolute()
            .top(px(frame.row_height))
            .left(px(frame.index_width))
            .right_0()
            .bottom_0()
            .child(
                div()
                    .id("body")
                    .size_full()
                    .overflow_scroll()
                    .track_scroll(&self.scroll)
                    .child(content),
            )
            .vertical_scrollbar(&self.scroll)
            .horizontal_scrollbar(&self.scroll)
    }

    fn data_cell(
        &self,
        slot: Div,
        cell: Cell,
        theme: &AppTheme,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let p = tokens::palette(theme.mode);
        let kind = self.selection.kind();
        let state = VisualState {
            selected: self.selection.contains(cell),
            focused: kind == Some(SelKind::Cell) && self.selection.cursor() == Some(cell),
            ..VisualState::default()
        };
        let base = style(VisualState::default(), theme);
        let look = style(state, theme);
        let marks = self.data.marks(cell.row, cell.col, &p);
        let tint = marks.row.map(|color| {
            if marks.cell {
                tokens::fade(p.row_edited, 0.3)
            } else {
                tokens::fade(color, 0.14)
            }
        });
        let bg = match tint {
            Some(tint) if state.selected => tokens::mix(p.accent, tint, 0.12),
            Some(tint) => tint,
            None => look.bg,
        };
        let value = self.data.value(cell.row, cell.col);
        let text = match value {
            Some(value) => text_box(clip(value, MAX_CELL_CHARS), &base),
            None => text_box(&self.labels.null, &base)
                .italic()
                .text_color(p.muted),
        };
        let index = cell.row * self.data.columns.len() + cell.col;
        slot.id(("cell", index))
            .bg(bg)
            .border_r_1()
            .border_color(base.border)
            .child(text.when(marks.deleted, |this| {
                // NULL giữ màu mờ, chỉ thêm gạch ngang.
                this.line_through()
                    .when(value.is_some(), |this| this.text_color(p.danger))
            }))
            .when(state.focused, |this| {
                let frame = div().absolute().top_0().left_0().size_full();
                this.child(frame.border_2().border_color(look.border))
            })
            // Tooltip của ô dưới con trỏ sẽ đè lên menu chuột phải vừa mở.
            .when(value.is_some() && !self.menu_on_cell, |this| {
                let (data, row, col) = (self.data.clone(), cell.row, cell.col);
                this.tooltip(move |window, cx| {
                    let value = data.value(row, col).unwrap_or_default();
                    let title = SharedString::from(clip(value, MAX_TITLE_CHARS).to_owned());
                    Tooltip::new(title).build(window, cx)
                })
                .tooltip_show_delay(TOOLTIP_DELAY)
            })
            .on_mouse_down(
                MouseButton::Left,
                cx.listener(move |grid, event, window, cx| {
                    grid.press_cell(cell, event, window, cx);
                }),
            )
            .on_mouse_down(
                MouseButton::Right,
                cx.listener(move |grid, event, window, cx| {
                    grid.press_cell(cell, event, window, cx);
                }),
            )
            .into_any_element()
    }

    fn editor_cell(
        &self,
        slot: Div,
        cell: Cell,
        theme: &AppTheme,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let p = tokens::palette(theme.mode);
        let base = style(VisualState::default(), theme);
        let input = Input::new(&self.editor)
            .appearance(false)
            .px_0()
            .text_size(px(base.font_size))
            .text_color(base.fg);
        let picker = self
            .hooks
            .as_ref()
            .and_then(|hooks| hooks.picker.as_ref())
            .filter(|picker| (picker.can_pick)(cell.row, cell.col));
        slot.bg(p.surface)
            .flex()
            .items_center()
            .gap(px(rem(theme.size, 0.25)))
            .pl(px(base.padding_x))
            .pr(px(match picker {
                Some(_) => rem(theme.size, 0.125),
                None => base.padding_x,
            }))
            .border_2()
            .border_color(p.accent)
            .child(div().flex_1().min_w_0().child(input))
            .when_some(picker, |this, picker| {
                // Nút tự nhận focus khi bấm: chặn ở pha capture để ô không blur trước khi click.
                let button = div()
                    .capture_any_mouse_down(|_, window, _| window.prevent_default())
                    .child(self.picker_button(picker, cell, cx));
                this.child(button)
            })
            // Bấm trong ô đang sửa không đổi vùng chọn và không lấy focus của ô.
            .on_mouse_down(MouseButton::Left, |_, _, cx| cx.stop_propagation())
            .capture_action(cx.listener(|grid, _: &Enter, window, cx| {
                grid.editor_key("enter", false, window, cx);
            }))
            .capture_action(cx.listener(|grid, _: &Escape, window, cx| {
                grid.editor_key("escape", false, window, cx);
            }))
            .capture_action(cx.listener(|grid, _: &IndentInline, window, cx| {
                grid.editor_key("tab", false, window, cx);
            }))
            .capture_action(cx.listener(|grid, _: &OutdentInline, window, cx| {
                grid.editor_key("tab", true, window, cx);
            }))
            .into_any_element()
    }

    fn picker_button(&self, picker: &GridPicker, cell: Cell, cx: &mut Context<Self>) -> ActionIcon {
        let on_pick = picker.on_pick.clone();
        let grid = cx.weak_entity();
        ActionIcon::new(
            "pick",
            IconName::Ellipsis,
            picker.label.clone(),
            ButtonVariant::Quiet,
        )
        .size(ControlSize::Xs)
        .icon_rem(0.875)
        .on_click(move |_, window, cx| {
            let Ok(text) = grid.update(cx, |grid, cx| {
                let text = grid.editor.read(cx).value();
                grid.close_edit(false, window, cx);
                grid.focus.focus(window, cx);
                text
            }) else {
                return;
            };
            on_pick(cell.row, cell.col, &text, window, cx);
        })
    }

    /// Đo khung thân, theo chuột khi đang kéo và đóng menu khi lăn chuột.
    fn listeners(&self, cx: &mut Context<Self>) -> impl IntoElement + use<> {
        let grid = cx.entity();
        let dragging = self.drag.is_some();
        canvas(
            |_, _, _| {},
            move |_, _, window, cx| {
                let state = grid.read(cx);
                let size = state.scroll.bounds().size;
                if size != state.viewport {
                    let grid = grid.clone();
                    // Đang vẽ thì `notify` không sinh khung hình mới.
                    window.on_next_frame(move |_, cx| {
                        grid.update(cx, |grid, cx| {
                            grid.viewport = size;
                            cx.notify();
                        });
                    });
                }
                close_menu_on_wheel(&grid, window);
                if dragging {
                    follow_drag(&grid, window);
                }
            },
        )
        .absolute()
        .top_0()
        .left_0()
        .size_full()
    }

    fn load_more(&mut self, frame: &Frame, window: &mut Window, cx: &mut Context<Self>) {
        let Some(on_end_reached) = &self.on_end_reached else {
            return;
        };
        let view_end = frame.scroll.y + f32::from(self.viewport.height);
        let last = ((view_end / frame.row_height).ceil() as usize + ROW_OVERSCAN)
            .min(self.data.count())
            .saturating_sub(1);
        let loaded = self.data.rows.len();
        let data = &self.data;
        if self.viewport.height > px(0.0)
            && should_load_more(
                last,
                data.new_count(),
                loaded,
                data.has_more,
                data.loading,
                self.requested_at,
            )
        {
            self.requested_at = Some(loaded);
            emit(on_end_reached, (), window, cx);
        }
    }

    fn menu_builder(
        &self,
        cx: &mut Context<Self>,
    ) -> impl Fn(PopupMenu, &mut Window, &mut Context<PopupMenu>) -> PopupMenu + use<> {
        let grid = cx.weak_entity();
        move |menu, _, cx| {
            let popup = cx.weak_entity();
            let built = grid.update(cx, |this, cx| {
                if !this.menu_on_cell {
                    return None;
                }
                this.menu = Some(popup);
                let width = px(rem(cx.global::<AppTheme>().size, 12.5));
                Some((this.menu_items(cx.weak_entity()), width))
            });
            // Menu rỗng thì không được vẽ.
            let Ok(Some((items, width))) = built else {
                return menu;
            };
            items
                .into_iter()
                .fold(menu.min_w(width).max_w(width), PopupMenu::item)
        }
    }

    fn menu_items(&self, grid: WeakEntity<Self>) -> Vec<PopupMenuItem> {
        let item = |label: &SharedString, icon: IconName, run: MenuRun| {
            let grid = grid.clone();
            PopupMenuItem::new(label.clone())
                .icon(icon)
                .on_click(move |_, window, cx| {
                    let _ = grid.update(cx, |grid, cx| run(grid, window, cx));
                })
        };
        let labels = &self.labels;
        let mut items = vec![
            item(&labels.copy, IconName::Copy, |grid, _, cx| {
                grid.copy(false, cx)
            }),
            item(
                &labels.copy_with_headers,
                IconName::ClipboardList,
                |grid, _, cx| grid.copy(true, cx),
            ),
        ];
        let Some(hooks) = self.hooks.as_ref().filter(|_| self.editable()) else {
            return items;
        };
        items.push(PopupMenuItem::separator());
        items.push(item(
            &hooks.labels.set_null,
            IconName::Ban,
            |grid, window, cx| grid.fill(None, window, cx),
        ));
        let (label, icon) = if self.data.all_deleted(&self.selection.selected_rows()) {
            (&hooks.labels.restore_rows, IconName::RotateCcw)
        } else {
            (&hooks.labels.delete_rows, IconName::Trash)
        };
        items.push(item(label, icon, |grid, window, cx| {
            let rows = grid.selection.selected_rows();
            if let Some(hooks) = &grid.hooks
                && !rows.is_empty()
            {
                emit(&hooks.on_toggle_delete_rows, rows, window, cx);
            }
        }));
        items
    }
}

type MenuRun = fn(&mut DataGrid, &mut Window, &mut Context<DataGrid>);

/// Gọi callback sau lượt cập nhật hiện tại, vì nó thường gọi lại `set_data`.
fn emit<A: 'static>(handler: &Handler<A>, value: A, window: &mut Window, cx: &mut App) {
    let handler = handler.clone();
    window.defer(cx, move |window, cx| handler(value, window, cx));
}

fn text_box(text: &str, style: &ComponentStyle) -> Div {
    let line = SharedString::from(text.replace(['\n', '\r', '\t'], " "));
    let inner = div()
        .w_full()
        .overflow_hidden()
        .whitespace_nowrap()
        .text_ellipsis()
        .child(line);
    div()
        .size_full()
        .flex()
        .items_center()
        .px(px(style.padding_x))
        .child(inner)
}

fn close_menu_on_wheel(grid: &Entity<DataGrid>, window: &mut Window) {
    let grid = grid.clone();
    window.on_mouse_event(move |_: &ScrollEvent, phase, window, cx| {
        if phase != DispatchPhase::Capture {
            return;
        }
        let Some(menu) = grid.read(cx).menu.as_ref().and_then(WeakEntity::upgrade) else {
            return;
        };
        if menu.focus_handle(cx).contains_focused(window, cx) {
            menu.update(cx, |_, cx| cx.emit(DismissEvent));
            grid.update(cx, |grid, _| grid.menu_on_cell = false);
            grid.read(cx).focus.clone().focus(window, cx);
        }
    });
}

/// Theo chuột ở cả ngoài lưới; đứng yên ngoài thân thì vẫn cuộn mỗi khung hình.
fn follow_drag(grid: &Entity<DataGrid>, window: &mut Window) {
    let moved = grid.clone();
    window.on_mouse_event(move |event: &MouseMoveEvent, phase, window, cx| {
        if phase == DispatchPhase::Bubble {
            moved.update(cx, |grid, cx| grid.pointer_moved(event, window, cx));
        }
    });
    let released = grid.clone();
    window.on_mouse_event(move |_: &MouseUpEvent, phase, _, cx| {
        if phase == DispatchPhase::Bubble {
            released.update(cx, |grid, cx| {
                grid.drag = None;
                cx.notify();
            });
        }
    });
    let tick = grid.clone();
    window.on_next_frame(move |window, cx| {
        tick.update(cx, |grid, cx| grid.drag_tick(window, cx));
    });
}

impl Render for DataGrid {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        self.font = window.text_style().font();
        let mut frame = self.frame(theme);
        let panel = glass::active(cx).map(|_| {
            let panel = glass::surface(Surface::Panel, theme.mode);
            frame.chrome = glass::over(panel.top, p.surface);
            glass::split(panel)
        });
        self.load_more(&frame, window, cx);
        div()
            .id("grid")
            .relative()
            .size_full()
            .overflow_hidden()
            .map(|this| match panel {
                Some([body, _]) => this.child(layer(body, Corners::default())),
                None => this.bg(p.surface),
            })
            .text_color(p.ink)
            .text_size(px(tokens::font_sizes(theme.size).sm))
            .track_focus(&self.focus)
            .on_key_down(cx.listener(Self::on_key))
            // Lăn trong lưới không cuộn trang chứa nó.
            .on_scroll(|_, _, cx| cx.stop_propagation())
            .capture_any_mouse_down(cx.listener(|grid, _, _, _| grid.menu_on_cell = false))
            .child(self.body(&frame, cx))
            .child(self.header(&frame, cx))
            .child(self.index_column(&frame, cx))
            .child(self.corner(&frame))
            .when_some(panel, |this, [_, edge]| {
                this.child(layer(edge, Corners::default()))
            })
            .child(self.listeners(cx))
            .context_menu(self.menu_builder(cx))
    }
}
