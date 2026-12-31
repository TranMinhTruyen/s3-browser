//! Chế độ lưới, theo `MongoGrid.tsx`: cột là đường dẫn field, mở cột Document/Array ra cột con.

use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

use gpui_kit::assets::IconName;
use gpui_kit::component::Icon;
use gpui_kit::component::input::{
    Enter, Escape, IndentInline, Input, InputEvent, InputState, OutdentInline,
};
use gpui_kit::component::menu::{ContextMenuExt, PopupMenu, PopupMenuItem};
use gpui_kit::component::scroll::ScrollableElement;
use gpui_kit::component::tooltip::Tooltip;
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, AppContext, ClipboardItem, Context, Corners, CursorStyle, DismissEvent,
    DispatchPhase, Div, Entity, FocusHandle, Focusable, FontWeight, Hsla, InteractiveElement,
    IntoElement, KeyDownEvent, MouseButton, MouseDownEvent, MouseMoveEvent, ParentElement, Pixels,
    Point, Render, ScrollEvent, ScrollHandle, SharedString, Size, Stateful,
    StatefulInteractiveElement, Styled, Subscription, WeakEntity, Window, canvas, div, point, px,
};

use super::expansion::Expansion;
use super::mongo_docs::{DocState, MongoColumn, MongoDocs};
use super::mongo_document_view::{Source, emit};
use super::mongo_value::{BsonType, Path, bson_type, display_value, get_at, same_value};
use crate::assets::TRASH_2_ICON;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::display::data_grid::data_grid::{clip, visible_range};
use crate::gc::display::data_grid::edit::{EditAction, key_action, should_save};
use crate::gc::display::data_grid::selection::{Arrow, Cell, GridSelection, to_tsv};
use crate::gc::glass::layer;
use crate::gc::{ControlSize, TOOLTIP_DELAY};
use crate::theme::glass::{self, Surface};
use crate::theme::{AppTheme, rem, tokens};

/// px ở cỡ medium, như bản React.
const COLUMN_WIDTH: f32 = 160.0;
const MIN_COLUMN_WIDTH: f32 = 48.0;
/// rem: cao một hàng và header, rộng cột số thứ tự.
const ROW_HEIGHT: f32 = 2.0;
const INDEX_WIDTH: f32 = 3.5;
const OVERSCAN: usize = 3;
const MAX_CELL_CHARS: usize = 200;
const MAX_TITLE_CHARS: usize = 1000;

/// Màu trạng thái của document, tô cả cột số thứ tự lẫn các ô như `DataGrid`.
fn row_mark(state: DocState, p: &tokens::Palette) -> Option<Hsla> {
    match state {
        DocState::Loaded => None,
        DocState::New => Some(p.row_new),
        DocState::Edited => Some(p.row_edited),
        DocState::Deleted => Some(p.red),
    }
}

/// Cột gốc theo thứ tự, cột con đứng ngay sau cột đang mở.
fn open_columns(docs: &MongoDocs, open: &Expansion) -> Vec<MongoColumn> {
    fn push(docs: &MongoDocs, open: &Expansion, path: &Path, out: &mut Vec<MongoColumn>) {
        for column in docs.columns_at(path).iter() {
            out.push(column.clone());
            if is_open(open, column) {
                push(docs, open, &column.path, out);
            }
        }
    }
    let mut out = Vec::new();
    push(docs, open, &Path::new(), &mut out);
    out
}

fn is_open(open: &Expansion, column: &MongoColumn) -> bool {
    column.container && open.is_open(&column.id, column.kind == Some(BsonType::Document))
}

struct Editing {
    cell: Cell,
    base: Option<String>,
    typed: bool,
}

/// Một ô đã tính xong trước khi dựng phần tử.
#[derive(Default)]
struct CellView {
    text: String,
    muted: bool,
    nested: bool,
    changed: bool,
}

/// Phần lưới dựng trong một khung hình.
struct Frame {
    theme: AppTheme,
    rows: Vec<usize>,
    /// Cột, mép trái, độ rộng.
    cols: Vec<(usize, f32, f32)>,
    scroll: Point<f32>,
    total: Size<f32>,
}

pub(super) struct MongoGrid {
    source: Rc<Source>,
    open: Rc<RefCell<Expansion>>,
    columns: Rc<Vec<MongoColumn>>,
    /// Độ rộng người dùng đã kéo, giữ theo id cột khi tập cột đổi.
    widths: HashMap<String, f32>,
    selection: GridSelection,
    scroll: ScrollHandle,
    viewport: Size<Pixels>,
    focus: FocusHandle,
    editor: Entity<InputState>,
    editing: Option<Editing>,
    dragging: bool,
    /// Cột đang kéo mép, x lúc bấm, độ rộng lúc bấm.
    resizing: Option<(String, Pixels, f32)>,
    menu_on_cell: bool,
    menu: Option<WeakEntity<PopupMenu>>,
    _editor_events: Subscription,
}

impl MongoGrid {
    pub fn new(
        source: Rc<Source>,
        open: Rc<RefCell<Expansion>>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let editor = cx.new(|cx| InputState::new(window, cx));
        let events = cx.subscribe_in(&editor, window, Self::on_editor_event);
        let mut grid = Self {
            source,
            open,
            columns: Rc::default(),
            widths: HashMap::new(),
            selection: GridSelection::new(0, 0),
            scroll: ScrollHandle::new(),
            viewport: Size::default(),
            focus: cx.focus_handle().tab_stop(true),
            editor,
            editing: None,
            dragging: false,
            resizing: None,
            menu_on_cell: false,
            menu: None,
            _editor_events: events,
        };
        grid.refresh(cx);
        grid
    }

    /// Tính lại cột; tập cột đổi thì bỏ vùng chọn.
    pub fn refresh(&mut self, cx: &mut Context<Self>) {
        let docs = self.source.docs.borrow();
        let columns = open_columns(&docs, &self.open.borrow());
        let count = docs.count();
        let same = columns
            .iter()
            .map(|c| &c.id)
            .eq(self.columns.iter().map(|c| &c.id));
        if same {
            self.selection.set_count(count, columns.len());
        } else {
            self.selection = GridSelection::new(count, columns.len());
            self.editing = None;
        }
        self.columns = Rc::new(columns);
        cx.notify();
    }

    fn toggle_column(&mut self, id: &str, cx: &mut Context<Self>) {
        self.open.borrow_mut().toggle(id);
        self.refresh(cx);
    }

    fn selection_changed(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if let Some(hooks) = &self.source.hooks {
            let rows = self.selection.selected_rows();
            emit(&hooks.on_selection_change, rows, window, cx);
        }
        cx.notify();
    }

    fn cell_view(&self, docs: &MongoDocs, cell: Cell) -> CellView {
        let column = &self.columns[cell.col];
        let labels = &self.source.labels;
        let value = docs.doc(cell.row).and_then(|doc| get_at(doc, &column.path));
        let changed = docs.state(cell.row) == DocState::Edited
            && !match (
                value,
                docs.original(cell.row)
                    .and_then(|o| get_at(o, &column.path)),
            ) {
                (Some(a), Some(b)) => same_value(a, b),
                (a, b) => a.is_none() && b.is_none(),
            };
        let Some(value) = value else {
            return CellView {
                changed,
                ..CellView::default()
            };
        };
        let nested =
            column.container && matches!(bson_type(value), BsonType::Document | BsonType::Array);
        let text = display_value(value, &|n| labels.summary_document(n), &|n| {
            labels.summary_array(n)
        });
        CellView {
            muted: nested || text.is_none(),
            text: text.unwrap_or_else(|| labels.null.to_string()),
            nested,
            changed,
        }
    }

    /// Giá trị đang hiện của ô; `None` là null hoặc thiếu.
    fn value(&self, docs: &MongoDocs, cell: Cell) -> Option<String> {
        let labels = &self.source.labels;
        let doc = docs.read(cell.row)?;
        let value = get_at(&doc, &self.columns[cell.col].path)?;
        display_value(value, &|n| labels.summary_document(n), &|n| {
            labels.summary_array(n)
        })
    }

    fn targets(&self) -> Vec<(usize, Path)> {
        let (rows, cols) = self.selection.target();
        let cells = rows
            .iter()
            .flat_map(|&row| cols.iter().map(move |&col| (row, col)));
        cells
            .map(|(row, col)| (row, self.columns[col].path.clone()))
            .collect()
    }

    fn write(
        &self,
        targets: &[(usize, Path)],
        text: Option<&str>,
        window: &mut Window,
        cx: &mut App,
    ) {
        let (changes, error) = self.source.docs.borrow().apply(targets, text);
        self.source.report(changes, error, window, cx);
    }

    fn start_edit(
        &mut self,
        cell: Cell,
        typed: Option<String>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let path = &self.columns[cell.col].path;
        let docs = self.source.docs.borrow();
        if !self.source.editable() || docs.edit_type(cell.row, path).is_none() {
            return;
        }
        let base = self.value(&docs, cell);
        drop(docs);
        let text = typed.clone().or_else(|| base.clone()).unwrap_or_default();
        self.editor.update(cx, |editor, cx| {
            let end = text.len();
            editor.set_value(text, window, cx);
            let start = if typed.is_some() { end } else { 0 };
            editor.set_selected_range(start..end, cx);
            editor.focus(window, cx);
        });
        self.editing = Some(Editing {
            cell,
            base,
            typed: typed.is_some(),
        });
        cx.notify();
    }

    fn close_edit(&mut self, save: bool, window: &mut Window, cx: &mut Context<Self>) {
        let Some(editing) = self.editing.take() else {
            return;
        };
        let text = self.editor.read(cx).value();
        if save && should_save(editing.base.as_deref(), &text, editing.typed) {
            let cell = editing.cell;
            let target = [(cell.row, self.columns[cell.col].path.clone())];
            self.write(&target, Some(&text), window, cx);
        }
        cx.notify();
    }

    fn editor_key(&mut self, key: &str, shift: bool, window: &mut Window, cx: &mut Context<Self>) {
        let action = key_action(key, false, shift, true);
        match action {
            Some(EditAction::Cancel) => self.close_edit(false, window, cx),
            Some(EditAction::Commit) => self.close_edit(true, window, cx),
            Some(EditAction::CommitMove(step)) => {
                self.close_edit(true, window, cx);
                let arrow = if step < 0 { Arrow::Left } else { Arrow::Right };
                self.selection.key(arrow, false);
                self.selection_changed(window, cx);
            }
            _ => return,
        }
        self.focus.clone().focus(window, cx);
        cx.stop_propagation();
    }

    fn on_editor_key(&mut self, event: &KeyDownEvent, window: &mut Window, cx: &mut Context<Self>) {
        let keys = event.keystroke.modifiers;
        let modifier = keys.control || keys.platform || keys.alt;
        let action = key_action(&event.keystroke.key, modifier, keys.shift, true);
        if action == Some(EditAction::SetNull)
            && let Some(editing) = self.editing.take()
        {
            let target = [(
                editing.cell.row,
                self.columns[editing.cell.col].path.clone(),
            )];
            self.write(&target, None, window, cx);
            self.focus.clone().focus(window, cx);
            cx.stop_propagation();
            cx.notify();
        }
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

    fn copy(&self, with_headers: bool, cx: &mut App) {
        let (rows, cols) = self.selection.target();
        if cols.is_empty() {
            return;
        }
        let columns: Vec<String> = cols
            .iter()
            .map(|&c| self.columns[c].label.clone())
            .collect();
        let docs = self.source.docs.borrow();
        let values: Vec<Vec<Option<String>>> = rows
            .iter()
            .map(|&row| {
                cols.iter()
                    .map(|&col| self.value(&docs, Cell { row, col }))
                    .collect()
            })
            .collect();
        let text = to_tsv(&columns, &values, with_headers);
        cx.write_to_clipboard(ClipboardItem::new_string(text));
    }

    fn fill(&mut self, text: Option<&str>, window: &mut Window, cx: &mut Context<Self>) {
        let targets = self.targets();
        if self.source.editable() && !targets.is_empty() {
            self.write(&targets, text, window, cx);
        }
    }

    fn on_key(&mut self, event: &KeyDownEvent, window: &mut Window, cx: &mut Context<Self>) {
        if !self.focus.is_focused(window) || self.source.docs.borrow().count() == 0 {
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
            self.reveal_cursor(cx);
            self.selection_changed(window, cx);
        } else if command && key.key == "c" && self.selection.cursor().is_some() {
            cx.stop_propagation();
            self.copy(false, cx);
        } else if self.source.editable() {
            let modifier = command || modifiers.alt;
            // Chữ gõ ra (kể cả dấu cách) nằm ở `key_char`; `key` là tên phím.
            let typed = key.key_char.as_deref().filter(|text| {
                !modifier && text.chars().count() == 1 && !text.chars().any(char::is_control)
            });
            let action = key_action(typed.unwrap_or(&key.key), modifier, modifiers.shift, false);
            if !(modifiers.alt && action == Some(EditAction::SetNull)) {
                self.grid_action(action, window, cx);
            }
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
                    self.reveal_cursor(cx);
                    self.start_edit(cursor, typed, window, cx);
                }
            }
            Some(EditAction::SetNull) => self.fill(None, window, cx),
            Some(EditAction::SetEmpty) => self.fill(Some(""), window, cx),
            _ => return,
        }
        cx.stop_propagation();
    }

    /// Mọi cột với mép trái và độ rộng, cùng tổng độ rộng, px ở cỡ hiện tại.
    fn column_spans(&self, theme: &AppTheme) -> (Vec<(usize, f32, f32)>, f32) {
        let mut left = 0.0;
        let spans = self.columns.iter().enumerate().map(|(col, column)| {
            let width = self.widths.get(&column.id).copied().unwrap_or(COLUMN_WIDTH);
            let width = rem(theme.size, width / 16.0).round();
            left += width;
            (col, left - width, width)
        });
        let spans = spans.collect();
        (spans, left)
    }

    fn frame(&self, theme: AppTheme) -> Frame {
        let row_height = rem(theme.size, ROW_HEIGHT);
        let (mut cols, width) = self.column_spans(&theme);
        let count = self.source.docs.borrow().count();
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
            visible_range(scroll.y, view.height, row_height, count, OVERSCAN).collect();
        // Ô đang sửa luôn được dựng để giữ focus khi cuộn khuất.
        let editing = self.editing.as_ref().map(|e| e.cell);
        if let Some(cell) = editing
            && !rows.contains(&cell.row)
        {
            rows.push(cell.row);
        }
        cols.retain(|&(col, left, width)| {
            (left + width > scroll.x && left < scroll.x + view.width)
                || editing.is_some_and(|cell| cell.col == col)
        });
        Frame {
            theme,
            rows,
            cols,
            scroll,
            total,
        }
    }

    fn reveal_cursor(&self, cx: &App) {
        let Some(cell) = self.selection.cursor() else {
            return;
        };
        let theme = *cx.global::<AppTheme>();
        let row_height = rem(theme.size, ROW_HEIGHT);
        let (spans, _) = self.column_spans(&theme);
        let (_, left, width) = spans[cell.col];
        let view = self.viewport.map(f32::from);
        let reveal = |offset: f32, view: f32, start: f32, len: f32| {
            offset.min(-start).max(view - start - len).min(0.0)
        };
        let offset = self.scroll.offset();
        let x = reveal(f32::from(offset.x), view.width, left, width);
        let top = cell.row as f32 * row_height;
        let y = reveal(f32::from(offset.y), view.height, top, row_height);
        self.scroll.set_offset(point(px(x), px(y)));
    }

    fn press_cell(
        &mut self,
        cell: Cell,
        event: &MouseDownEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        self.close_edit(true, window, cx);
        self.focus.clone().focus(window, cx);
        if event.button == MouseButton::Right {
            self.menu_on_cell = true;
            if self.selection.context(Some(cell)) {
                self.selection_changed(window, cx);
            }
            return;
        }
        let keys = event.modifiers;
        self.selection
            .click(cell, keys.shift, keys.control || keys.platform);
        self.dragging = true;
        self.selection_changed(window, cx);
        if event.click_count == 2 {
            window.prevent_default();
            self.start_edit(cell, None, window, cx);
        }
    }

    fn pointer_moved(
        &mut self,
        event: &MouseMoveEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        if event.pressed_button != Some(MouseButton::Left) {
            return;
        }
        if let Some((id, start, width)) = &self.resizing {
            let scale = rem(cx.global::<AppTheme>().size, 1.0 / 16.0);
            let width =
                (width + f32::from(event.position.x - *start) / scale).max(MIN_COLUMN_WIDTH);
            self.widths.insert(id.clone(), width);
            cx.notify();
        } else if self.dragging {
            let theme = *cx.global::<AppTheme>();
            let at = event.position - self.scroll.bounds().origin - self.scroll.offset();
            let (spans, _) = self.column_spans(&theme);
            let col = spans.partition_point(|(_, left, width)| left + width <= f32::from(at.x));
            let row = (f32::from(at.y) / rem(theme.size, ROW_HEIGHT)).max(0.0) as usize;
            let count = self.source.docs.borrow().count();
            if count > 0 && !spans.is_empty() {
                self.selection.drag_to(Cell {
                    row: row.min(count - 1),
                    col: col.min(spans.len() - 1),
                });
                self.selection_changed(window, cx);
            }
        }
    }

    fn release(&mut self) {
        self.dragging = false;
        self.resizing = None;
    }

    fn header_cell(
        &self,
        col: usize,
        width: f32,
        theme: AppTheme,
        cx: &mut Context<Self>,
    ) -> Stateful<Div> {
        let p = tokens::palette(theme.mode);
        let column = &self.columns[col];
        let id = column.id.clone();
        let label = SharedString::from(column.label.clone());
        let title = label.clone();
        let toggle = column.container.then(|| {
            let open = is_open(&self.open.borrow(), column);
            let labels = &self.source.labels;
            let (icon, tip) = if open {
                (IconName::ChevronDown, labels.collapse.clone())
            } else {
                (IconName::ChevronRight, labels.expand.clone())
            };
            let id = id.clone();
            ActionIcon::new(("mongo-column", col), icon, tip, ButtonVariant::Quiet)
                .size(ControlSize::Xs)
                .icon_rem(0.875)
                .on_click(cx.listener(move |grid, _, _, cx| {
                    cx.stop_propagation();
                    grid.toggle_column(&id, cx);
                }))
        });
        let resizer = div()
            .id(("mongo-resize", col))
            .absolute()
            .top_0()
            .right_0()
            .h_full()
            .w(px(rem(theme.size, 0.375)))
            .cursor(CursorStyle::ResizeColumn)
            .hover(|style| style.bg(p.accent))
            .on_mouse_down(
                MouseButton::Left,
                cx.listener(move |grid, event: &MouseDownEvent, _, cx| {
                    cx.stop_propagation();
                    let width = grid.widths.get(&id).copied().unwrap_or(COLUMN_WIDTH);
                    grid.resizing = Some((id.clone(), event.position.x, width));
                }),
            );
        div()
            .id(("mongo-head", col))
            .relative()
            .flex_none()
            .flex()
            .items_center()
            .gap(px(rem(theme.size, 0.25)))
            .w(px(width))
            .h_full()
            .px(px(rem(theme.size, 0.5)))
            .border_r_1()
            .border_color(p.grid_major)
            .children(toggle)
            .child(
                div()
                    .min_w_0()
                    .overflow_hidden()
                    .whitespace_nowrap()
                    .text_ellipsis()
                    .child(label),
            )
            .tooltip_show_delay(TOOLTIP_DELAY)
            .tooltip(move |window, cx| Tooltip::new(title.clone()).build(window, cx))
            .child(resizer)
            .on_click(
                cx.listener(move |grid, event: &gpui_kit::ClickEvent, window, cx| {
                    let keys = event.modifiers();
                    grid.selection
                        .select_col(col, keys.shift, keys.control || keys.platform);
                    grid.focus.clone().focus(window, cx);
                    grid.selection_changed(window, cx);
                }),
            )
    }

    fn header(&self, frame: &Frame, cx: &mut Context<Self>) -> Div {
        let p = tokens::palette(frame.theme.mode);
        let mut cells = Vec::with_capacity(frame.cols.len());
        for &(col, left, width) in &frame.cols {
            let cell = self.header_cell(col, width, frame.theme, cx);
            cells.push(
                div()
                    .absolute()
                    .top_0()
                    .left(px(left - frame.scroll.x))
                    .h_full()
                    .child(cell),
            );
        }
        div()
            .absolute()
            .top_0()
            .left(px(rem(frame.theme.size, INDEX_WIDTH)))
            .right_0()
            .h(px(rem(frame.theme.size, ROW_HEIGHT)))
            .overflow_hidden()
            .bg(p.chrome)
            .border_b_1()
            .border_color(p.grid_major)
            .font_weight(FontWeight::SEMIBOLD)
            .children(cells)
    }

    fn index_cell(&self, row: usize, frame: &Frame, cx: &mut Context<Self>) -> Stateful<Div> {
        let theme = frame.theme;
        let p = tokens::palette(theme.mode);
        let mark = row_mark(self.source.docs.borrow().state(row), &p);
        let height = rem(theme.size, ROW_HEIGHT);
        div()
            .id(("mongo-index", row))
            .absolute()
            .left_0()
            .top(px(row as f32 * height - frame.scroll.y))
            .w_full()
            .h(px(height))
            .flex()
            .items_center()
            .justify_end()
            .px(px(rem(theme.size, 0.5)))
            .border_b_1()
            .border_color(p.grid)
            .when_some(mark, |this, mark| {
                let bar = div().absolute().left_0().top_0().bottom_0().w(px(2.0));
                this.bg(tokens::fade(mark, 0.14)).child(bar.bg(mark))
            })
            .text_color(p.muted)
            .child((row + 1).to_string())
            .on_mouse_down(
                MouseButton::Right,
                cx.listener(move |grid, _, window, cx| {
                    grid.menu_on_cell = true;
                    if !grid.selection.selected_rows().contains(&row) {
                        grid.selection.select_row(row, false, false);
                        grid.selection_changed(window, cx);
                    }
                }),
            )
            .on_click(
                cx.listener(move |grid, event: &gpui_kit::ClickEvent, window, cx| {
                    let keys = event.modifiers();
                    grid.selection
                        .select_row(row, keys.shift, keys.control || keys.platform);
                    grid.focus.clone().focus(window, cx);
                    grid.selection_changed(window, cx);
                }),
            )
    }

    fn index_column(&self, frame: &Frame, cx: &mut Context<Self>) -> Div {
        let p = tokens::palette(frame.theme.mode);
        let cells: Vec<_> = frame
            .rows
            .iter()
            .map(|&row| self.index_cell(row, frame, cx))
            .collect();
        div()
            .absolute()
            .top(px(rem(frame.theme.size, ROW_HEIGHT)))
            .left_0()
            .bottom_0()
            .w(px(rem(frame.theme.size, INDEX_WIDTH)))
            .overflow_hidden()
            .bg(p.chrome)
            .border_r_1()
            .border_color(p.grid_major)
            .children(cells)
    }

    fn data_cell(
        &self,
        at: usize,
        cell: Cell,
        frame: &Frame,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let theme = frame.theme;
        let p = tokens::palette(theme.mode);
        let docs = self.source.docs.borrow();
        let view = self.cell_view(&docs, cell);
        let state = docs.state(cell.row);
        drop(docs);
        let selected = self.selection.contains(cell);
        let cursor = self.selection.cursor() == Some(cell);
        let shown =
            SharedString::from(clip(&view.text, MAX_CELL_CHARS).replace(['\n', '\r', '\t'], " "));
        let title = SharedString::from(clip(&view.text, MAX_TITLE_CHARS).to_owned());
        let toggle = view
            .nested
            .then(|| self.cell_toggle(at, cell, selected, cx));
        let tint = if view.changed {
            Some(tokens::fade(p.row_edited, 0.3))
        } else {
            row_mark(state, &p).map(|mark| tokens::fade(mark, 0.14))
        };
        let bg = match tint {
            Some(tint) if selected => Some(tokens::mix(p.accent, tint, 0.12)),
            None if selected => Some(tokens::fade(p.accent, 0.12)),
            tint => tint,
        };
        div()
            .id(("mongo-cell", at))
            .size_full()
            .flex()
            .items_center()
            .gap(px(rem(theme.size, 0.25)))
            .px(px(rem(theme.size, 0.5)))
            .border_r_1()
            .border_color(p.grid_major)
            .when_some(bg, |this, bg| this.bg(bg))
            .when(cursor, |this| this.border_2().border_color(p.accent))
            .when(state == DocState::Deleted, |this| {
                this.line_through().text_color(p.danger)
            })
            .children(toggle)
            .child(
                div()
                    .min_w_0()
                    .overflow_hidden()
                    .whitespace_nowrap()
                    .text_ellipsis()
                    .when(view.muted, |this| this.italic().text_color(p.muted))
                    .child(shown),
            )
            .when(!title.is_empty(), |this| {
                this.tooltip_show_delay(TOOLTIP_DELAY)
                    .tooltip(move |window, cx| Tooltip::new(title.clone()).build(window, cx))
            })
            .on_mouse_down(
                MouseButton::Left,
                cx.listener(move |grid, event, window, cx| {
                    grid.press_cell(cell, event, window, cx)
                }),
            )
            .on_mouse_down(
                MouseButton::Right,
                cx.listener(move |grid, event, window, cx| {
                    grid.press_cell(cell, event, window, cx)
                }),
            )
            .into_any_element()
    }

    /// Nút mở cột của ô lồng, hiện khi rê vào hàng hoặc hàng đang chọn.
    fn cell_toggle(&self, at: usize, cell: Cell, selected: bool, cx: &mut Context<Self>) -> Div {
        let column = &self.columns[cell.col];
        let labels = &self.source.labels;
        let (icon, tip) = if is_open(&self.open.borrow(), column) {
            (IconName::ChevronDown, labels.collapse.clone())
        } else {
            (IconName::ChevronRight, labels.expand.clone())
        };
        let id = column.id.clone();
        let button = ActionIcon::new(("mongo-nested", at), icon, tip, ButtonVariant::Quiet)
            .size(ControlSize::Xs)
            .icon_rem(0.875)
            .on_click(cx.listener(move |grid, _, _, cx| {
                cx.stop_propagation();
                grid.toggle_column(&id, cx);
            }));
        div()
            .flex_none()
            .when(!selected, |this| {
                this.invisible().group_hover("mongo-row", |s| s.visible())
            })
            .on_mouse_down(MouseButton::Left, |_, _, cx| cx.stop_propagation())
            .child(button)
    }

    fn editor_cell(&self, cx: &mut Context<Self>) -> AnyElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        div()
            .size_full()
            .border_2()
            .border_color(p.accent)
            .bg(p.surface)
            .child(Input::new(&self.editor).appearance(false).h_full())
            // Bấm trong ô đang sửa không đổi vùng chọn và không lấy focus của ô.
            .on_mouse_down(MouseButton::Left, |_, _, cx| cx.stop_propagation())
            .on_key_down(cx.listener(Self::on_editor_key))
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

    fn body(&self, frame: &Frame, cx: &mut Context<Self>) -> Div {
        let p = tokens::palette(frame.theme.mode);
        let height = rem(frame.theme.size, ROW_HEIGHT);
        let columns = self.columns.len();
        let mut rows = Vec::with_capacity(frame.rows.len());
        for &row in &frame.rows {
            let mut cells = Vec::with_capacity(frame.cols.len());
            for &(col, left, width) in &frame.cols {
                let cell = Cell { row, col };
                let editing = self.editing.as_ref().is_some_and(|e| e.cell == cell);
                let content = if editing {
                    self.editor_cell(cx)
                } else {
                    self.data_cell(row * columns + col, cell, frame, cx)
                };
                let slot = div()
                    .absolute()
                    .top_0()
                    .left(px(left))
                    .w(px(width))
                    .h_full();
                cells.push(slot.child(content));
            }
            rows.push(
                div()
                    .group("mongo-row")
                    .absolute()
                    .left_0()
                    .top(px(row as f32 * height))
                    .w(px(frame.total.width))
                    .h(px(height))
                    .border_b_1()
                    .border_color(p.grid)
                    .children(cells),
            );
        }
        let content = div()
            .relative()
            .w(px(frame.total.width))
            .h(px(frame.total.height))
            .children(rows);
        div()
            .absolute()
            .top(px(height))
            .left(px(rem(frame.theme.size, INDEX_WIDTH)))
            .right_0()
            .bottom_0()
            .child(
                div()
                    .id("mongo-body")
                    .size_full()
                    .overflow_scroll()
                    .track_scroll(&self.scroll)
                    .child(content),
            )
            .vertical_scrollbar(&self.scroll)
            .horizontal_scrollbar(&self.scroll)
    }

    /// Đo lại khung nhìn và đóng menu khi lăn chuột.
    fn listeners(&self, cx: &mut Context<Self>) -> impl IntoElement + use<> {
        let grid = cx.entity();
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
            },
        )
        .absolute()
        .top_0()
        .left_0()
        .size_full()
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
        let item = |label: &SharedString, icon: Icon, run: MenuRun| {
            let grid = grid.clone();
            PopupMenuItem::new(label.clone())
                .icon(icon)
                .on_click(move |_, window, cx| {
                    let _ = grid.update(cx, |grid, cx| run(grid, window, cx));
                })
        };
        let labels = &self.source.labels;
        let mut items = vec![
            item(&labels.copy, Icon::new(IconName::Copy), |grid, _, cx| {
                grid.copy(false, cx)
            }),
            item(
                &labels.copy_with_headers,
                Icon::new(IconName::ClipboardList),
                |grid, _, cx| grid.copy(true, cx),
            ),
        ];
        if !self.source.editable() {
            return items;
        }
        items.push(PopupMenuItem::separator());
        items.push(item(
            &labels.set_null,
            Icon::new(IconName::Ban),
            |grid, window, cx| grid.fill(None, window, cx),
        ));
        let docs = self.source.docs.borrow();
        let removable = self
            .targets()
            .iter()
            .any(|(row, path)| docs.can_remove_field(*row, path));
        let delete = item(
            &labels.delete_field,
            Icon::new(IconName::CircleMinus),
            |grid, window, cx| {
                let targets = grid.targets();
                let changes = grid.source.docs.borrow().remove_fields(&targets);
                grid.source.report(changes, None, window, cx);
            },
        );
        items.push(delete.disabled(!removable));
        let rows = self.selection.selected_rows();
        let restore =
            !rows.is_empty() && rows.iter().all(|&row| docs.state(row) == DocState::Deleted);
        let (label, icon) = if restore {
            (&labels.restore_rows, Icon::new(IconName::RotateCcw))
        } else {
            (&labels.delete_rows, Icon::empty().path(TRASH_2_ICON))
        };
        items.push(item(label, icon, |grid, window, cx| {
            let rows = grid.selection.selected_rows();
            if let Some(hooks) = &grid.source.hooks
                && !rows.is_empty()
            {
                emit(&hooks.on_toggle_delete_rows, rows, window, cx);
            }
        }));
        items
    }
}

type MenuRun = fn(&mut MongoGrid, &mut Window, &mut Context<MongoGrid>);

fn close_menu_on_wheel(grid: &Entity<MongoGrid>, window: &mut Window) {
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

impl Render for MongoGrid {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let frame = self.frame(theme);
        let first = frame.rows.iter().copied().min();
        if let Some((first, last)) = first.zip(frame.rows.iter().copied().max()) {
            self.source.docs.borrow_mut().keep_parsed(first..last + 1);
            self.source.load_more(last, window, cx);
        }
        let panel =
            glass::active(cx).map(|_| glass::split(glass::surface(Surface::Panel, theme.mode)));
        div()
            .id("mongo-grid")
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
            .on_mouse_move(cx.listener(Self::pointer_moved))
            .on_mouse_up(
                MouseButton::Left,
                cx.listener(|grid, _, _, _| grid.release()),
            )
            .on_mouse_up_out(
                MouseButton::Left,
                cx.listener(|grid, _, _, _| grid.release()),
            )
            .child(self.body(&frame, cx))
            .child(self.header(&frame, cx))
            .child(self.index_column(&frame, cx))
            .child(
                div()
                    .absolute()
                    .top_0()
                    .left_0()
                    .w(px(rem(theme.size, INDEX_WIDTH)))
                    .h(px(rem(theme.size, ROW_HEIGHT)))
                    .bg(p.chrome)
                    .border_b_1()
                    .border_r_1()
                    .border_color(p.grid_major),
            )
            .when_some(panel, |this, [_, edge]| {
                this.child(layer(edge, Corners::default()))
            })
            .child(self.listeners(cx))
            .context_menu(self.menu_builder(cx))
    }
}

#[cfg(test)]
#[path = "../../../../tests/unit/gc/display/mongo_view/mongo_grid.rs"]
mod tests;
