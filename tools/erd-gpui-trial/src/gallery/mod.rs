//! Cửa sổ mẫu của các component trong `gc/`.

pub mod buttons;
pub mod combobox;
pub mod data_grid;
pub mod display;
pub mod inputs;
pub mod modals;
pub mod tabs;

use std::path::{Path, PathBuf};

use gpui_kit::{
    AnyView, App, AppContext, Context, Div, InteractiveElement, IntoElement, ParentElement, Render,
    SharedString, StatefulInteractiveElement, Styled, Window, div, px,
};
use serde_json::Value;

use crate::cli::{OpenId, Section, UiMode, UiSize};
use crate::gc::display::empty_state::EmptyState;
use crate::gc::inputs::segmented_control::SegmentedControl;
use crate::gc::inputs::switch_input::SwitchInput;
use crate::theme::{AppTheme, rem, set_app_theme, tokens};

const SECTIONS: [Section; 7] = [
    Section::Buttons,
    Section::Display,
    Section::Inputs,
    Section::Combobox,
    Section::Modals,
    Section::Tabs,
    Section::DataGrid,
];
const MODES: [UiMode; 2] = [UiMode::Light, UiMode::Dark];
const SIZES: [UiSize; 3] = [UiSize::Small, UiSize::Medium, UiSize::Large];

pub struct Gallery {
    section: Section,
    view: AnyView,
}

impl Gallery {
    pub fn new(
        section: Section,
        ready_file: Option<PathBuf>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        if let Some(path) = ready_file {
            // Khung hình thứ hai bắt đầu thì khung đầu đã lên màn hình.
            window.on_next_frame(move |window, _| {
                window.on_next_frame(move |_, _| write_ready(&path, section));
            });
        }
        Self {
            section,
            view: section_view(section, window, cx),
        }
    }

    /// Mở sẵn lớp nổi của `--open`; mục không chứa `id` thì không làm gì.
    pub fn open(&mut self, id: OpenId, window: &mut Window, cx: &mut Context<Self>) {
        if let Ok(section) = self.view.clone().downcast::<data_grid::DataGridSection>() {
            if id == OpenId::GridMenu {
                section.update(cx, |section, cx| section.open_menu(window, cx));
            }
            return;
        }
        match self.view.clone().downcast::<combobox::ComboboxSection>() {
            Ok(section) if id == OpenId::Combobox => {
                section.update(cx, |section, cx| section.open(window, cx));
            }
            _ => {
                if let Ok(section) = self.view.clone().downcast::<modals::ModalsSection>() {
                    section.update(cx, |section, cx| section.open(id, window, cx));
                }
            }
        }
    }

    fn show(&mut self, section: Section, window: &mut Window, cx: &mut Context<Self>) {
        self.section = section;
        self.view = section_view(section, window, cx);
        cx.notify();
    }

    /// Thanh đổi mục, theme, cỡ và giảm chuyển động.
    fn top_bar(&self, cx: &mut Context<Self>) -> Div {
        let theme = *cx.global::<AppTheme>();
        let gallery = cx.weak_entity();
        let names = |list: &[&'static str]| list.iter().map(|name| (*name).into()).collect();
        let sections = SegmentedControl::new(
            "section",
            SECTIONS.iter().map(|section| section.id().into()).collect(),
            position(&SECTIONS, self.section),
        )
        .on_change(move |index, window, cx| {
            let _ = gallery.update(cx, |this, cx| this.show(SECTIONS[index], window, cx));
        });
        let modes = SegmentedControl::new(
            "theme",
            names(&["light", "dark"]),
            position(&MODES, theme.mode),
        )
        .on_change(move |index, _, cx| {
            let mode = MODES[index];
            set_app_theme(AppTheme { mode, ..theme }, cx);
        });
        let sizes = SegmentedControl::new(
            "size",
            names(&["small", "medium", "large"]),
            position(&SIZES, theme.size),
        )
        .on_change(move |index, _, cx| {
            let size = SIZES[index];
            set_app_theme(AppTheme { size, ..theme }, cx);
        });
        div()
            .flex()
            .flex_wrap()
            .items_center()
            .gap(px(rem(theme.size, 1.0)))
            .p(px(rem(theme.size, 0.625)))
            .border_b_1()
            .border_color(tokens::palette(theme.mode).hairline)
            .child(sections)
            .child(modes)
            .child(sizes)
            .child(motion_switch(theme))
    }
}

impl Render for Gallery {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = tokens::palette(theme.mode);
        div()
            .size_full()
            .flex()
            .flex_col()
            .bg(p.surface)
            .text_color(p.ink)
            .text_size(px(tokens::font_sizes(theme.size).sm))
            .child(self.top_bar(cx))
            .child(
                div()
                    .id("content")
                    .flex_1()
                    .min_h_0()
                    .overflow_y_scroll()
                    .p(px(rem(theme.size, 1.0)))
                    .child(self.view.clone()),
            )
    }
}

fn motion_switch(theme: AppTheme) -> SwitchInput {
    SwitchInput::new("motion", "Giảm chuyển động", theme.reduced_motion).on_change(
        move |reduced_motion, _, cx| {
            set_app_theme(
                AppTheme {
                    reduced_motion,
                    ..theme
                },
                cx,
            );
        },
    )
}

fn position<T: PartialEq>(list: &[T], value: T) -> usize {
    list.iter().position(|item| *item == value).unwrap_or(0)
}

fn section_view(section: Section, window: &mut Window, cx: &mut App) -> AnyView {
    let data = data(section);
    match section {
        Section::Buttons => cx.new(|_| buttons::ButtonsSection::new(data)).into(),
        Section::Display => cx.new(|_| display::DisplaySection::new(data)).into(),
        Section::Inputs => cx
            .new(|cx| inputs::InputsSection::new(data, window, cx))
            .into(),
        Section::Combobox => cx
            .new(|cx| combobox::ComboboxSection::new(data, window, cx))
            .into(),
        Section::Modals => cx.new(|_| modals::ModalsSection::new(data)).into(),
        Section::Tabs => cx.new(|_| tabs::TabsSection::new(data)).into(),
        Section::DataGrid => cx
            .new(|cx| data_grid::DataGridSection::new(data, window, cx))
            .into(),
        _ => cx.new(|_| Missing(section)).into(),
    }
}

/// Mục của các task sau.
struct Missing(Section);

impl Render for Missing {
    fn render(&mut self, _: &mut Window, _: &mut Context<Self>) -> impl IntoElement {
        EmptyState::new(format!("Chưa có mục {}", self.0.id()))
    }
}

/// Dữ liệu mẫu dùng chung với trang React của U10.
fn data(section: Section) -> Value {
    let mut all: Value = serde_json::from_str(include_str!("../../gallery-data.json"))
        .expect("gallery-data.json is checked in");
    all[section.id()].take()
}

fn text(data: &Value, key: &str) -> SharedString {
    data[key].as_str().unwrap_or_default().to_owned().into()
}

fn list(data: &Value, key: &str) -> Vec<SharedString> {
    let items = data[key].as_array().map(Vec::as_slice).unwrap_or_default();
    items
        .iter()
        .filter_map(Value::as_str)
        .map(|item| item.to_owned().into())
        .collect()
}

/// Một nhóm mẫu có tiêu đề.
fn block(title: &'static str, theme: &AppTheme) -> Div {
    div()
        .flex()
        .flex_col()
        .gap(px(rem(theme.size, 0.625)))
        .pb(px(rem(theme.size, 1.5)))
        .child(
            div()
                .text_color(tokens::palette(theme.mode).muted)
                .child(title),
        )
}

fn row(theme: &AppTheme) -> Div {
    div()
        .flex()
        .flex_wrap()
        .items_center()
        .gap(px(rem(theme.size, 0.625)))
}

/// Cột hẹp để thấy chữ dài bị cắt.
fn narrow(theme: &AppTheme) -> Div {
    div()
        .flex()
        .flex_col()
        .gap(px(rem(theme.size, 0.625)))
        .w(px(rem(theme.size, 18.0)))
        .min_w_0()
}

fn write_ready(path: &Path, section: Section) {
    let json = serde_json::json!({ "section": section.id() }).to_string();
    if let Err(error) = std::fs::write(path, json) {
        eprintln!("cannot write {}: {error}", path.display());
        std::process::exit(1);
    }
}
