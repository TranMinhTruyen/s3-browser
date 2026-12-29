use std::cell::RefCell;
use std::rc::Rc;

use gpui_kit::component::tooltip::Tooltip;
use gpui_kit::{
    App, AppContext, ElementId, Empty, Font, InteractiveElement, IntoElement, ParentElement,
    Pixels, RenderOnce, SharedString, StatefulInteractiveElement, Styled, TextRun, Window, canvas,
    div,
};

use crate::gc::TOOLTIP_DELAY;

pub fn is_truncated(text_width: f32, available_width: f32) -> bool {
    text_width > available_width + 0.5
}

/// Chỗ và font của khung hình gần nhất, để đo chữ khi mở tooltip.
struct Layout {
    width: Pixels,
    font: Font,
    font_size: Pixels,
}

/// Một dòng, cắt ba chấm, tooltip đủ chữ khi bị cắt.
#[derive(IntoElement)]
pub struct TruncatedText {
    id: ElementId,
    text: SharedString,
}

impl TruncatedText {
    pub fn new(id: impl Into<ElementId>, text: impl Into<SharedString>) -> Self {
        Self {
            id: id.into(),
            text: text.into(),
        }
    }
}

impl RenderOnce for TruncatedText {
    fn render(self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let layout = window
            .use_keyed_state(self.id.clone(), cx, |_, _| {
                Rc::new(RefCell::new(None::<Layout>))
            })
            .read(cx)
            .clone();
        let record = layout.clone();
        let probe = canvas(
            move |bounds, window, _| {
                let style = window.text_style();
                *record.borrow_mut() = Some(Layout {
                    width: bounds.size.width,
                    font: style.font(),
                    font_size: style.font_size.to_pixels(window.rem_size()),
                });
            },
            |_, _, _, _| {},
        )
        .absolute()
        .top_0()
        .left_0()
        .size_full();
        let text = self.text.clone();
        div()
            .id(self.id)
            .relative()
            .min_w_0()
            .max_w_full()
            .child(div().truncate().child(self.text))
            .child(probe)
            .tooltip(move |window, cx| {
                let cut = layout
                    .borrow()
                    .as_ref()
                    .is_some_and(|layout| overflows(&text, layout, window));
                if cut {
                    Tooltip::new(text.clone()).build(window, cx)
                } else {
                    cx.new(|_| Empty).into()
                }
            })
            .tooltip_show_delay(TOOLTIP_DELAY)
    }
}

fn overflows(text: &str, layout: &Layout, window: &mut Window) -> bool {
    // `shape_line` không nhận xuống dòng.
    let line: SharedString = text.replace('\n', " ").into();
    let run = TextRun {
        len: line.len(),
        font: layout.font.clone(),
        color: Default::default(),
        background_color: None,
        underline: None,
        strikethrough: None,
    };
    let shaped = window
        .text_system()
        .shape_line(line, layout.font_size, &[run], None);
    is_truncated(f32::from(shaped.width), f32::from(layout.width))
}
