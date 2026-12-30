use gpui_kit::component::color_picker::{ColorPicker, ColorPickerEvent, ColorPickerState};
use gpui_kit::component::input::{
    Input, InputEvent, InputState, NumberInput, OtpInput, OtpState, Textarea, TextareaState,
};
use gpui_kit::component::{Disableable, Icon, IconName, Sizable};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, Context, Div, Entity, Focusable, Hsla, IntoElement, ParentElement, RenderOnce,
    Rgba, SharedString, Styled, Subscription, Window, div, px, rgba,
};

use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::{ComponentStyle, ControlSize, VisualState};
use crate::theme::{AppTheme, even_px, rem, tokens};

pub fn style(pill: bool, state: VisualState, theme: &AppTheme) -> ComponentStyle {
    let p = tokens::palette(theme.mode);
    let (bg, fg, border, opacity) = if state.disabled {
        (p.disabled_bg, p.line, p.input_border, 0.6)
    } else if state.error {
        (p.input_bg, p.danger, p.danger, 1.0)
    } else if state.focused {
        (p.input_bg, p.ink, p.accent_fill, 1.0)
    } else {
        (p.input_bg, p.ink, p.input_border, 1.0)
    };
    let height = even_px(rem(theme.size, 2.25));
    let radii = tokens::radii(theme.size);
    ComponentStyle {
        bg,
        fg,
        border,
        border_width: 1.0,
        height,
        radius: if pill { radii.pill } else { radii.md },
        font_size: tokens::font_sizes(theme.size).sm,
        padding_x: height / 3.0,
        opacity,
    }
}

/// Các loại của `FieldInput` bên React.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum FieldKind {
    Text,
    Email,
    Url,
    Tel,
    Search,
    TextArea,
    Password,
    Number,
    Json,
    Mask,
    Pin,
    Color,
}

/// Lọc lúc đang gõ: ô số chỉ nhận dạng dở của một số thập phân, loại khác nhận hết.
pub fn accepts(kind: FieldKind, text: &str) -> bool {
    if kind != FieldKind::Number {
        return true;
    }
    let unsigned = text.strip_prefix('-').unwrap_or(text);
    let (int, frac) = unsigned.split_once('.').unwrap_or((unsigned, ""));
    int.bytes().chain(frac.bytes()).all(|b| b.is_ascii_digit())
}

pub fn shows_error(kind: FieldKind) -> bool {
    !matches!(kind, FieldKind::Pin | FieldKind::Color)
}

/// Dọn số lúc rời ô. Xử lý trên chuỗi để không mất chữ số như khi qua `f64`.
pub fn settle_number(text: &str) -> String {
    if !text.bytes().any(|b| b.is_ascii_digit()) {
        return String::new();
    }
    let (sign, unsigned) = match text.strip_prefix('-') {
        Some(rest) => ("-", rest),
        None => ("", text),
    };
    let (int, frac) = match unsigned.split_once('.') {
        Some((int, frac)) => (int, Some(frac)),
        None => (unsigned, None),
    };
    // Như React: từ 15 chữ số thập phân thì giữ nguyên.
    if frac.is_some_and(|frac| frac.len() >= 15) {
        return text.to_owned();
    }
    let int = match int.trim_start_matches('0') {
        "" => "0",
        int => int,
    };
    match frac.map(|frac| (frac, frac.trim_end_matches('0'))) {
        None => format!("{sign}{int}"),
        Some(("", _)) => format!("{sign}{int}."),
        Some((_, "")) => format!("{sign}{int}"),
        Some((_, frac)) => format!("{sign}{int}.{frac}"),
    }
}

/// Hex 3, 4, 6 hoặc 8 chữ số, có hoặc không có `#`.
pub fn parse_color(text: &str) -> Option<Hsla> {
    let hex = text.strip_prefix('#').unwrap_or(text);
    // `from_str_radix` nhận cả dấu `+`.
    if !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    let full: String = match hex.len() {
        3 | 4 => hex.chars().flat_map(|c| [c, c]).collect(),
        6 | 8 => hex.to_owned(),
        _ => return None,
    };
    let value = u32::from_str_radix(&full, 16).ok()?;
    let value = if full.len() == 6 {
        value << 8 | 0xff
    } else {
        value
    };
    Some(rgba(value).into())
}

/// `#rrggbb`, thêm `aa` khi trong mờ.
pub fn color_text(color: Hsla) -> String {
    let c = Rgba::from(color);
    let [r, g, b, a] = [c.r, c.g, c.b, c.a].map(|channel| (channel * 255.0).round() as u8);
    if a < 255 {
        format!("#{r:02x}{g:02x}{b:02x}{a:02x}")
    } else {
        format!("#{r:02x}{g:02x}{b:02x}")
    }
}

/// Chữ của ô màu lúc rời ô: chữ sai về màu đang chọn.
pub fn settle_color(text: &str, picked: Option<Hsla>) -> String {
    if text.trim().is_empty() || parse_color(text).is_some() {
        return text.to_owned();
    }
    picked.map(color_text).unwrap_or_default()
}

/// State của ô một dòng, đã gắn luật của `kind`.
pub fn input_state(
    kind: FieldKind,
    window: &mut Window,
    cx: &mut Context<InputState>,
) -> InputState {
    InputState::new(window, cx)
        .masked(kind == FieldKind::Password)
        .validate(move |text, _| accepts(kind, text))
}

/// Ô số: dọn chữ lúc rời ô rồi báo `Change`.
pub fn settle_on_blur<V: 'static>(
    state: &Entity<InputState>,
    window: &mut Window,
    cx: &mut Context<V>,
) -> Subscription {
    cx.subscribe_in(state, window, |_, state, event: &InputEvent, window, cx| {
        if !matches!(event, InputEvent::Blur) {
            return;
        }
        let settled = settle_number(&state.read(cx).value());
        write_text(state, settled, window, cx);
    })
}

/// Thay chữ trong ô và báo `Change`, vì `set_value` không tự phát.
fn write_text(state: &Entity<InputState>, text: String, window: &mut Window, cx: &mut App) {
    state.update(cx, |input, cx| {
        if text != input.value().as_ref() {
            input.set_value(text, window, cx);
            cx.emit(InputEvent::Change);
        }
    });
}

/// Nối ô chữ với bảng màu theo cả hai chiều.
pub fn link_color<V: 'static>(
    input: &Entity<InputState>,
    picker: &Entity<ColorPickerState>,
    window: &mut Window,
    cx: &mut Context<V>,
) -> [Subscription; 2] {
    let linked = picker.clone();
    let typed = cx.subscribe_in(
        input,
        window,
        move |_, input, event: &InputEvent, window, cx| match event {
            InputEvent::Change if !input.read(cx).is_composing() => {
                preview_typed(&linked, &input.read(cx).value(), window, cx);
            }
            InputEvent::Blur => {
                let picked = linked.read(cx).value();
                let settled = settle_color(&input.read(cx).value(), picked);
                write_text(input, settled, window, cx);
            }
            _ => {}
        },
    );
    let target = input.clone();
    let picked = cx.subscribe_in(
        picker,
        window,
        move |_, _, event: &ColorPickerEvent, window, cx| {
            let ColorPickerEvent::Change(color) = event;
            if let Some(color) = color {
                write_text(&target, color_text(*color), window, cx);
            }
        },
    );
    [typed, picked]
}

/// Chữ đang gõ vào bảng màu: chữ dở thì để yên.
fn preview_typed(picker: &Entity<ColorPickerState>, text: &str, window: &mut Window, cx: &mut App) {
    let color = parse_color(text);
    if color.is_none() && !text.trim().is_empty() {
        return;
    }
    // Cùng màu thì không ghi lại, để khỏi đè thanh trượt đang kéo.
    if color.map(color_text) == picker.read(cx).value().map(color_text) {
        return;
    }
    picker.update(cx, |picker, cx| match color {
        Some(color) => picker.set_value(color, window, cx),
        None => picker.clear_value(window, cx),
    });
}

/// Báo giá trị mới, bỏ qua lúc bộ gõ còn đang ghép chữ.
pub fn on_committed_change<V: 'static>(
    state: &Entity<InputState>,
    cx: &mut Context<V>,
    on_change: impl Fn(&mut V, SharedString, &mut Context<V>) + 'static,
) -> Subscription {
    cx.subscribe(state, move |view, state, event: &InputEvent, cx| {
        if matches!(event, InputEvent::Change) && !state.read(cx).is_composing() {
            let value = state.read(cx).value();
            on_change(view, value, cx);
        }
    })
}

// Nút riêng vì `Input::cleanable` không nhận tooltip.
fn clear_button(state: Entity<InputState>, label: SharedString) -> ActionIcon {
    ActionIcon::new("clear", IconName::Close, label, ButtonVariant::Quiet)
        .size(ControlSize::Xs)
        .pill()
        .on_click(move |_, window, cx| {
            state.update(cx, |input, cx| {
                input.set_value("", window, cx);
                // `set_value` không phát `Change`.
                cx.emit(InputEvent::Change);
                input.focus(window, cx);
            });
        })
}

enum Control {
    Line {
        state: Entity<InputState>,
        kind: FieldKind,
        icon: Option<IconName>,
    },
    Area(FieldKind, Entity<TextareaState>),
    Pin(Entity<OtpState>),
    Color(Entity<InputState>, Entity<ColorPickerState>),
}

/// Ô nhập kèm nhãn và chữ lỗi.
#[derive(IntoElement)]
pub struct FieldInput {
    control: Control,
    pill: bool,
    clear_label: Option<SharedString>,
    disabled: bool,
    error: bool,
    label: Option<SharedString>,
    required: bool,
    message: Option<SharedString>,
}

impl FieldInput {
    /// Ô chữ có icon trước.
    pub fn new(state: &Entity<InputState>, icon: IconName) -> Self {
        Self::with(Control::Line {
            state: state.clone(),
            kind: FieldKind::Text,
            icon: Some(icon),
        })
    }

    /// Ô một dòng; `state` tạo bằng `input_state` cùng `kind`.
    pub fn of(kind: FieldKind, state: &Entity<InputState>) -> Self {
        Self::with(Control::Line {
            state: state.clone(),
            kind,
            icon: None,
        })
    }

    /// `TextArea` hoặc `Json`.
    pub fn area(kind: FieldKind, state: &Entity<TextareaState>) -> Self {
        Self::with(Control::Area(kind, state.clone()))
    }

    pub fn pin(state: &Entity<OtpState>) -> Self {
        Self::with(Control::Pin(state.clone()))
    }

    /// `input` tạo bằng `input_state(FieldKind::Color, ..)`, nối với `picker` bằng `link_color`.
    pub fn color(input: &Entity<InputState>, picker: &Entity<ColorPickerState>) -> Self {
        Self::with(Control::Color(input.clone(), picker.clone()))
    }

    fn with(control: Control) -> Self {
        Self {
            control,
            pill: false,
            clear_label: None,
            disabled: false,
            error: false,
            label: None,
            required: false,
            message: None,
        }
    }

    pub fn pill(mut self) -> Self {
        self.pill = true;
        self
    }

    /// Shows a clear button while there is text.
    pub fn cleanable(mut self, label: impl Into<SharedString>) -> Self {
        self.clear_label = Some(label.into());
        self
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn error(mut self, error: bool) -> Self {
        self.error = error;
        self
    }

    pub fn label(mut self, label: impl Into<SharedString>) -> Self {
        self.label = Some(label.into());
        self
    }

    /// Dấu sao sau nhãn.
    pub fn required(mut self) -> Self {
        self.required = true;
        self
    }

    /// Chữ lỗi dưới ô; có thì viền cũng đỏ. `Pin`, `Color` bỏ qua.
    pub fn message(mut self, message: Option<SharedString>) -> Self {
        self.message = message;
        self
    }

    fn kind(&self) -> FieldKind {
        match &self.control {
            Control::Line { kind, .. } | Control::Area(kind, _) => *kind,
            Control::Pin(_) => FieldKind::Pin,
            Control::Color(..) => FieldKind::Color,
        }
    }

    fn frame(&self, focused: bool, theme: &AppTheme) -> (ComponentStyle, Div) {
        let state = VisualState {
            focused,
            disabled: self.disabled,
            error: self.error,
            ..VisualState::default()
        };
        let style = style(self.pill, state, theme);
        let frame = div()
            .flex()
            .items_center()
            .w_full()
            .px(px(style.padding_x))
            .rounded(px(style.radius))
            .bg(style.bg)
            .border_1()
            .border_color(style.border)
            .opacity(style.opacity);
        (style, frame)
    }

    fn line(
        &self,
        state: &Entity<InputState>,
        icon: Option<IconName>,
        theme: &AppTheme,
        window: &mut Window,
        cx: &mut App,
    ) -> AnyElement {
        let focused = state.read(cx).focus_handle(cx).is_focused(window);
        let (style, frame) = self.frame(focused, theme);
        let frame = frame.h(px(style.height));
        if self.kind() == FieldKind::Number {
            let number = NumberInput::new(state)
                .appearance(false)
                .disabled(self.disabled);
            return frame.child(number).into_any_element();
        }
        let icon = icon.map(|icon| {
            Icon::new(icon)
                .with_size(px(rem(theme.size, 1.0)))
                .text_color(tokens::palette(theme.mode).muted)
        });
        let has_text = !state.read(cx).value().is_empty();
        let clear = self
            .clear_label
            .clone()
            .filter(|_| has_text && !self.disabled);
        let input = Input::new(state)
            .appearance(false)
            .disabled(self.disabled)
            .px_0()
            .text_size(px(style.font_size))
            .text_color(style.fg)
            .when_some(icon, |input, icon| input.prefix(icon))
            .when(self.kind() == FieldKind::Password, Input::mask_toggle)
            .when_some(clear, |input, label| {
                input.suffix(clear_button(state.clone(), label))
            });
        frame.child(input).into_any_element()
    }

    fn control(&self, theme: &AppTheme, window: &mut Window, cx: &mut App) -> AnyElement {
        match &self.control {
            Control::Line { state, icon, .. } => self.line(state, icon.clone(), theme, window, cx),
            Control::Area(_, state) => {
                let focused = state.read(cx).focus_handle(cx).is_focused(window);
                let (style, frame) = self.frame(focused, theme);
                let area = Textarea::new(state)
                    .appearance(false)
                    .disabled(self.disabled)
                    .px_0()
                    .text_size(px(style.font_size))
                    .text_color(style.fg);
                frame.py(px(2.0)).child(area).into_any_element()
            }
            Control::Pin(state) => OtpInput::new(state)
                .disabled(self.disabled)
                .into_any_element(),
            Control::Color(input, picker) => self.color_line(input, picker, theme, window, cx),
        }
    }

    fn color_line(
        &self,
        input: &Entity<InputState>,
        picker: &Entity<ColorPickerState>,
        theme: &AppTheme,
        window: &mut Window,
        cx: &mut App,
    ) -> AnyElement {
        let focused = input.read(cx).focus_handle(cx).is_focused(window);
        let (style, frame) = self.frame(focused, theme);
        let side = px(rem(theme.size, 1.25));
        // Bộ chọn màu của kit không có `disabled`: ô khoá chỉ vẽ màu.
        let swatch = if self.disabled {
            div()
                .flex_none()
                .size(side)
                .rounded(px(tokens::radii(theme.size).sm))
                .border_1()
                .border_color(tokens::palette(theme.mode).input_border)
                .when_some(picker.read(cx).value(), Styled::bg)
                .into_any_element()
        } else {
            ColorPicker::new(picker).with_size(side).into_any_element()
        };
        let text = Input::new(input)
            .appearance(false)
            .disabled(self.disabled)
            .px_0()
            .text_size(px(style.font_size))
            .text_color(style.fg);
        frame
            .h(px(style.height))
            .gap(px(rem(theme.size, 0.5)))
            .child(swatch)
            .child(text)
            .into_any_element()
    }
}

impl RenderOnce for FieldInput {
    fn render(mut self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let message = self.message.take().filter(|_| shows_error(self.kind()));
        self.error |= message.is_some();
        let control = self.control(&theme, window, cx);
        let label = self.label.map(|label| {
            div()
                .flex()
                .gap(px(rem(theme.size, 0.25)))
                .child(label)
                .when(self.required, |this| {
                    this.child(div().text_color(p.danger).child("*"))
                })
        });
        div()
            .flex()
            .flex_col()
            .gap(px(rem(theme.size, 0.25)))
            .w_full()
            .min_w_0()
            .text_size(px(tokens::font_sizes(theme.size).sm))
            .children(label)
            .child(control)
            .children(message.map(|message| {
                div()
                    .text_size(px(tokens::font_sizes(theme.size).xs))
                    .text_color(p.danger)
                    .child(message)
            }))
    }
}
