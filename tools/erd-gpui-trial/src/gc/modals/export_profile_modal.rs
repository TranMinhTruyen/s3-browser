use std::rc::Rc;

use gpui_kit::assets::IconName as FullIcon;
use gpui_kit::component::WindowExt;
use gpui_kit::component::input::{InputEvent, InputState};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, Context, Div, Entity, IntoElement, ParentElement, Render, SharedString,
    Styled, Subscription, Task, Window, div, px,
};

use super::confirm_modal::ConfirmModal;
use super::header::modal_header::ModalHeader;
use super::import_password_modal::{PasswordError, PasswordErrorLabels, validate_import};
use super::{divider, footer, frame, paper};
use crate::gc::ControlSize;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::button::Button;
use crate::gc::inputs::check_box_input::CheckBoxInput;
use crate::gc::inputs::field_input::{FieldInput, FieldKind, input_state};
use crate::theme::{AppTheme, rem, tokens};

#[derive(Debug, Clone, PartialEq)]
pub struct ExportErrors {
    pub password: Option<PasswordError>,
    pub confirm: Option<PasswordError>,
}

/// Không kèm secret thì không cần mật khẩu.
pub fn validate_export(include_secret: bool, password: &str, confirm: &str) -> ExportErrors {
    if !include_secret {
        return ExportErrors {
            password: None,
            confirm: None,
        };
    }
    ExportErrors {
        password: validate_import(password),
        confirm: (confirm != password).then_some(PasswordError::Mismatch),
    }
}

#[derive(Clone)]
pub struct ExportLabels {
    pub title: SharedString,
    pub close: SharedString,
    pub include_secret: SharedString,
    pub include_hint: SharedString,
    /// Gợi ý khi profile chưa lưu secret.
    pub no_secret_hint: SharedString,
    pub password: SharedString,
    pub confirm_password: SharedString,
    pub cancel: SharedString,
    pub submit: SharedString,
    pub errors: PasswordErrorLabels,
    /// Hỏi lại khi profile có secret mà không xuất kèm.
    pub warning_title: SharedString,
    pub warning_message: SharedString,
    pub warning_ok: SharedString,
}

/// Nhận (kèm secret, mật khẩu); trả đường dẫn đã ghi, `None` hoặc rỗng là chưa xuất.
pub type ExportHandler =
    Rc<dyn Fn(bool, SharedString, &mut Window, &mut App) -> Task<Option<SharedString>>>;

pub struct ExportProfileModal {
    labels: ExportLabels,
    has_secret: bool,
    on_export: ExportHandler,
    include_secret: bool,
    password: Entity<InputState>,
    confirm: Entity<InputState>,
    errors: ExportErrors,
    submitting: bool,
    _subscriptions: [Subscription; 2],
}

impl ExportProfileModal {
    pub fn open(
        labels: ExportLabels,
        has_secret: bool,
        on_export: ExportHandler,
        window: &mut Window,
        cx: &mut App,
    ) {
        let view = cx.new(|cx| Self::new(labels, has_secret, on_export, window, cx));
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
    }

    fn new(
        labels: ExportLabels,
        has_secret: bool,
        on_export: ExportHandler,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let password = cx.new(|cx| input_state(FieldKind::Password, window, cx));
        let confirm = cx.new(|cx| input_state(FieldKind::Password, window, cx));
        let subscriptions = [
            cx.subscribe(&password, |this, _, event: &InputEvent, cx| {
                if matches!(event, InputEvent::Change) && this.errors.password.take().is_some() {
                    cx.notify();
                }
            }),
            cx.subscribe(&confirm, |this, _, event: &InputEvent, cx| {
                if matches!(event, InputEvent::Change) && this.errors.confirm.take().is_some() {
                    cx.notify();
                }
            }),
        ];
        Self {
            labels,
            has_secret,
            on_export,
            include_secret: false,
            password,
            confirm,
            errors: validate_export(false, "", ""),
            submitting: false,
            _subscriptions: subscriptions,
        }
    }

    fn set_include_secret(&mut self, include: bool, window: &mut Window, cx: &mut Context<Self>) {
        self.include_secret = include;
        if include {
            self.password
                .update(cx, |input, cx| input.focus(window, cx));
        }
        cx.notify();
    }

    fn submit(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.submitting {
            return;
        }
        let password = self.password.read(cx).value();
        let confirm = self.confirm.read(cx).value();
        self.errors = validate_export(self.include_secret, &password, &confirm);
        cx.notify();
        if self.errors.password.is_some() || self.errors.confirm.is_some() {
            return;
        }
        if !self.has_secret || self.include_secret {
            self.export(window, cx);
            return;
        }
        let this = cx.weak_entity();
        ConfirmModal {
            warning: true,
            danger: false,
            title: self.labels.warning_title.clone(),
            message: self.labels.warning_message.clone(),
            cancel: self.labels.cancel.clone(),
            ok: self.labels.warning_ok.clone(),
            close: self.labels.close.clone(),
            on_confirm: Rc::new(move |window, cx| {
                let _ = this.update(cx, |this, cx| this.export(window, cx));
            }),
        }
        .open(window, cx);
    }

    fn export(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let password = if self.include_secret {
            self.password.read(cx).value()
        } else {
            SharedString::default()
        };
        self.submitting = true;
        cx.notify();
        let task = (self.on_export)(self.include_secret, password, window, cx);
        cx.spawn_in(window, async move |this, cx| {
            let path = task.await;
            let _ = this.update_in(cx, |this, window, cx| {
                this.submitting = false;
                cx.notify();
                if path.is_some_and(|path| !path.is_empty()) {
                    window.close_dialog(cx);
                }
            });
        })
        .detach();
    }

    fn body(&self, theme: &AppTheme, cx: &mut Context<Self>) -> Div {
        let p = tokens::palette(theme.mode);
        let hint = if self.has_secret {
            &self.labels.include_hint
        } else {
            &self.labels.no_secret_hint
        };
        let this = cx.weak_entity();
        let check = CheckBoxInput::new(
            "include-secret",
            self.labels.include_secret.clone(),
            self.include_secret,
        )
        .disabled(!self.has_secret || self.submitting)
        .on_change(move |include, window, cx| {
            let _ = this.update(cx, |this, cx| this.set_include_secret(include, window, cx));
        });
        let field = |state, label: &SharedString, error: Option<PasswordError>| {
            FieldInput::of(FieldKind::Password, state)
                .label(label.clone())
                .required()
                .disabled(self.submitting)
                .message(error.map(|error| self.labels.errors.text(error)))
        };
        div()
            .child(
                div().child(check).child(
                    div()
                        // Thẳng hàng với nhãn: chừa ô tích và khoảng cách.
                        .pl(px(rem(theme.size, 1.875)))
                        .text_size(px(tokens::font_sizes(theme.size).xs))
                        .text_color(p.muted)
                        .child(hint.clone()),
                ),
            )
            .when(self.include_secret, |this| {
                this.child(field(
                    &self.password,
                    &self.labels.password,
                    self.errors.password,
                ))
                .child(field(
                    &self.confirm,
                    &self.labels.confirm_password,
                    self.errors.confirm,
                ))
            })
    }
}

impl Render for ExportProfileModal {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        let mut header =
            ModalHeader::new(self.labels.title.clone()).icon(FullIcon::FileDown, p.ink);
        if !self.submitting {
            header = header.close(self.labels.close.clone(), |window, cx| {
                window.close_dialog(cx)
            });
        }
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
        let body = self.body(&theme, cx);
        div()
            .w_full()
            .child(header)
            .child(divider(&theme))
            .child(paper(&theme, body))
            .child(divider(&theme))
            .child(footer(&theme).child(cancel).child(submit))
    }
}
