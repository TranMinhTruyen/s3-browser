//! Toolbar and object list. Separate cached views: pan, zoom and drag only rebuild the diagram.

use std::{cell::Cell, rc::Rc};

use gpui_kit::assets::IconName as FullIcon;
use gpui_kit::component::{
    IconName, VirtualListScrollHandle, input::InputState, scroll::ScrollableElement as _,
    v_virtual_list,
};
use gpui_kit::prelude::*;
use gpui_kit::{
    AnyElement, Context, Entity, Pixels, Size, Subscription, WeakEntity, Window, div, px, size,
};

use super::{
    screen::Screen,
    search::{ListRow as SearchRow, SearchIndex},
    selection::Selection,
};
use crate::{
    gc::{
        ControlSize,
        buttons::{ButtonVariant, action_icon::ActionIcon, button::Button},
        display::list_row::ListRow,
        inputs::field_input::{FieldInput, on_committed_change},
    },
    schema::Schema,
    theme::{
        AppTheme, UiMode, UiSize, even_px, rem,
        tokens::{font_sizes, palette},
    },
};

/// The cached toolbar needs its height up front: two paddings, a small button, the bottom border.
pub fn toolbar_height(size: UiSize) -> f32 {
    2.0 * rem(size, 0.5) + even_px(rem(size, 2.25)) + 1.0
}

// The click handlers below update `Screen` through a plain closure, never `cx.listener`:
// `Screen` updates these views in turn, which panics while one of them is already updating.
pub struct Toolbar {
    pub(super) screen: WeakEntity<Screen>,
}

impl Render for Toolbar {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let AppTheme { mode, size, .. } = *cx.global::<AppTheme>();
        let p = palette(mode);
        let (icon, label, other) = match mode {
            UiMode::Light => (IconName::Moon, "Dark theme", UiMode::Dark),
            UiMode::Dark => (IconName::Sun, "Light theme", UiMode::Light),
        };
        let sizes = [
            ("Small", UiSize::Small),
            ("Medium", UiSize::Medium),
            ("Large", UiSize::Large),
        ]
        .map(|(name, value)| {
            let variant = if value == size {
                ButtonVariant::Filled
            } else {
                ButtonVariant::Quiet
            };
            let screen = self.screen.clone();
            Button::new(name, name, variant)
                .size(ControlSize::Sm)
                .on_click(move |_, window, cx| {
                    screen
                        .update(cx, |screen, cx| screen.set_theme(mode, value, window, cx))
                        .ok();
                })
        });
        let screen = self.screen.clone();
        div()
            .flex()
            .items_center()
            .justify_end()
            .size_full()
            .gap(px(rem(size, 0.5)))
            .p(px(rem(size, 0.5)))
            .bg(p.chrome)
            .border_b_1()
            .border_color(p.hairline)
            .children(sizes)
            .child(
                ActionIcon::new("theme", icon, label, ButtonVariant::Quiet).on_click(
                    move |_, window, cx| {
                        screen
                            .update(cx, |screen, cx| screen.set_theme(other, size, window, cx))
                            .ok();
                    },
                ),
            )
    }
}

pub struct Sidebar {
    screen: WeakEntity<Screen>,
    schema: Rc<Schema>,
    /// Shared with `Screen` and the canvas renderers.
    selection: Rc<Cell<Selection>>,
    index: SearchIndex,
    pub(super) rows: Rc<Vec<SearchRow>>,
    row_sizes: Rc<Vec<Size<Pixels>>>,
    list_scroll: VirtualListScrollHandle,
    query: Entity<InputState>,
    _query_changes: Subscription,
}

impl Sidebar {
    pub(super) fn new(
        screen: WeakEntity<Screen>,
        schema: Rc<Schema>,
        selection: Rc<Cell<Selection>>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let query =
            cx.new(|cx| InputState::new(window, cx).placeholder("Search tables and foreign keys"));
        let query_changes = on_committed_change(&query, cx, |sidebar: &mut Self, value, cx| {
            sidebar.set_rows(sidebar.index.search(&value), cx);
        });
        let index = SearchIndex::new(&schema);
        let rows = index.search("");
        let mut sidebar = Sidebar {
            screen,
            schema,
            selection,
            index,
            rows: Rc::default(),
            row_sizes: Rc::default(),
            list_scroll: VirtualListScrollHandle::new(),
            query,
            _query_changes: query_changes,
        };
        sidebar.set_rows(rows, cx);
        sidebar
    }

    pub(super) fn set_rows(&mut self, rows: Vec<SearchRow>, cx: &mut Context<Self>) {
        let height = px(rem(cx.global::<AppTheme>().size, 2.0));
        self.row_sizes = Rc::new(vec![size(px(0.0), height); rows.len()]);
        self.rows = Rc::new(rows);
        cx.notify();
    }

    fn list_row(&self, row: SearchRow, cx: &mut Context<Self>) -> AnyElement {
        let theme = *cx.global::<AppTheme>();
        let group = |label: &str, count: usize| {
            div()
                .flex()
                .items_center()
                .h(px(rem(theme.size, 2.0)))
                .px(px(rem(theme.size, 0.75)))
                .text_size(px(font_sizes(theme.size).xs))
                .font_weight(gpui_kit::FontWeight::SEMIBOLD)
                .text_color(palette(theme.mode).muted)
                .child(format!("{label} ({count})"))
                .into_any_element()
        };
        let (id, icon, name, selection): (_, FullIcon, _, _) = match row {
            SearchRow::TableGroup { count } => return group("Tables", count),
            SearchRow::ForeignKeyGroup { count } => return group("Foreign keys", count),
            SearchRow::Table(i) => (
                ("table", i),
                FullIcon::Table2,
                self.schema.tables[i].name.clone(),
                Selection::Table(i),
            ),
            SearchRow::ForeignKey(i) => (
                ("foreign-key", i),
                FullIcon::Spline,
                self.schema.foreign_keys[i].name.clone(),
                Selection::ForeignKey(i),
            ),
        };
        let screen = self.screen.clone();
        ListRow::new(id, icon, name)
            .selected(self.selection.get() == selection)
            .on_click(move |_, window, cx| {
                screen
                    .update(cx, |screen, cx| screen.select(selection, true, window, cx))
                    .ok();
            })
            .into_any_element()
    }
}

impl Render for Sidebar {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let AppTheme { mode, size, .. } = *cx.global::<AppTheme>();
        let p = palette(mode);
        let list = v_virtual_list(
            cx.entity().clone(),
            "objects",
            self.row_sizes.clone(),
            |sidebar, range, _, cx| {
                range
                    .map(|index| sidebar.list_row(sidebar.rows[index], cx))
                    .collect::<Vec<_>>()
            },
        )
        .track_scroll(&self.list_scroll);
        div()
            .flex()
            .flex_col()
            .size_full()
            .gap(px(rem(size, 0.5)))
            .pt(px(rem(size, 0.75)))
            .bg(p.chrome)
            .border_r_1()
            .border_color(p.hairline)
            .child(
                div().px(px(rem(size, 0.75))).child(
                    FieldInput::new(&self.query, IconName::Search)
                        .pill()
                        .cleanable("Clear"),
                ),
            )
            .child(
                div()
                    .relative()
                    .flex_1()
                    .min_h_0()
                    .child(list)
                    .vertical_scrollbar(&self.list_scroll),
            )
    }
}
