use gpui_kit::component::IconName;
use gpui_kit::component::color_picker::ColorPickerState;
use gpui_kit::component::input::{InputState, OtpState, TextareaState};
use gpui_kit::{
    App, AppContext, Context, Div, Entity, IntoElement, ParentElement, Render, Styled,
    Subscription, Window, div,
};
use serde_json::Value;

use super::{block, list, narrow, row, text};
use crate::gc::inputs::combobox::combobox::{ComboItem, Combobox};
use crate::gc::inputs::field_input::{
    FieldInput, FieldKind, input_state, link_color, parse_color, settle_on_blur,
};
use crate::theme::AppTheme;

const LINE_KINDS: [(FieldKind, &str); 8] = [
    (FieldKind::Text, "Text"),
    (FieldKind::Email, "Email"),
    (FieldKind::Url, "Url"),
    (FieldKind::Tel, "Tel"),
    (FieldKind::Search, "Search"),
    (FieldKind::Password, "Password"),
    (FieldKind::Number, "Number"),
    (FieldKind::Mask, "Mask"),
];

const LOCKED_COLOR: &str = "#3b82f6";

type ColorField = (Entity<InputState>, Entity<ColorPickerState>);

pub struct ComboboxSection {
    data: Value,
    // Tìm được; bắt buộc và đang lỗi; bị khoá; không xoá được.
    boxes: [Entity<Combobox>; 4],
    lines: [Entity<InputState>; 8],
    areas: [(FieldKind, Entity<TextareaState>); 2],
    pin: Entity<OtpState>,
    color: ColorField,
    // `Input` ghi `disabled` vào state, nên ô khoá cần state riêng.
    locked: Entity<InputState>,
    locked_color: ColorField,
    _settle: Subscription,
    _link: [Subscription; 2],
}

fn color_field(value: &'static str, window: &mut Window, cx: &mut App) -> ColorField {
    let input = cx.new(|cx| {
        let mut input = input_state(FieldKind::Color, window, cx);
        input.set_value(value, window, cx);
        input
    });
    let picker = cx.new(|cx| {
        let picker = ColorPickerState::new(window, cx);
        match parse_color(value) {
            Some(color) => picker.default_value(color),
            None => picker,
        }
    });
    (input, picker)
}

fn combo_boxes(
    data: &Value,
    window: &mut Window,
    cx: &mut Context<ComboboxSection>,
) -> [Entity<Combobox>; 4] {
    let items: Vec<ComboItem> = list(data, "items")
        .into_iter()
        .map(|name| ComboItem {
            value: name.clone(),
            name,
        })
        .collect();
    let long = text(data, "long");
    let new = |cx: &mut Context<Combobox>| {
        Combobox::new(items.clone(), text(data, "empty"), text(data, "clear"), cx)
            .label(text(data, "label"))
            .placeholder(text(data, "placeholder"))
    };
    let search = text(data, "search_placeholder");
    [
        cx.new(|cx| new(cx).searchable(search, window, cx)),
        cx.new(|cx| new(cx).required().error(true)),
        cx.new(|cx| new(cx).value(long.clone()).disabled(true)),
        cx.new(|cx| new(cx).value(long.clone()).not_clearable()),
    ]
}

impl ComboboxSection {
    pub fn new(data: Value, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let boxes = combo_boxes(&data, window, cx);
        let lines = LINE_KINDS.map(|(kind, _)| cx.new(|cx| input_state(kind, window, cx)));
        let areas = [FieldKind::TextArea, FieldKind::Json].map(|kind| {
            let sample = text(
                &data,
                if kind == FieldKind::Json {
                    "json"
                } else {
                    "long"
                },
            );
            let state = cx.new(|cx| {
                let mut state = TextareaState::new(window, cx).rows(3);
                state.set_value(sample, window, cx);
                state
            });
            (kind, state)
        });
        let pin = cx.new(|cx| OtpState::new(4, window, cx));
        let color = color_field("", window, cx);
        let locked = cx.new(|cx| input_state(FieldKind::Text, window, cx));
        let locked_color = color_field(LOCKED_COLOR, window, cx);
        let link = link_color(&color.0, &color.1, window, cx);
        let settle = settle_on_blur(&lines[6], window, cx);
        Self {
            data,
            boxes,
            lines,
            areas,
            pin,
            color,
            locked,
            locked_color,
            _settle: settle,
            _link: link,
        }
    }

    /// `--open combobox`: mở danh sách của ô tìm được.
    pub fn open(&self, window: &mut Window, cx: &mut Context<Self>) {
        self.boxes[0].update(cx, |combobox, cx| combobox.open(window, cx));
    }

    fn fields(&self, theme: &AppTheme) -> Div {
        let lines = LINE_KINDS
            .iter()
            .zip(&self.lines)
            .map(|((kind, name), state)| FieldInput::of(*kind, state).label(*name));
        let areas = self
            .areas
            .iter()
            .map(|(kind, state)| FieldInput::area(*kind, state).label(format!("{kind:?}")));
        narrow(theme)
            .children(lines)
            .children(areas)
            .child(FieldInput::pin(&self.pin).label("Pin"))
            .child(FieldInput::color(&self.color.0, &self.color.1).label("Color"))
    }

    fn states(&self, theme: &AppTheme) -> Div {
        let message = text(&self.data, "error");
        let label = text(&self.data, "vietnamese");
        narrow(theme)
            .child(
                FieldInput::new(&self.lines[0], IconName::Search)
                    .label(label.clone())
                    .required()
                    .message(Some(message.clone())),
            )
            .child(
                FieldInput::of(FieldKind::Text, &self.locked)
                    .label(text(&self.data, "japanese"))
                    .pill()
                    .disabled(true),
            )
            .child(FieldInput::area(FieldKind::TextArea, &self.areas[0].1).message(Some(message)))
            .child(
                FieldInput::color(&self.locked_color.0, &self.locked_color.1)
                    .label(label)
                    .disabled(true),
            )
    }
}

impl Render for ComboboxSection {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let boxes = self.boxes.iter().map(|b| b.clone().into_any_element());
        div()
            .child(block("Combobox", &theme).child(narrow(&theme).children(boxes)))
            .child(
                block("FieldInput", &theme).child(
                    row(&theme)
                        .items_start()
                        .child(self.fields(&theme))
                        .child(self.states(&theme)),
                ),
            )
    }
}
