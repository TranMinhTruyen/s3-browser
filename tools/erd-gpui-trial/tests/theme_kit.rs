//! U2 bước 3: `AppTheme`, `kit_theme`, `apply_kit_colors`.

mod ui;

use erd_gpui_trial::theme::tokens::{nav, palette};
use erd_gpui_trial::theme::{AppTheme, UiMode, UiSize, apply_kit_colors, kit_theme};
use gpui_kit::component::ThemeColor;
use ui::{assert_color, assert_px, hex, with_alpha};

#[test]
fn u2_b3_app_theme_defaults() {
    let theme = AppTheme::default();
    assert_eq!(theme.mode, UiMode::Light);
    assert_eq!(theme.size, UiSize::Medium);
    assert!(!theme.reduced_motion);
}

#[test]
fn u2_b3_kit_theme_follows_ui_size_and_never_has_shadow() {
    for (size, font_size, radius) in [
        (UiSize::Small, 12.0, 9.625),
        (UiSize::Medium, 14.0, 11.0),
        (UiSize::Large, 17.0, 12.375),
    ] {
        for mode in [UiMode::Light, UiMode::Dark] {
            for reduced_motion in [false, true] {
                let kit = kit_theme(&AppTheme {
                    mode,
                    size,
                    reduced_motion,
                });
                assert_eq!(kit.font_family, "Segoe UI");
                assert_px(kit.font_size, font_size, &format!("{size:?} font_size"));
                assert_px(kit.radius, radius, &format!("{size:?} radius"));
                assert_px(kit.radius_lg, radius, &format!("{size:?} radius_lg"));
                assert!(!kit.shadow);
            }
        }
    }
}

/// Gọi `$apply` cho đúng danh sách trường mà plan cho phép gán.
macro_rules! assigned_fields {
    ($apply:ident) => {
        $apply!(
            background,
            popover,
            list,
            foreground,
            popover_foreground,
            accent_foreground,
            caret,
            border,
            primary,
            progress_bar,
            primary_hover,
            primary_active,
            primary_foreground,
            secondary,
            muted,
            accent,
            list_hover,
            muted_foreground,
            danger,
            warning,
            success,
            ring,
            input,
            selection,
            title_bar,
            title_bar_border
        )
    };
}

#[test]
fn u2_b3_apply_kit_colors_assigns_each_listed_field_from_tokens() {
    for mode in [UiMode::Light, UiMode::Dark] {
        let p = palette(mode);
        let mut c = ThemeColor::default();
        apply_kit_colors(mode, &mut c);
        let rows = [
            ("background", c.background, p.surface),
            ("popover", c.popover, p.surface),
            ("list", c.list, p.surface),
            ("foreground", c.foreground, p.ink),
            ("popover_foreground", c.popover_foreground, p.ink),
            ("accent_foreground", c.accent_foreground, p.ink),
            ("caret", c.caret, p.ink),
            ("border", c.border, p.hairline),
            ("primary", c.primary, p.accent_fill),
            ("progress_bar", c.progress_bar, p.accent_fill),
            ("primary_hover", c.primary_hover, p.filled_hover),
            ("primary_active", c.primary_active, p.filled_hover),
            ("primary_foreground", c.primary_foreground, p.on_dark),
            ("secondary", c.secondary, p.fill),
            ("muted", c.muted, p.fill),
            ("accent", c.accent, p.fill),
            ("list_hover", c.list_hover, p.fill),
            ("muted_foreground", c.muted_foreground, p.muted),
            ("danger", c.danger, p.danger),
            ("warning", c.warning, p.warning),
            ("success", c.success, p.green),
            ("ring", c.ring, p.focus),
            ("input", c.input, p.input_border),
            ("selection", c.selection, with_alpha(p.accent, 0.3)),
            ("title_bar", c.title_bar, nav().bg),
            ("title_bar_border", c.title_bar_border, nav().bg),
        ];
        for (name, actual, expected) in rows {
            assert_color(actual, expected, &format!("{mode:?} {name}"));
        }
    }
}

#[test]
fn u2_b3_apply_kit_colors_leaves_every_other_field_untouched() {
    // Màu đánh dấu không trùng token nào, để phát hiện cả việc xoá về mặc định.
    let marker = with_alpha(hex(0x12ab34), 0.42);
    for mode in [UiMode::Light, UiMode::Dark] {
        let mut original = ThemeColor::default();
        original.scrollbar = marker;
        original.scrollbar_thumb = marker;
        original.overlay = marker;
        original.switch = marker;
        original.switch_thumb = marker;
        original.table = marker;
        original.table_head = marker;
        original.table_row_border = marker;

        let mut colors = original;
        apply_kit_colors(mode, &mut colors);

        macro_rules! restore {
            ($($field:ident),*) => {
                $( colors.$field = original.$field; )*
            };
        }
        assigned_fields!(restore);
        assert_eq!(colors, original, "{mode:?}: gán trường ngoài danh sách");
    }
}
