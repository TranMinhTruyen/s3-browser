//! Danh sách document dạng JSON chỉ đọc, theo `JsonDocumentList.tsx`.
//! Hàng tự vẽ: cao theo số dòng JSON (tối đa 15, hơn thì cuộn trong hộp).

use std::ops::Range;
use std::rc::Rc;

use gpui_kit::component::scroll::ScrollableElement;
use gpui_kit::component::tooltip::Tooltip;
use gpui_kit::component::{ActiveTheme, VirtualListScrollHandle, v_virtual_list};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, Context, Corners, InteractiveElement, IntoElement, ParentElement, Pixels, Render,
    SharedString, Size, StatefulInteractiveElement, Styled, Window, div, px, size,
};

use crate::gc::display::data_grid::data_grid::Handler;
use crate::gc::display::data_grid::edit::GridEdit;
use crate::gc::display::mongo_view::mongo_value::format_relaxed;
use crate::gc::glass::layer;
use crate::theme::glass::{self, Surface};
use crate::theme::{AppTheme, rem, tokens};

const MAX_ROWS: usize = 15;

pub struct JsonLabels {
    pub null: SharedString,
    pub new: SharedString,
    pub edited: SharedString,
    pub deleted: SharedString,
}

fn new_count(edit: Option<&GridEdit>) -> usize {
    edit.map_or(0, |edit| edit.new_rows.len())
}

/// Document (JSON thô) của hàng `row`; hàng mới đứng trước `rows`.
fn raw_of<'a>(
    rows: &'a [Option<String>],
    edit: Option<&'a GridEdit>,
    row: usize,
) -> Option<&'a str> {
    let Some(loaded) = row.checked_sub(new_count(edit)) else {
        let new = edit?.new_rows[row].first()?;
        return Some(new.as_deref().unwrap_or("{}"));
    };
    let edited = edit.and_then(|edit| edit.edited.get(&loaded)?.get(&0));
    edited.map_or_else(|| rows.get(loaded)?.as_deref(), |value| value.as_deref())
}

/// `None` là giá trị null.
fn json_text(raw: Option<&str>) -> Option<String> {
    raw.map(format_relaxed)
}

fn line_count(text: Option<&str>) -> u8 {
    text.map_or(1, |text| text.lines().take(MAX_ROWS).count().max(1)) as u8
}

pub struct JsonDocumentList {
    rows: Rc<Vec<Option<String>>>,
    edit: Option<Rc<GridEdit>>,
    labels: JsonLabels,
    font_size: Option<f32>,
    on_last_visible: Option<Handler<usize>>,
    /// Số dòng mỗi hộp, tính một lần cho mỗi bộ dữ liệu.
    lines: Vec<u8>,
    sizes: Rc<Vec<Size<Pixels>>>,
    line_height: Pixels,
    scroll: VirtualListScrollHandle,
}

impl JsonDocumentList {
    pub fn new(
        rows: Rc<Vec<Option<String>>>,
        edit: Option<Rc<GridEdit>>,
        labels: JsonLabels,
        cx: &mut Context<Self>,
    ) -> Self {
        let mut list = Self {
            rows: Rc::default(),
            edit: None,
            labels,
            font_size: None,
            on_last_visible: None,
            lines: Vec::new(),
            sizes: Rc::default(),
            line_height: Pixels::ZERO,
            scroll: VirtualListScrollHandle::new(),
        };
        list.set_data(rows, edit, cx);
        list
    }

    /// px; bỏ trống thì theo cỡ chữ `sm` của giao diện.
    pub fn set_font_size(&mut self, size: f32) {
        self.font_size = Some(size);
    }

    pub fn on_last_visible(mut self, handler: Handler<usize>) -> Self {
        self.on_last_visible = Some(handler);
        self
    }

    pub fn set_data(
        &mut self,
        rows: Rc<Vec<Option<String>>>,
        edit: Option<Rc<GridEdit>>,
        cx: &mut Context<Self>,
    ) {
        let count = rows.len() + new_count(edit.as_deref());
        self.lines = (0..count)
            .map(|row| line_count(json_text(raw_of(&rows, edit.as_deref(), row)).as_deref()))
            .collect();
        self.rows = rows;
        self.edit = edit;
        self.line_height = Pixels::ZERO;
        cx.notify();
    }

    fn measure(&mut self, line_height: Pixels, theme: &AppTheme) {
        if line_height == self.line_height {
            return;
        }
        // Đệm hàng .25rem, đệm hộp .25rem mỗi phía, viền hộp và viền hàng.
        let extra = px(rem(theme.size, 1.0) + 3.0);
        self.line_height = line_height;
        self.sizes = Rc::new(
            self.lines
                .iter()
                .map(|&lines| size(px(0.0), line_height * f32::from(lines) + extra))
                .collect(),
        );
    }

    fn row_state(&self, row: usize, theme: &AppTheme) -> Option<(gpui_kit::Hsla, SharedString)> {
        let edit = self.edit.as_deref()?;
        let p = tokens::palette(theme.mode);
        let Some(loaded) = row.checked_sub(edit.new_rows.len()) else {
            return Some((p.row_new, self.labels.new.clone()));
        };
        if edit.deleted.contains(&loaded) {
            Some((p.red, self.labels.deleted.clone()))
        } else if edit.edited.contains_key(&loaded) {
            Some((p.row_edited, self.labels.edited.clone()))
        } else {
            None
        }
    }

    fn row(&self, row: usize, font: Pixels, cx: &mut Context<Self>) -> AnyElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let text = json_text(raw_of(&self.rows, self.edit.as_deref(), row));
        let state = self.row_state(row, &theme);
        let deleted = self.edit.as_ref().is_some_and(|e| {
            row.checked_sub(e.new_rows.len())
                .is_some_and(|loaded| e.deleted.contains(&loaded))
        });
        let gutter = div()
            .id(("json-gutter", row))
            .flex_none()
            .w(px(rem(theme.size, 3.0)))
            .flex()
            .justify_end()
            .text_color(state.as_ref().map_or(p.muted, |(color, _)| *color))
            .child((row + 1).to_string())
            .when_some(state, |this, (_, title)| {
                this.tooltip(move |window, cx| Tooltip::new(title.clone()).build(window, cx))
            });
        let body = match text {
            None => div()
                .italic()
                .text_color(p.muted)
                .child(self.labels.null.clone()),
            Some(text) => div()
                .font_family(cx.theme().mono_font_family.clone())
                .whitespace_nowrap()
                .children(
                    text.lines()
                        .map(|line| div().h(self.line_height).child(line.to_owned())),
                ),
        };
        div()
            .size_full()
            .flex()
            .items_start()
            .gap(px(rem(theme.size, 0.5)))
            .px(px(rem(theme.size, 0.5)))
            .py(px(rem(theme.size, 0.25)))
            .border_b_1()
            .border_color(p.hairline)
            .text_size(font)
            .line_height(self.line_height)
            .when(deleted, |this| this.opacity(0.5))
            .child(gutter)
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .h_full()
                    .rounded(px(tokens::radii(theme.size).md))
                    .border_1()
                    .border_color(p.line)
                    .bg(p.surface)
                    .child(
                        div()
                            .id(("json-box", row))
                            .size_full()
                            .overflow_scroll()
                            .px(px(rem(theme.size, 0.5)))
                            .py(px(rem(theme.size, 0.25)))
                            .child(body),
                    ),
            )
            .into_any_element()
    }

    fn visible(
        &mut self,
        range: Range<usize>,
        font: Pixels,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Vec<AnyElement> {
        if let Some(last) = range.clone().last()
            && let Some(handler) = self.on_last_visible.clone()
        {
            window.defer(cx, move |window, cx| handler(last, window, cx));
        }
        range.map(|row| self.row(row, font, cx)).collect()
    }
}

impl Render for JsonDocumentList {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let font = self
            .font_size
            .unwrap_or_else(|| tokens::font_sizes(theme.size).sm);
        self.measure(px((font * 1.5).round()), &theme);
        let font = px(font);
        div()
            .id("json-list")
            .relative()
            .size_full()
            .map(|this| match glass::active(cx) {
                Some(_) => {
                    let panel = glass::surface(Surface::Panel, theme.mode);
                    this.child(layer(panel, Corners::default()))
                }
                None => this.bg(p.chrome),
            })
            .text_color(p.ink)
            .on_scroll(|_, _, cx| cx.stop_propagation())
            .child(
                v_virtual_list(
                    cx.entity(),
                    "json-rows",
                    self.sizes.clone(),
                    move |list, range, window, cx| list.visible(range, font, window, cx),
                )
                .track_scroll(&self.scroll),
            )
            .vertical_scrollbar(&self.scroll)
    }
}
