use std::rc::Rc;

use gpui_kit::assets::IconName as FullIcon;
use gpui_kit::component::WindowExt;
use gpui_kit::component::input::{InputEvent, InputState};
use gpui_kit::{
    App, AppContext, Context, Entity, IntoElement, ParentElement, Render, SharedString, Styled,
    Subscription, Task, Window, div,
};

use super::header::modal_header::ModalHeader;
use super::{divider, footer, frame, paper};
use crate::gc::ControlSize;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::button::Button;
use crate::gc::inputs::field_input::{FieldInput, FieldKind, input_state};
use crate::theme::{AppTheme, tokens};

const MIN_PASSWORD_LENGTH: usize = 8;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum PasswordError {
    Required,
    TooShort,
    Mismatch,
}

/// Đếm độ dài theo ký tự, không theo byte.
pub fn validate_import(password: &str) -> Option<PasswordError> {
    if password.is_empty() {
        Some(PasswordError::Required)
    } else if password.chars().count() < MIN_PASSWORD_LENGTH {
        Some(PasswordError::TooShort)
    } else {
        None
    }
}

/// Chữ của hai modal mật khẩu cho từng lỗi.
#[derive(Clone)]
pub struct PasswordErrorLabels {
    pub required: SharedString,
    pub too_short: SharedString,
    pub mismatch: SharedString,
}

impl PasswordErrorLabels {
    pub fn text(&self, error: PasswordError) -> SharedString {
        match error {
            PasswordError::Required => self.required.clone(),
            PasswordError::TooShort => self.too_short.clone(),
            PasswordError::Mismatch => self.mismatch.clone(),
        }
    }
}

pub struct ImportLabels {
    pub title: SharedString,
    pub close: SharedString,
    /// Đã ghép sẵn tên profile.
    pub description: SharedString,
    pub password: SharedString,
    pub cancel: SharedString,
    pub submit: SharedString,
    pub errors: PasswordErrorLabels,
}

/// Nhận mật khẩu; `true` là nhập được, modal đóng.
pub type ImportHandler = Rc<dyn Fn(SharedString, &mut Window, &mut App) -> Task<bool>>;

pub struct ImportPasswordModal {
    labels: ImportLabels,
    on_import: ImportHandler,
    password: Entity<InputState>,
    error: Option<PasswordError>,
    submitting: bool,
    _subscription: Subscription,
}

impl ImportPasswordModal {
    pub fn open(labels: ImportLabels, on_import: ImportHandler, window: &mut Window, cx: &mut App) {
        let view = cx.new(|cx| Self::new(labels, on_import, window, cx));
        let password = view.read(cx).password.clone();
        window.open_dialog(cx, move |dialog, _, cx| {
            let theme = *cx.global::<AppTheme>();
            let locked = view.read(cx).submitting;
            let submit = view.clone();
            frame(dialog, 27.5, &theme, cx)
                .overlay_closable(!locked)
                .keyboard(!locked)
                .on_ok(move |_, window, cx| {
                    submit.update(cx, |this, cx| this.submit(window, cx));
                    false
                })
                .child(view.clone())
        });
        password.update(cx, |input, cx| input.focus(window, cx));
    }

    fn new(
        labels: ImportLabels,
        on_import: ImportHandler,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let password = cx.new(|cx| input_state(FieldKind::Password, window, cx));
        let subscription = cx.subscribe(&password, |this, _, event: &InputEvent, cx| {
            if matches!(event, InputEvent::Change) && this.error.take().is_some() {
                cx.notify();
            }
        });
        Self {
            labels,
            on_import,
            password,
            error: None,
            submitting: false,
            _subscription: subscription,
        }
    }

    fn submit(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.submitting {
            return;
        }
        let password = self.password.read(cx).value();
        self.error = validate_import(&password);
        cx.notify();
        if self.error.is_some() {
            return;
        }
        self.submitting = true;
        let task = (self.on_import)(password, window, cx);
        cx.spawn_in(window, async move |this, cx| {
            let imported = task.await;
            let _ = this.update_in(cx, |this, window, cx| {
                this.submitting = false;
                cx.notify();
                if imported {
                    window.close_dialog(cx);
                }
            });
        })
        .detach();
    }
}

impl Render for ImportPasswordModal {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let field = FieldInput::of(FieldKind::Password, &self.password)
            .label(self.labels.password.clone())
            .required()
            .disabled(self.submitting)
            .message(self.error.map(|error| self.labels.errors.text(error)));
        let cancel = Button::new("cancel", self.labels.cancel.clone(), ButtonVariant::Red)
            .size(ControlSize::Sm)
            .pill()
            .disabled(self.submitting)
            .on_click(|_, window, cx| window.close_dialog(cx));
        let submit = Button::new("submit", self.labels.submit.clone(), ButtonVariant::Green)
            .size(ControlSize::Sm)
            .pill()
            .loading(self.submitting)
            .on_click(cx.listener(|this, _, window, cx| this.submit(window, cx)));
        div()
            .w_full()
            .child(
                ModalHeader::new(self.labels.title.clone())
                    .icon(FullIcon::FileUp, p.ink)
                    .close(self.labels.close.clone(), |window, cx| {
                        window.close_dialog(cx)
                    })
                    .close_disabled(self.submitting),
            )
            .child(divider(&theme))
            .child(paper(
                &theme,
                div().child(self.labels.description.clone()).child(field),
            ))
            .child(divider(&theme))
            .child(footer(&theme).child(cancel).child(submit))
    }
}
