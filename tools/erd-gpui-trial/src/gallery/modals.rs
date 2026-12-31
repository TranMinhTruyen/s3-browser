use std::rc::Rc;
use std::time::Duration;

use gpui_kit::component::notification::NotificationType;
use gpui_kit::{Context, IntoElement, ParentElement, Render, SharedString, Window, div};
use serde_json::Value;

use super::{block, list, row, text};
use crate::cli::OpenId;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::button::Button;
use crate::gc::layouts::app_toaster::show_toast;
use crate::gc::modals::confirm_modal::ConfirmModal;
use crate::gc::modals::date_time_picker_modal::{
    DateTimeKind, DateTimeLabels, DateTimeParts, DateTimePickerModal,
};
use crate::gc::modals::export_profile_modal::{ExportLabels, ExportProfileModal};
use crate::gc::modals::import_password_modal::{
    ImportLabels, ImportPasswordModal, PasswordErrorLabels,
};
use crate::theme::AppTheme;

/// Giả lập việc chạy lâu để thấy trạng thái đang gửi.
const BUSY: Duration = Duration::from_millis(1500);

pub struct ModalsSection {
    data: Value,
}

fn errors(data: &Value) -> PasswordErrorLabels {
    PasswordErrorLabels {
        required: text(data, "required"),
        too_short: text(data, "too_short"),
        mismatch: text(data, "mismatch"),
    }
}

fn confirm(data: &Value, warning: bool, danger: bool) -> ConfirmModal {
    let done = text(data, "done");
    ConfirmModal {
        warning,
        danger,
        title: text(
            data,
            if warning {
                "warning_title"
            } else {
                "info_title"
            },
        ),
        message: text(data, "message"),
        cancel: text(data, "cancel"),
        ok: text(data, "ok"),
        close: text(data, "close"),
        on_confirm: Rc::new(move |window, cx| {
            show_toast(NotificationType::Success, done.clone(), window, cx);
        }),
    }
}

fn open_date_time(data: &Value, kind: DateTimeKind, window: &mut Window, cx: &mut gpui_kit::App) {
    let months = list(data, "months");
    let weekdays = list(data, "weekdays");
    let labels = DateTimeLabels {
        title: text(data, "date_title"),
        close: text(data, "close"),
        previous_month: text(data, "previous_month"),
        next_month: text(data, "next_month"),
        months: std::array::from_fn(|i| months.get(i).cloned().unwrap_or_default()),
        weekdays: std::array::from_fn(|i| weekdays.get(i).cloned().unwrap_or_default()),
        today: text(data, "today"),
        hours: text(data, "hours"),
        minutes: text(data, "minutes"),
        seconds: text(data, "seconds"),
        cancel: text(data, "cancel"),
        ok: text(data, "ok"),
    };
    // Cố định để ảnh chụp không đổi theo ngày.
    let now = DateTimeParts {
        date: "2026-12-30".to_owned(),
        time: "14:05:09".to_owned(),
        sep: ' ',
        tail: String::new(),
    };
    let on_ok = Rc::new(
        |picked: String, window: &mut Window, cx: &mut gpui_kit::App| {
            show_toast(NotificationType::Info, picked, window, cx);
        },
    );
    DateTimePickerModal::open(labels, kind, "", now, on_ok, window, cx);
}

fn open_export(data: &Value, has_secret: bool, window: &mut Window, cx: &mut gpui_kit::App) {
    let labels = ExportLabels {
        title: text(data, "export_title"),
        close: text(data, "close"),
        include_secret: text(data, "include_secret"),
        include_hint: text(data, "include_hint"),
        no_secret_hint: text(data, "no_secret_hint"),
        password: text(data, "password"),
        confirm_password: text(data, "confirm_password"),
        cancel: text(data, "cancel"),
        submit: text(data, "export"),
        errors: errors(data),
        warning_title: text(data, "warning_title"),
        warning_message: text(data, "export_warning"),
        warning_ok: text(data, "ok"),
    };
    let done = text(data, "done");
    let on_export = Rc::new(
        move |_: bool, _: SharedString, _: &mut Window, cx: &mut gpui_kit::App| {
            let done = done.clone();
            cx.spawn(async move |cx| {
                cx.background_executor().timer(BUSY).await;
                Some(done)
            })
        },
    );
    ExportProfileModal::open(labels, has_secret, on_export, window, cx);
}

fn open_import(data: &Value, window: &mut Window, cx: &mut gpui_kit::App) {
    let labels = ImportLabels {
        title: text(data, "import_title"),
        close: text(data, "close"),
        description: text(data, "description"),
        password: text(data, "password"),
        cancel: text(data, "cancel"),
        submit: text(data, "import"),
        errors: errors(data),
    };
    let on_import = Rc::new(|_: SharedString, _: &mut Window, cx: &mut gpui_kit::App| {
        cx.spawn(async move |cx| {
            cx.background_executor().timer(BUSY).await;
            true
        })
    });
    ImportPasswordModal::open(labels, on_import, window, cx);
}

const TOASTS: [(&str, NotificationType); 4] = [
    ("Info", NotificationType::Info),
    ("Success", NotificationType::Success),
    ("Warning", NotificationType::Warning),
    ("Error", NotificationType::Error),
];

impl ModalsSection {
    pub fn new(data: Value) -> Self {
        Self { data }
    }

    /// `--open`: mở sẵn một lớp nổi.
    pub fn open(&self, id: OpenId, window: &mut Window, cx: &mut Context<Self>) {
        let data = &self.data;
        match id {
            OpenId::Confirm => confirm(data, false, false).open(window, cx),
            OpenId::DateTime => open_date_time(data, DateTimeKind::DateTime, window, cx),
            OpenId::ExportProfile => open_export(data, true, window, cx),
            OpenId::ImportPassword => open_import(data, window, cx),
            OpenId::Toast => {
                for (_, kind) in TOASTS {
                    show_toast(kind, text(data, "toast"), window, cx);
                }
            }
            OpenId::Combobox | OpenId::GridMenu | OpenId::MongoAdd | OpenId::MongoEdit => {}
        }
    }

    fn button(
        label: &'static str,
        run: impl Fn(&Value, &mut Window, &mut gpui_kit::App) + 'static,
        cx: &mut Context<Self>,
    ) -> Button {
        let run = cx.listener(move |this, _: &(), window, cx| run(&this.data, window, cx));
        Button::new(label, label, ButtonVariant::Gray).on_click(move |_, window, cx| {
            run(&(), window, cx);
        })
    }
}

impl Render for ModalsSection {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let confirms = [
            ("Info", false, false),
            ("Warning", true, false),
            ("Danger", true, true),
        ]
        .map(|(label, warning, danger)| {
            Self::button(
                label,
                move |data, window, cx| confirm(data, warning, danger).open(window, cx),
                cx,
            )
        });
        let pickers = [
            ("Date", DateTimeKind::Date),
            ("Time", DateTimeKind::Time),
            ("DateTime", DateTimeKind::DateTime),
        ]
        .map(|(label, kind)| {
            Self::button(
                label,
                move |data, window, cx| open_date_time(data, kind, window, cx),
                cx,
            )
        });
        let profiles = [
            Self::button(
                "Export",
                |data, window, cx| open_export(data, true, window, cx),
                cx,
            ),
            Self::button(
                "Export (no secret)",
                |data, window, cx| open_export(data, false, window, cx),
                cx,
            ),
            Self::button("Import", open_import, cx),
        ];
        let toasts = TOASTS.iter().enumerate().map(|(index, &(label, kind))| {
            Button::new(("toast", index), label, ButtonVariant::Gray).on_click(cx.listener(
                move |this, _, window, cx| {
                    show_toast(kind, text(&this.data, "toast"), window, cx);
                },
            ))
        });
        div()
            .child(block("ConfirmModal", &theme).child(row(&theme).children(confirms)))
            .child(block("DateTimePickerModal", &theme).child(row(&theme).children(pickers)))
            .child(block("Profile modals", &theme).child(row(&theme).children(profiles)))
            .child(block("Toast", &theme).child(row(&theme).children(toasts)))
    }
}
