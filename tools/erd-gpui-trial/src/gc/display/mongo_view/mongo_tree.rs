//! Chế độ cây, theo `MongoTree.tsx`: danh sách ảo, chỉ dựng dòng nhìn thấy.

use std::cell::RefCell;
use std::collections::BTreeSet;
use std::ops::Range;
use std::rc::Rc;
use std::time::Duration;

use gpui_kit::assets::IconName;
use gpui_kit::component::input::{Enter, Escape, Input, InputEvent, InputState};
use gpui_kit::component::select::SelectState;
use gpui_kit::component::tooltip::Tooltip;
use gpui_kit::component::{IndexPath, VirtualListScrollHandle, v_virtual_list};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, AppContext, ClickEvent, Context, Corners, Div, Entity, FocusHandle, Focusable,
    FontWeight, InteractiveElement, IntoElement, KeyDownEvent, Modifiers, ParentElement, Pixels,
    Render, SharedString, Size, Stateful, StatefulInteractiveElement, Styled, Subscription, Task,
    Window, div, px, size,
};

use super::expansion::Expansion;
use super::mongo_docs::{DocState, MongoDocs};
use super::mongo_document_view::{Source, emit};
use super::mongo_value::{
    ADD_TYPES, BsonType, NO_VALUE_TYPES, Path, PathPart, bson_type, display_value, get_at,
    path_json, same_value,
};
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::display::data_grid::data_grid::clip;
use crate::gc::display::data_grid::edit::{EditAction, key_action, should_save};
use crate::gc::glass::layer;
use crate::gc::inputs::select_input::{self, SelectInput};
use crate::gc::{ControlSize, TOOLTIP_DELAY, VisualState};
use crate::theme::glass::{self, Surface};
use crate::theme::{AppTheme, even_px, rem, tokens};

/// rem: rộng cột kiểu.
const TYPE_WIDTH: f32 = 6.0;
const DESELECT_DELAY: Duration = Duration::from_millis(250);
const MAX_VALUE_CHARS: usize = 200;
const MAX_TITLE_CHARS: usize = 1000;

/// Kích thước (px) của một dòng cây, theo `MongoTree.module.css`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct TreeLineStyle {
    pub row_height: f32,
    pub border_width: f32,
    pub input_height: f32,
    pub editor_height: f32,
}

pub fn line_style(theme: &AppTheme) -> TreeLineStyle {
    // Mọi chiều cao chẵn, viền cộng ngoài: phần tử nằm giữa hai đường kẻ, không dư 1 px.
    let even = |value| even_px(rem(theme.size, value));
    let border_width = 1.0;
    TreeLineStyle {
        row_height: even(2.0) + border_width,
        border_width,
        input_height: even(1.75),
        editor_height: even(1.5),
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TreeRow {
    Node {
        id: String,
        row: usize,
        path: Path,
        depth: usize,
        has_value: bool,
    },
    /// Dòng "Thêm trường" sau các con của một Document đang mở.
    Add {
        id: String,
        row: usize,
        path: Path,
        depth: usize,
    },
}

impl TreeRow {
    fn id(&self) -> &str {
        match self {
            Self::Node { id, .. } | Self::Add { id, .. } => id,
        }
    }

    fn row(&self) -> usize {
        match self {
            Self::Node { row, .. } | Self::Add { row, .. } => *row,
        }
    }
}

/// Danh sách dòng đang hiện; document đóng không bị đọc.
pub fn tree_rows(docs: &MongoDocs, expansion: &Expansion) -> Vec<TreeRow> {
    let new_count = docs.new_count();
    let mut walk = Walk {
        docs,
        expansion,
        rows: Vec::with_capacity(docs.count()),
        key: String::new(),
        row: 0,
    };
    for row in 0..docs.count() {
        walk.row = row;
        walk.key = if row < new_count {
            format!("N{}", new_count - 1 - row)
        } else {
            format!("L{}", row - new_count)
        };
        let id = format!("{}|[]", walk.key);
        let open = expansion.is_open(&id, true);
        walk.rows.push(TreeRow::Node {
            id,
            row,
            path: Vec::new(),
            depth: 0,
            has_value: true,
        });
        if open && let Some(doc) = docs.read(row) {
            walk.children(&doc, &mut Vec::new());
        }
    }
    walk.rows
}

struct Walk<'a> {
    docs: &'a MongoDocs,
    expansion: &'a Expansion,
    rows: Vec<TreeRow>,
    key: String,
    row: usize,
}

impl Walk<'_> {
    fn children(&mut self, value: &serde_json::Value, path: &mut Path) {
        match value {
            serde_json::Value::Array(items) => {
                for (index, item) in items.iter().enumerate() {
                    self.node(PathPart::Index(index), Some(item), path);
                }
            }
            serde_json::Value::Object(map) if bson_type(value) == BsonType::Document => {
                for (name, item) in map {
                    self.node(PathPart::Key(name.clone()), Some(item), path);
                }
                if self.row < self.docs.new_count() {
                    self.missing(map, path);
                }
                if self.docs.can_add_field(self.row, path) {
                    self.rows.push(TreeRow::Add {
                        id: format!("{}|+{}", self.key, path_json(path)),
                        row: self.row,
                        path: path.clone(),
                        depth: path.len() + 1,
                    });
                }
            }
            _ => {}
        }
    }

    /// Hàng mới hiện cả những cột mà nó chưa có giá trị.
    fn missing(&mut self, present: &serde_json::Map<String, serde_json::Value>, path: &mut Path) {
        for column in self.docs.columns_at(path).iter() {
            if let Some(part @ PathPart::Key(name)) = column.path.last()
                && !present.contains_key(name)
            {
                self.node(part.clone(), None, path);
            }
        }
    }

    fn node(&mut self, part: PathPart, value: Option<&serde_json::Value>, path: &mut Path) {
        path.push(part);
        let id = format!("{}|{}", self.key, path_json(path));
        let open = value.filter(|_| self.expansion.is_open(&id, true));
        self.rows.push(TreeRow::Node {
            id,
            row: self.row,
            path: path.clone(),
            depth: path.len(),
            has_value: value.is_some(),
        });
        if let Some(value) = open {
            self.children(value, path);
        }
        path.pop();
    }
}

struct Editing {
    id: String,
    row: usize,
    path: Path,
    /// Chuỗi lúc mở; `None` là null hoặc thiếu.
    base: Option<String>,
    typed: bool,
}

struct Adding {
    id: String,
    row: usize,
    path: Path,
    name: Entity<InputState>,
    value: Entity<InputState>,
    kind: Entity<SelectState<Vec<SharedString>>>,
    _observe: Subscription,
}

/// Nội dung một dòng, tính trước khi dựng phần tử.
struct NodeText {
    key: String,
    value: String,
    muted: bool,
    kind: &'static str,
    container: bool,
    edited: bool,
    removable: bool,
}

pub(super) struct MongoTree {
    source: Rc<Source>,
    open: Rc<RefCell<Expansion>>,
    rows: Rc<Vec<TreeRow>>,
    sizes: Rc<Vec<Size<Pixels>>>,
    scroll: VirtualListScrollHandle,
    focus: FocusHandle,
    selected: BTreeSet<usize>,
    anchor: Option<usize>,
    deselect: Option<Task<()>>,
    editor: Entity<InputState>,
    editing: Option<Editing>,
    adding: Option<Adding>,
    new_count: usize,
    _editor_events: Subscription,
}

impl MongoTree {
    pub fn new(
        source: Rc<Source>,
        open: Rc<RefCell<Expansion>>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let editor = cx.new(|cx| InputState::new(window, cx));
        let events = cx.subscribe_in(&editor, window, Self::on_editor_event);
        let new_count = source.docs.borrow().new_count();
        let mut tree = Self {
            new_count,
            source,
            open,
            rows: Rc::default(),
            sizes: Rc::default(),
            scroll: VirtualListScrollHandle::new(),
            focus: cx.focus_handle(),
            selected: BTreeSet::new(),
            anchor: None,
            deselect: None,
            editor,
            editing: None,
            adding: None,
            _editor_events: events,
        };
        tree.refresh(cx);
        tree
    }

    /// Dựng lại danh sách dòng sau khi dữ liệu hoặc trạng thái mở đổi.
    pub fn refresh(&mut self, cx: &mut Context<Self>) {
        let docs = self.source.docs.borrow();
        if docs.new_count() != self.new_count {
            self.new_count = docs.new_count();
            self.selected.clear();
            self.anchor = None;
            self.deselect = None;
            self.adding = None;
        }
        let mut rows = tree_rows(&docs, &self.open.borrow());
        rows.shrink_to_fit();
        let height = line_style(cx.global::<AppTheme>()).row_height;
        self.sizes = Rc::new(vec![size(px(0.), px(height)); rows.len()]);
        if let Some(editing) = &self.editing
            && !rows.iter().any(|item| item.id() == editing.id)
        {
            self.editing = None;
        }
        self.rows = Rc::new(rows);
        cx.notify();
    }

    fn toggle(&mut self, id: &str, cx: &mut Context<Self>) {
        self.open.borrow_mut().toggle(id);
        self.refresh(cx);
    }

    fn report_selection(&self, window: &mut Window, cx: &mut Context<Self>) {
        if let Some(hooks) = &self.source.hooks {
            let rows = self.selected.iter().copied().collect();
            emit(&hooks.on_selection_change, rows, window, cx);
        }
    }

    fn select(&mut self, row: usize, keys: Modifiers, window: &mut Window, cx: &mut Context<Self>) {
        if !self.source.editable() {
            return;
        }
        let alone = self.selected.len() == 1 && self.selected.contains(&row);
        if alone && !keys.shift && !(keys.control || keys.platform) {
            // Chờ xem có phải nửa đầu của một cú đúp không rồi mới bỏ chọn.
            self.deselect = Some(cx.spawn_in(window, async move |this, cx| {
                cx.background_executor().timer(DESELECT_DELAY).await;
                let _ = this.update_in(cx, |tree, window, cx| {
                    tree.selected.clear();
                    tree.report_selection(window, cx);
                    cx.notify();
                });
            }));
            return;
        }
        if let Some(anchor) = self.anchor.filter(|_| keys.shift) {
            self.selected = (anchor.min(row)..=anchor.max(row)).collect();
        } else if keys.control || keys.platform {
            if !self.selected.remove(&row) {
                self.selected.insert(row);
            }
            self.anchor = Some(row);
        } else {
            self.selected = BTreeSet::from([row]);
            self.anchor = Some(row);
        }
        self.report_selection(window, cx);
        cx.notify();
    }

    fn click_row(
        &mut self,
        at: usize,
        event: &ClickEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let Some(TreeRow::Node { id, row, path, .. }) = self.rows.get(at) else {
            return;
        };
        let (id, row, path) = (id.clone(), *row, path.clone());
        self.deselect = None;
        if event.click_count() == 1 {
            self.select(row, event.modifiers(), window, cx);
            return;
        }
        if self.is_container(row, &path) {
            self.toggle(&id, cx);
        }
    }

    fn is_container(&self, row: usize, path: &Path) -> bool {
        let docs = self.source.docs.borrow();
        let value = docs.doc(row).and_then(|doc| get_at(doc, path));
        value.is_some_and(|v| matches!(bson_type(v), BsonType::Document | BsonType::Array))
    }

    fn start_edit(&mut self, at: usize, window: &mut Window, cx: &mut Context<Self>) {
        let Some(TreeRow::Node { id, row, path, .. }) = self.rows.get(at) else {
            return;
        };
        let (id, row, path) = (id.clone(), *row, path.clone());
        self.deselect = None;
        if !self.source.editable() || self.source.docs.borrow().edit_type(row, &path).is_none() {
            return;
        }
        let base = {
            let docs = self.source.docs.borrow();
            let value = docs.doc(row).and_then(|doc| get_at(doc, &path));
            let labels = &self.source.labels;
            value.and_then(|value| {
                display_value(value, &|n| labels.summary_document(n), &|n| {
                    labels.summary_array(n)
                })
            })
        };
        let text = base.clone().unwrap_or_default();
        self.editor.update(cx, |editor, cx| {
            let end = text.len();
            editor.set_value(text, window, cx);
            editor.set_selected_range(0..end, cx);
            editor.focus(window, cx);
        });
        self.editing = Some(Editing {
            id,
            row,
            path,
            base,
            typed: false,
        });
        cx.notify();
    }

    /// `text` là `None` để ghi null.
    fn write(&self, editing: &Editing, text: Option<&str>, window: &mut Window, cx: &mut App) {
        let target = [(editing.row, editing.path.clone())];
        let (changes, error) = self.source.docs.borrow().apply(&target, text);
        self.source.report(changes, error, window, cx);
    }

    fn finish(&mut self, save: bool, window: &mut Window, cx: &mut Context<Self>) {
        let Some(editing) = self.editing.take() else {
            return;
        };
        let text = self.editor.read(cx).value();
        if save && should_save(editing.base.as_deref(), &text, editing.typed) {
            self.write(&editing, Some(&text), window, cx);
        }
        cx.notify();
    }

    fn on_editor_key(&mut self, event: &KeyDownEvent, window: &mut Window, cx: &mut Context<Self>) {
        let keys = event.keystroke.modifiers;
        let modifier = keys.control || keys.platform || keys.alt;
        let action = key_action(&event.keystroke.key, modifier, keys.shift, true);
        if action == Some(EditAction::SetNull)
            && let Some(editing) = self.editing.take()
        {
            self.write(&editing, None, window, cx);
            self.focus.clone().focus(window, cx);
            cx.stop_propagation();
            cx.notify();
        }
    }

    fn close(&mut self, save: bool, window: &mut Window, cx: &mut Context<Self>) {
        self.finish(save, window, cx);
        self.focus.clone().focus(window, cx);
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
                self.finish(true, window, cx);
            }
            _ => {}
        }
    }

    fn open_add(&mut self, at: usize, window: &mut Window, cx: &mut Context<Self>) {
        let Some(TreeRow::Add { id, row, path, .. }) = self.rows.get(at) else {
            return;
        };
        let (id, row, path) = (id.clone(), *row, path.clone());
        let labels = self.source.labels.clone();
        let input = |placeholder: SharedString, window: &mut Window, cx: &mut Context<Self>| {
            cx.new(|cx| InputState::new(window, cx).placeholder(placeholder))
        };
        let name = input(labels.field_name.clone(), window, cx);
        let value = input(labels.field_value.clone(), window, cx);
        let types: Vec<SharedString> = ADD_TYPES.iter().map(|t| t.name().into()).collect();
        let kind = cx.new(|cx| SelectState::new(types, Some(IndexPath::new(0)), window, cx));
        name.update(cx, |name, cx| name.focus(window, cx));
        self.adding = Some(Adding {
            _observe: cx.observe(&kind, |_, _, cx| cx.notify()),
            id,
            row,
            path,
            name,
            value,
            kind,
        });
        cx.notify();
    }

    /// Cho `--open` của gallery: sửa tại chỗ giá trị đơn đầu tiên, hoặc mở dòng thêm trường đầu tiên.
    pub(super) fn open_first(&mut self, edit: bool, window: &mut Window, cx: &mut Context<Self>) {
        let at = self.rows.iter().position(|item| match item {
            TreeRow::Add { .. } => !edit,
            TreeRow::Node { row, path, .. } => {
                edit && self.source.docs.borrow().edit_type(*row, path).is_some()
                    && !self.is_container(*row, path)
            }
        });
        match at {
            Some(at) if edit => self.start_edit(at, window, cx),
            Some(at) => self.open_add(at, window, cx),
            None => {}
        }
    }

    fn add_kind(adding: &Adding, cx: &App) -> BsonType {
        let selected = adding.kind.read(cx).selected_value();
        let found = ADD_TYPES
            .iter()
            .find(|t| selected.is_some_and(|s| s == t.name()));
        found.copied().unwrap_or(BsonType::String)
    }

    fn submit_add(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(adding) = &self.adding else {
            return;
        };
        let name = adding.name.read(cx).value();
        let text = adding.value.read(cx).value();
        let kind = Self::add_kind(adding, cx);
        let docs = self.source.docs.borrow();
        let result = docs.add_field(adding.row, &adding.path, &name, kind, &text);
        drop(docs);
        match result {
            Ok(changes) => {
                self.adding = None;
                self.focus.clone().focus(window, cx);
                self.source.report(changes, None, window, cx);
            }
            Err(error) => self
                .source
                .report(Default::default(), Some(error), window, cx),
        }
        cx.notify();
    }

    fn close_add(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.adding = None;
        self.focus.clone().focus(window, cx);
        cx.notify();
    }

    fn node_text(&self, docs: &MongoDocs, item: &TreeRow) -> Option<NodeText> {
        let TreeRow::Node { row, path, .. } = item else {
            return None;
        };
        let labels = &self.source.labels;
        let value = docs.doc(*row).and_then(|doc| get_at(doc, path));
        let kind = value.map(bson_type);
        let key = match path.last() {
            None => (row + 1).to_string(),
            Some(PathPart::Key(name)) => format!("{name}:"),
            Some(PathPart::Index(index)) => format!("{index}:"),
        };
        let shown = value.map(|value| {
            display_value(value, &|n| labels.summary_document(n), &|n| {
                labels.summary_array(n)
            })
        });
        let (text, muted) = match shown {
            None => (String::new(), false),
            Some(None) => (labels.null.to_string(), true),
            Some(Some(_)) if path.is_empty() && kind != Some(BsonType::Document) => {
                (String::new(), false)
            }
            Some(Some(text)) => (text, false),
        };
        let edited = !path.is_empty()
            && docs.state(*row) == DocState::Edited
            && !match (value, docs.original(*row).and_then(|o| get_at(o, path))) {
                (Some(a), Some(b)) => same_value(a, b),
                (a, b) => a.is_none() && b.is_none(),
            };
        Some(NodeText {
            key,
            value: text,
            muted,
            kind: match path.is_empty() {
                true => BsonType::Document.name(),
                false => kind.map_or("", BsonType::name),
            },
            container: matches!(kind, Some(BsonType::Document | BsonType::Array)),
            edited,
            removable: self.source.editable() && docs.can_remove_field(*row, path),
        })
    }

    /// Khung chung của một dòng: thụt lề, viền dưới, nền theo trạng thái.
    fn line(&self, at: usize, depth: usize, row: usize, theme: AppTheme) -> Stateful<Div> {
        let p = tokens::palette(theme.mode);
        let state = self.source.docs.borrow().state(row);
        let tint = match state {
            DocState::New => Some(tokens::fade(p.row_new, 0.14)),
            DocState::Edited => Some(tokens::fade(p.row_edited, 0.14)),
            DocState::Deleted => Some(tokens::fade(p.red, 0.14)),
            DocState::Loaded => None,
        };
        let selected = self.selected.contains(&row);
        let style = line_style(&theme);
        div()
            .id(("mongo-line", at))
            .group("mongo-line")
            .flex()
            .items_center()
            .w_full()
            .h(px(style.row_height))
            .gap(px(rem(theme.size, 0.25)))
            .pl(px(rem(theme.size, depth as f32 + 0.25)))
            .pr(px(rem(theme.size, 0.5)))
            .border_b(px(style.border_width))
            .border_color(p.hairline)
            .when_some(tint, |this, tint| this.bg(tint))
            .when(selected, |this| this.bg(tokens::fade(p.accent, 0.12)))
            .when(state == DocState::Deleted, |this| this.line_through())
    }

    fn toggle_slot(&self, at: usize, id: &str, container: bool, cx: &mut Context<Self>) -> Div {
        let theme = *cx.global::<AppTheme>();
        let slot = div().flex_none().w(px(rem(theme.size, 1.0)));
        if !container {
            return slot;
        }
        let open = self.open.borrow().is_open(id, true);
        let labels = &self.source.labels;
        let (icon, label) = if open {
            (IconName::ChevronDown, labels.collapse.clone())
        } else {
            (IconName::ChevronRight, labels.expand.clone())
        };
        let id = id.to_owned();
        slot.child(
            ActionIcon::new(("mongo-toggle", at), icon, label, ButtonVariant::Quiet)
                .size(ControlSize::Xs)
                .icon_rem(0.875)
                .on_click(cx.listener(move |tree, _, _, cx| {
                    cx.stop_propagation();
                    tree.toggle(&id, cx);
                })),
        )
    }

    fn value_cell(
        &self,
        at: usize,
        item: &TreeRow,
        text: &NodeText,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        if self.editing.as_ref().is_some_and(|e| e.id == item.id()) {
            return self.editor_box(cx).into_any_element();
        }
        let shown = clip(&text.value, MAX_VALUE_CHARS);
        let title = SharedString::from(clip(&text.value, MAX_TITLE_CHARS).to_owned());
        let container = text.container;
        div()
            .id(("mongo-value", at))
            .flex_1()
            .min_w_0()
            .h_full()
            .flex()
            .items_center()
            .child(
                div()
                    .w_full()
                    .overflow_hidden()
                    .whitespace_nowrap()
                    .text_ellipsis()
                    .when(text.muted, |this| this.italic().text_color(p.muted))
                    .child(SharedString::from(shown.replace(['\n', '\r', '\t'], " "))),
            )
            .when(text.edited, |this| this.bg(tokens::fade(p.row_edited, 0.3)))
            .when(!title.is_empty(), |this| {
                this.tooltip_show_delay(TOOLTIP_DELAY)
                    .tooltip(move |window, cx| Tooltip::new(title.clone()).build(window, cx))
            })
            .on_click(cx.listener(move |tree, event: &ClickEvent, window, cx| {
                if event.click_count() == 2 && !container {
                    cx.stop_propagation();
                    tree.start_edit(at, window, cx);
                }
            }))
            .into_any_element()
    }

    fn editor_box(&self, cx: &mut Context<Self>) -> Div {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let height = line_style(&theme).editor_height;
        // Trừ viền 2px hai phía của khung.
        let input = Input::new(&self.editor)
            .appearance(false)
            .h(px(height - 4.0));
        div()
            .flex_1()
            .min_w_0()
            .h(px(height))
            .flex()
            .items_center()
            .rounded(px(tokens::radii(theme.size).md))
            .border_2()
            .border_color(p.accent)
            .bg(p.surface)
            .child(input)
            .on_mouse_down(gpui_kit::MouseButton::Left, |_, _, cx| {
                cx.stop_propagation()
            })
            .on_key_down(cx.listener(Self::on_editor_key))
            .capture_action(cx.listener(|tree, _: &Enter, window, cx| tree.close(true, window, cx)))
            .capture_action(
                cx.listener(|tree, _: &Escape, window, cx| tree.close(false, window, cx)),
            )
    }

    fn remove_button(&self, at: usize, row: usize, path: Path, cx: &mut Context<Self>) -> Div {
        let label = self.source.labels.delete_field.clone();
        let button = ActionIcon::new(
            ("mongo-remove", at),
            IconName::CircleMinus,
            label,
            ButtonVariant::Red,
        )
        .size(ControlSize::Xs)
        .icon_rem(0.875)
        .on_click(cx.listener(move |tree, _, window, cx| {
            cx.stop_propagation();
            let targets = [(row, path.clone())];
            let changes = tree.source.docs.borrow().remove_fields(&targets);
            tree.source.report(changes, None, window, cx);
        }));
        div()
            .flex_none()
            .invisible()
            .group_hover("mongo-line", |style| style.visible())
            .child(button)
    }

    fn node_line(&self, at: usize, item: &TreeRow, cx: &mut Context<Self>) -> AnyElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let TreeRow::Node {
            id,
            row,
            path,
            depth,
            ..
        } = item
        else {
            return div().into_any_element();
        };
        let Some(text) = self.node_text(&self.source.docs.borrow(), item) else {
            return div().into_any_element();
        };
        let key = div()
            .flex_none()
            .max_w_1_2()
            .overflow_hidden()
            .whitespace_nowrap()
            .text_ellipsis()
            .font_weight(FontWeight::SEMIBOLD)
            .child(SharedString::from(text.key.clone()));
        let kind = div()
            .flex_none()
            .w(px(rem(theme.size, TYPE_WIDTH)))
            .text_right()
            .text_size(px(tokens::font_sizes(theme.size).xs))
            .text_color(p.muted)
            .child(text.kind);
        self.line(at, *depth, *row, theme)
            .child(self.toggle_slot(at, id, text.container, cx))
            .child(key)
            .child(self.value_cell(at, item, &text, cx))
            .child(kind)
            .when(text.removable && !path.is_empty(), |this| {
                this.child(self.remove_button(at, *row, path.clone(), cx))
            })
            .on_click(cx.listener(move |tree, event, window, cx| {
                tree.click_row(at, event, window, cx);
            }))
            .into_any_element()
    }

    fn add_line(
        &self,
        at: usize,
        item: &TreeRow,
        window: &Window,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let theme = *cx.global::<AppTheme>();
        let TreeRow::Add { id, row, depth, .. } = item else {
            return div().into_any_element();
        };
        let line = self.line(at, *depth, *row, theme);
        match self.adding.as_ref().filter(|adding| adding.id == *id) {
            Some(adding) => line
                .child(self.add_form(adding, window, cx))
                .into_any_element(),
            None => {
                let label = self.source.labels.add_field.clone();
                let button = ActionIcon::new(
                    ("mongo-add", at),
                    IconName::Plus,
                    label,
                    ButtonVariant::Filled,
                )
                .size(ControlSize::Xs)
                .icon_rem(0.875)
                .on_click(cx.listener(move |tree, _, window, cx| {
                    cx.stop_propagation();
                    tree.open_add(at, window, cx);
                }));
                line.child(button).into_any_element()
            }
        }
    }

    fn add_form(&self, adding: &Adding, window: &Window, cx: &mut Context<Self>) -> Div {
        let theme = *cx.global::<AppTheme>();
        let no_value = NO_VALUE_TYPES.contains(&Self::add_kind(adding, cx));
        let labels = &self.source.labels;
        let height = line_style(&theme).input_height;
        let boxed = |state: &Entity<InputState>, disabled: bool| {
            let focused = state.read(cx).focus_handle(cx).is_focused(window);
            let visual = VisualState {
                focused,
                disabled,
                ..VisualState::default()
            };
            let style = select_input::style_xs(visual, &theme);
            // Không đặt thì kit dùng chiều cao mặc định và chữ lệch tâm.
            let input = Input::new(state)
                .disabled(disabled)
                .appearance(false)
                .h(px(height - 2.0));
            div()
                .h(px(height))
                .flex()
                .items_center()
                .px(px(rem(theme.size, 0.5)))
                .bg(style.bg)
                .border_1()
                .border_color(style.border)
                .rounded(px(style.radius))
                .opacity(style.opacity)
                .child(input)
        };
        let confirm = ActionIcon::new(
            "mongo-add-ok",
            IconName::Check,
            labels.add_field.clone(),
            ButtonVariant::Green,
        )
        .size(ControlSize::Xs)
        .on_click(cx.listener(|tree, _, window, cx| tree.submit_add(window, cx)));
        let cancel = ActionIcon::new(
            "mongo-add-cancel",
            IconName::X,
            labels.cancel.clone(),
            ButtonVariant::Red,
        )
        .size(ControlSize::Xs)
        .on_click(cx.listener(|tree, _, window, cx| tree.close_add(window, cx)));
        div()
            .flex_1()
            .min_w_0()
            .flex()
            .items_center()
            .gap(px(rem(theme.size, 0.25)))
            .child(boxed(&adding.name, false).w(px(rem(theme.size, 8.0))))
            .child(boxed(&adding.value, no_value).flex_1().min_w_0())
            .child(
                div()
                    .w(px(rem(theme.size, 7.0)))
                    .child(SelectInput::new(&adding.kind, labels.field_type.clone()).xs()),
            )
            .child(confirm)
            .child(cancel)
            .on_mouse_down(gpui_kit::MouseButton::Left, |_, _, cx| {
                cx.stop_propagation()
            })
            .capture_action(cx.listener(|tree, _: &Enter, window, cx| tree.submit_add(window, cx)))
            .capture_action(cx.listener(|tree, _: &Escape, window, cx| tree.close_add(window, cx)))
    }

    fn visible_lines(
        &mut self,
        range: Range<usize>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Vec<AnyElement> {
        let rows = self.rows.clone();
        let Some(visible) = rows.get(range.clone()).filter(|v| !v.is_empty()) else {
            return Vec::new();
        };
        let (first, last) = (visible[0].row(), visible[visible.len() - 1].row());
        self.source.docs.borrow_mut().keep_parsed(first..last + 1);
        self.source.load_more(last, window, cx);
        range
            .map(|at| match &rows[at] {
                item @ TreeRow::Node { .. } => self.node_line(at, item, cx),
                item @ TreeRow::Add { .. } => self.add_line(at, item, window, cx),
            })
            .collect()
    }
}

impl Render for MongoTree {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let list = v_virtual_list(
            cx.entity(),
            "mongo-tree",
            self.sizes.clone(),
            Self::visible_lines,
        )
        .track_scroll(&self.scroll)
        .size_full();
        div()
            .size_full()
            .track_focus(&self.focus)
            .map(|this| match glass::active(cx) {
                Some(_) => {
                    let panel = glass::surface(Surface::Panel, theme.mode);
                    this.relative().child(layer(panel, Corners::default()))
                }
                None => this.bg(p.surface),
            })
            .text_color(p.ink)
            .text_size(px(tokens::font_sizes(theme.size).sm))
            .child(list)
    }
}
