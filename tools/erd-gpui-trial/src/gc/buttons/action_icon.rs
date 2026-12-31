use std::rc::Rc;

use gpui_kit::base::motion::spring;
use gpui_kit::component::Sizable;
use gpui_kit::component::spinner::Spinner;
use gpui_kit::component::tooltip::Tooltip;
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    AnyElement, App, ClickEvent, ElementId, InteractiveElement, IntoElement, MouseButton,
    ParentElement, RenderOnce, SharedString, StatefulInteractiveElement, Styled, Task, Window,
    WindowControlArea, div, px, svg, transparent_black,
};

use super::{
    Built, ButtonShell, ButtonVariant, GROUP, OnClick, bind_click, colors, font_size, press_scale,
};
use crate::gc::{ComponentStyle, ControlSize, TOOLTIP_DELAY, VisualState};
use crate::theme::glass::{self, SPRING_DAMPING};
use crate::theme::{AppTheme, even_px, rem, tokens};

pub fn style(
    variant: ButtonVariant,
    size: ControlSize,
    pill: bool,
    state: VisualState,
    theme: &AppTheme,
) -> ComponentStyle {
    let (bg, fg) = colors(variant, state, theme);
    let height = match size {
        ControlSize::Xs => 1.125,
        ControlSize::Sm => 1.375,
        ControlSize::Md => 1.75,
        ControlSize::Lg => 2.125,
        ControlSize::Xl => 2.75,
    };
    let radii = tokens::radii(theme.size);
    let radius = match (pill, size) {
        (true, _) => radii.pill,
        (false, ControlSize::Xs | ControlSize::Sm) => radii.sm,
        (false, _) => radii.md,
    };
    ComponentStyle {
        bg,
        fg,
        border: transparent_black(),
        border_width: 0.0,
        height: even_px(rem(theme.size, height)),
        radius,
        font_size: font_size(size, theme),
        padding_x: 0.0,
        opacity: 1.0,
    }
}

/// Nút chỉ có icon; `label` là chữ tooltip.
#[derive(IntoElement)]
pub struct ActionIcon {
    id: ElementId,
    icon: gpui_kit::assets::IconName,
    label: SharedString,
    variant: ButtonVariant,
    size: ControlSize,
    icon_rem: f32,
    pill: bool,
    disabled: bool,
    loading: bool,
    window_area: Option<WindowControlArea>,
    on_click: Option<OnClick>,
}

impl ActionIcon {
    pub fn new(
        id: impl Into<ElementId>,
        icon: impl Into<gpui_kit::assets::IconName>,
        label: impl Into<SharedString>,
        variant: ButtonVariant,
    ) -> Self {
        Self {
            id: id.into(),
            icon: icon.into(),
            label: label.into(),
            variant,
            size: ControlSize::Lg,
            icon_rem: 1.0,
            pill: false,
            disabled: false,
            loading: false,
            window_area: None,
            on_click: None,
        }
    }

    pub fn size(mut self, size: ControlSize) -> Self {
        self.size = size;
        self
    }

    pub fn icon_rem(mut self, icon_rem: f32) -> Self {
        self.icon_rem = icon_rem;
        self
    }

    pub fn pill(mut self) -> Self {
        self.pill = true;
        self
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    pub fn loading(mut self, loading: bool) -> Self {
        self.loading = loading;
        self
    }

    /// Nút cửa sổ: Windows tự xử lý cú bấm chuột, `on_click` chỉ còn cho bàn phím.
    pub fn window_area(mut self, area: WindowControlArea) -> Self {
        self.window_area = Some(area);
        self
    }

    pub fn on_click(
        mut self,
        on_click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
    ) -> Self {
        self.on_click = Some(OnClick::Now(Rc::new(on_click)));
        self
    }

    pub fn on_click_async(
        mut self,
        run: impl Fn(&mut Window, &mut App) -> Task<()> + 'static,
    ) -> Self {
        self.on_click = Some(OnClick::Async(Rc::new(run)));
        self
    }
}

impl ActionIcon {
    /// `scale`: hệ số co của icon khi nút có kính.
    fn content(
        &self,
        built: &Built,
        state: VisualState,
        theme: &AppTheme,
        scale: Option<f32>,
    ) -> AnyElement {
        let (color, hover_color) = (built.style.fg, built.hover.fg);
        let size = even_px(rem(theme.size, self.icon_rem));
        if self.loading {
            return Spinner::new()
                .color(color)
                .with_size(px(size))
                .into_any_element();
        }
        let icon = svg()
            .path(self.icon.path())
            .id("icon")
            .text_color(color)
            .group_hover(GROUP, move |s| s.text_color(hover_color));
        // Có kính thì icon co bằng lò xo, mặt nút đứng yên.
        let icon = match scale {
            Some(scale) => icon.size(px(size * scale)),
            None => {
                let pressed = size * press_scale(true, state, theme.reduced_motion);
                icon.size(px(size))
                    .group_active(GROUP, move |s| s.size(px(pressed)))
            }
        };
        // Khung giữ cỡ cố định để icon co tại chỗ.
        div()
            .relative()
            .flex()
            .items_center()
            .justify_center()
            .size(px(size))
            .child(icon)
            .into_any_element()
    }
}

impl RenderOnce for ActionIcon {
    fn render(mut self, window: &mut Window, cx: &mut App) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let (busy, on_click) = bind_click(&self.id, self.on_click.take(), window, cx);
        self.loading |= busy;
        let state = VisualState {
            disabled: self.disabled,
            loading: self.loading,
            ..VisualState::default()
        };
        let shell = ButtonShell {
            id: self.id.clone(),
            variant: self.variant,
            state,
            on_click,
        };
        let style_of = |state| style(self.variant, self.size, self.pill, state, &theme);
        let built = shell.build(style_of, window, cx);
        let scale = built.pressed.map(|pressed| {
            let reduced = theme.reduced_motion;
            let enabled = !state.disabled && !state.loading;
            let target = glass::press_target(pressed, enabled, reduced);
            let policy = glass::glide(SPRING_DAMPING, reduced);
            spring((self.id.clone(), "icon"), target, policy, window, cx)
        });
        let content = self.content(&built, state, &theme, scale);
        let label = self.label;
        built
            .element
            .flex_none()
            .w(px(built.style.height))
            .tooltip(move |window, cx| Tooltip::new(label.clone()).build(window, cx))
            .tooltip_show_delay(TOOLTIP_DELAY)
            .when_some(self.window_area, |this, area| {
                // Nằm trong vùng kéo: phải che vùng đó, không thì bấm thành kéo cửa sổ.
                this.occlude()
                    .window_control_area(area)
                    .on_mouse_down(MouseButton::Left, |_, window, _| window.prevent_default())
            })
            .child(content)
    }
}
