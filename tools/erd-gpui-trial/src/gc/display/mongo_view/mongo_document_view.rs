//! Bộ xem document ba chế độ, theo `MongoDocumentView.tsx`.

use std::cell::RefCell;
use std::rc::Rc;

use gpui_kit::assets::IconName;
use gpui_kit::component::notification::NotificationType;
use gpui_kit::{
    App, AppContext, Context, Entity, IntoElement, ParentElement, Render, SharedString, Styled,
    Window, div, px,
};

use super::expansion::Expansion;
use super::mongo_docs::{DocChanges, MongoDocs};
use super::mongo_grid::MongoGrid;
use super::mongo_tree::MongoTree;
use super::mongo_value::MongoEditError;
use crate::gc::ControlSize;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::display::data_grid::data_grid::{Handler, clip, should_load_more};
use crate::gc::display::data_grid::edit::GridEdit;
use crate::gc::display::json_list::json_document_list::{JsonDocumentList, JsonLabels};
use crate::gc::inputs::segmented_control::SegmentedControl;
use crate::gc::layouts::app_toaster::show_toast;
use crate::theme::{AppTheme, UiSize, rem, tokens};

/// Chữ của bộ xem; `{count}`, `{value}`, `{type}`, `{name}` được thay khi hiện.
pub struct MongoLabels {
    pub null: SharedString,
    pub document_summary: SharedString,
    pub array_summary: SharedString,
    pub expand: SharedString,
    pub collapse: SharedString,
    pub expand_all: SharedString,
    pub collapse_all: SharedString,
    pub add_field: SharedString,
    pub delete_field: SharedString,
    pub field_name: SharedString,
    pub field_value: SharedString,
    pub field_type: SharedString,
    pub cancel: SharedString,
    pub invalid_value: SharedString,
    pub invalid_field_name: SharedString,
    pub field_exists: SharedString,
    pub copy: SharedString,
    pub copy_with_headers: SharedString,
    pub set_null: SharedString,
    pub delete_rows: SharedString,
    pub restore_rows: SharedString,
    pub state_new: SharedString,
    pub state_edited: SharedString,
    pub state_deleted: SharedString,
    /// Lưới, Cây, JSON.
    pub modes: [SharedString; 3],
}

impl MongoLabels {
    pub fn summary_document(&self, count: usize) -> String {
        self.document_summary.replace("{count}", &count.to_string())
    }

    pub fn summary_array(&self, count: usize) -> String {
        self.array_summary.replace("{count}", &count.to_string())
    }

    fn error(&self, error: &MongoEditError) -> String {
        match error {
            MongoEditError::Name => self.invalid_field_name.to_string(),
            MongoEditError::Exists { name } => self.field_exists.replace("{name}", name),
            MongoEditError::Value { value, kind } => {
                let short = clip(value, 50);
                let value = if short.len() < value.len() {
                    format!("{short}…")
                } else {
                    value.clone()
                };
                self.invalid_value
                    .replace("{type}", kind.name())
                    .replace("{value}", &value)
            }
        }
    }
}

pub struct MongoHooks {
    pub on_set_docs: Handler<DocChanges>,
    pub on_toggle_delete_rows: Handler<Vec<usize>>,
    pub on_selection_change: Handler<Vec<usize>>,
}

pub struct MongoData {
    pub rows: Rc<Vec<Option<String>>>,
    pub edit: Option<Rc<GridEdit>>,
    pub has_more: bool,
    pub loading: bool,
}

/// Phần các chế độ dùng chung; bộ xem thay nội dung khi có dữ liệu mới.
pub(super) struct Source {
    pub docs: RefCell<MongoDocs>,
    pub labels: Rc<MongoLabels>,
    pub hooks: Option<MongoHooks>,
    pub on_end_reached: Option<Handler<()>>,
    paging: std::cell::Cell<(bool, bool)>,
    requested_at: std::cell::Cell<Option<usize>>,
}

impl Source {
    pub fn editable(&self) -> bool {
        self.hooks.is_some() && self.docs.borrow().editable()
    }

    /// Gửi thay đổi và lỗi của một thao tác sửa.
    pub fn report(
        &self,
        changes: DocChanges,
        error: Option<MongoEditError>,
        window: &mut Window,
        cx: &mut App,
    ) {
        if let Some(error) = error {
            show_toast(
                NotificationType::Warning,
                self.labels.error(&error),
                window,
                cx,
            );
        }
        if let Some(hooks) = self.hooks.as_ref().filter(|_| !changes.is_empty()) {
            emit(&hooks.on_set_docs, changes, window, cx);
        }
    }

    pub fn load_more(&self, last_row: usize, window: &mut Window, cx: &mut App) {
        let Some(handler) = &self.on_end_reached else {
            return;
        };
        let docs = self.docs.borrow();
        let loaded = docs.count() - docs.new_count();
        let (has_more, loading) = self.paging.get();
        let requested = self.requested_at.get();
        let new_count = docs.new_count();
        if should_load_more(last_row, new_count, loaded, has_more, loading, requested) {
            self.requested_at.set(Some(loaded));
            emit(handler, (), window, cx);
        }
    }
}

/// Callback chạy sau khi view hiện tại xong việc, để bên nhận cập nhật lại được view.
pub(super) fn emit<A: 'static>(handler: &Handler<A>, value: A, window: &mut Window, cx: &mut App) {
    let handler = handler.clone();
    window.defer(cx, move |window, cx| handler(value, window, cx));
}

const JSON_END_THRESHOLD: usize = 20;

/// Chữ JSON to hơn chữ lưới một nấc, theo cỡ giao diện.
fn json_font_size(size: UiSize) -> f32 {
    let sizes = tokens::font_sizes(size);
    match size {
        UiSize::Small => sizes.sm,
        UiSize::Medium => sizes.md,
        UiSize::Large => sizes.lg,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ViewMode {
    Grid,
    Tree,
    Json,
}

enum Body {
    Grid(Entity<MongoGrid>),
    Tree(Entity<MongoTree>),
    Json(Entity<JsonDocumentList>),
}

pub struct MongoDocumentView {
    source: Rc<Source>,
    data: MongoData,
    mode: ViewMode,
    body: Body,
    /// Lưới và cây nhớ trạng thái mở riêng, giữ qua lần đổi chế độ.
    grid_open: Rc<RefCell<Expansion>>,
    tree_open: Rc<RefCell<Expansion>>,
}

fn new_docs(data: &MongoData) -> MongoDocs {
    MongoDocs::new(data.rows.clone(), data.edit.as_deref().cloned())
}

impl MongoDocumentView {
    pub fn new(
        data: MongoData,
        labels: MongoLabels,
        hooks: Option<MongoHooks>,
        on_end_reached: Option<Handler<()>>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let source = Rc::new(Source {
            docs: RefCell::new(new_docs(&data)),
            labels: Rc::new(labels),
            hooks,
            on_end_reached,
            paging: std::cell::Cell::new((data.has_more, data.loading)),
            requested_at: std::cell::Cell::new(None),
        });
        let grid_open = Rc::default();
        let body = Body::Grid(
            cx.new(|cx| MongoGrid::new(source.clone(), Rc::clone(&grid_open), window, cx)),
        );
        Self {
            source,
            data,
            mode: ViewMode::Grid,
            body,
            grid_open,
            tree_open: Rc::default(),
        }
    }

    pub fn set_data(&mut self, data: MongoData, cx: &mut Context<Self>) {
        *self.source.docs.borrow_mut() = new_docs(&data);
        self.source.paging.set((data.has_more, data.loading));
        self.data = data;
        match &self.body {
            Body::Grid(grid) => grid.update(cx, MongoGrid::refresh),
            Body::Tree(tree) => tree.update(cx, MongoTree::refresh),
            Body::Json(list) => {
                let (rows, edit) = (self.data.rows.clone(), self.data.edit.clone());
                list.update(cx, |list, cx| list.set_data(rows, edit, cx));
            }
        }
        cx.notify();
    }

    fn set_mode(&mut self, mode: ViewMode, window: &mut Window, cx: &mut Context<Self>) {
        if mode == self.mode {
            return;
        }
        self.mode = mode;
        if let Some(hooks) = &self.source.hooks {
            emit(&hooks.on_selection_change, Vec::new(), window, cx);
        }
        let source = self.source.clone();
        self.body = match mode {
            ViewMode::Grid => {
                let open = self.grid_open.clone();
                Body::Grid(cx.new(|cx| MongoGrid::new(source, open, window, cx)))
            }
            ViewMode::Tree => {
                let open = self.tree_open.clone();
                Body::Tree(cx.new(|cx| MongoTree::new(source, open, window, cx)))
            }
            ViewMode::Json => Body::Json(cx.new(|cx| self.json_list(cx))),
        };
        cx.notify();
    }

    /// Sang chế độ Cây, mở hết và mở sẵn một ô sửa; cho `--open` của gallery.
    pub fn open_sample(&mut self, edit: bool, window: &mut Window, cx: &mut Context<Self>) {
        self.set_mode(ViewMode::Tree, window, cx);
        self.set_all(true, cx);
        if let Body::Tree(tree) = &self.body {
            tree.update(cx, |tree, cx| tree.open_first(edit, window, cx));
        }
    }

    fn json_list(&self, cx: &mut Context<JsonDocumentList>) -> JsonDocumentList {
        let labels = &self.source.labels;
        let labels = JsonLabels {
            null: labels.null.clone(),
            new: labels.state_new.clone(),
            edited: labels.state_edited.clone(),
            deleted: labels.state_deleted.clone(),
        };
        let source = self.source.clone();
        let on_visible = Rc::new(move |row, window: &mut Window, cx: &mut App| {
            let count = source.docs.borrow().count();
            if row + JSON_END_THRESHOLD >= count {
                source.load_more(count, window, cx);
            }
        });
        JsonDocumentList::new(self.data.rows.clone(), self.data.edit.clone(), labels, cx)
            .on_last_visible(on_visible)
    }

    fn set_all(&mut self, all: bool, cx: &mut Context<Self>) {
        let open = Expansion {
            all,
            ..Expansion::default()
        };
        match &self.body {
            Body::Grid(grid) => {
                *self.grid_open.borrow_mut() = open;
                grid.update(cx, MongoGrid::refresh);
            }
            Body::Tree(tree) => {
                *self.tree_open.borrow_mut() = open;
                tree.update(cx, MongoTree::refresh);
            }
            Body::Json(_) => {}
        }
    }

    fn expand_button(&self, all: bool, cx: &mut Context<Self>) -> ActionIcon {
        let labels = &self.source.labels;
        let (id, icon, label) = if all {
            ("mongo-expand", IconName::UnfoldVertical, &labels.expand_all)
        } else {
            (
                "mongo-collapse",
                IconName::FoldVertical,
                &labels.collapse_all,
            )
        };
        let view = cx.entity();
        ActionIcon::new(id, icon, label.clone(), ButtonVariant::Quiet)
            .size(ControlSize::Sm)
            .icon_rem(1.0)
            .on_click(move |_, _, cx| view.update(cx, |view, cx| view.set_all(all, cx)))
    }

    fn footer(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let view = cx.entity();
        let modes = self.source.labels.modes.to_vec();
        let selected = self.mode as usize;
        let buttons = (self.mode != ViewMode::Json)
            .then(|| [self.expand_button(true, cx), self.expand_button(false, cx)]);
        div()
            .flex()
            .flex_none()
            .justify_end()
            .items_center()
            .gap(px(rem(theme.size, 0.25)))
            .p(px(rem(theme.size, 0.25)))
            .border_t_1()
            .border_color(p.hairline)
            .children(buttons.into_iter().flatten())
            .child(
                SegmentedControl::new("mongo-mode", modes, selected).on_change(
                    move |index, window, cx| {
                        let mode = [ViewMode::Grid, ViewMode::Tree, ViewMode::Json][index];
                        view.update(cx, |view, cx| view.set_mode(mode, window, cx));
                    },
                ),
            )
    }
}

impl Render for MongoDocumentView {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let body = match &self.body {
            Body::Grid(grid) => div().child(grid.clone()),
            Body::Tree(tree) => div().child(tree.clone()),
            Body::Json(list) => {
                let size = json_font_size(cx.global::<AppTheme>().size);
                list.update(cx, |list, _| list.set_font_size(size));
                div().child(list.clone())
            }
        };
        div()
            .size_full()
            .flex()
            .flex_col()
            .child(body.flex_1().min_h_0())
            .child(self.footer(cx))
    }
}
