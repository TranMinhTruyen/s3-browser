use std::rc::Rc;

use gpui_kit::component::{Icon, IconName, Sizable};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, FontWeight, InteractiveElement, IntoElement, ParentElement, RenderOnce, SharedString,
    StatefulInteractiveElement, Styled, UniformListScrollHandle, Window, div, px, uniform_list,
};

use super::combobox::ComboItem;
use crate::gc::display::truncated_text::TruncatedText;
use crate::theme::{AppTheme, rem, tokens};

const MAX_HEIGHT: f32 = 250.0;

pub type PickHandler = Rc<dyn Fn(usize, &mut Window, &mut App)>;

/// Danh sách mục của `Combobox`, chỉ dựng các dòng đang thấy.
#[derive(IntoElement)]
pub struct ComboboxOptions {
    pub items: Rc<[ComboItem]>,
    /// Chỉ số trong `items` của các mục khớp từ khoá.
    pub matches: Rc<[usize]>,
    pub selected: Option<SharedString>,
    /// Vị trí trong `matches` đang được phím mũi tên trỏ tới.
    pub highlighted: usize,
    pub scroll: UniformListScrollHandle,
    pub empty_text: SharedString,
    /// Nhận chỉ số trong `items`.
    pub on_pick: PickHandler,
}

impl ComboboxOptions {
    fn row(&self, position: usize, theme: AppTheme) -> impl IntoElement + use<> {
        let p = tokens::palette(theme.mode);
        let index = self.matches[position];
        let item = &self.items[index];
        let active = self.selected.as_ref() == Some(&item.value);
        let (bg, hover) = if active {
            (tokens::fade(p.accent, 0.12), tokens::fade(p.accent, 0.18))
        } else if position == self.highlighted {
            (p.fill, p.fill)
        } else {
            (p.surface, p.fill)
        };
        let check = active.then(|| Icon::new(IconName::Check).with_size(px(rem(theme.size, 0.75))));
        let on_pick = self.on_pick.clone();
        div()
            .id(index)
            .flex()
            .items_center()
            .gap(px(rem(theme.size, 0.5)))
            .h(px(rem(theme.size, 2.0)))
            .w_full()
            .px(px(rem(theme.size, 0.625)))
            .cursor_pointer()
            .bg(bg)
            .hover(move |style| style.bg(hover))
            .when(active, |this| this.font_weight(FontWeight::SEMIBOLD))
            .children(check)
            .child(TruncatedText::new(("option", index), item.name.clone()))
            .on_click(move |_, window, cx| on_pick(index, window, cx))
    }
}

impl RenderOnce for ComboboxOptions {
    fn render(self, _: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let count = self.matches.len();
        if count == 0 {
            return div()
                .p(px(rem(theme.size, 0.625)))
                .text_color(tokens::palette(theme.mode).muted)
                .child(self.empty_text)
                .into_any_element();
        }
        let height = (count as f32 * rem(theme.size, 2.0)).min(MAX_HEIGHT);
        let scroll = self.scroll.clone();
        uniform_list("options", count, move |range, _, _| {
            range.map(|position| self.row(position, theme)).collect()
        })
        .track_scroll(&scroll)
        .h(px(height))
        .w_full()
        .into_any_element()
    }
}
