//! Test của U5: component nhỏ và cửa sổ mẫu.

mod ui;

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use erd_gpui_trial::assets::AppAssets;
use erd_gpui_trial::cli::{
    GALLERY_USAGE, GalleryArgs, GlassMode, OpenId, Section, UiMode, UiSize, parse, parse_gallery,
};
use erd_gpui_trial::gc::buttons::loading::LoadingState;
use erd_gpui_trial::gc::buttons::{ButtonVariant, action_icon, close_button};
use erd_gpui_trial::gc::display::update_progress::progress_view;
use erd_gpui_trial::gc::display::{
    empty_state, profile_card, status_dot, update_progress, warning_icon,
};
use erd_gpui_trial::gc::inputs::search_input::submit_value;
use erd_gpui_trial::gc::inputs::slider_input::snap;
use erd_gpui_trial::gc::inputs::tags_input::{add_tag, split_tags, typed_tags};
use erd_gpui_trial::gc::inputs::{
    check_box_input, field_input, search_input, segmented_control, select_input, slider_input,
    switch_input, tags_input,
};
use erd_gpui_trial::gc::{ComponentStyle, ControlSize, VisualState};
use erd_gpui_trial::theme::{AppTheme, rem, tokens};
use gpui_kit::AssetSource;
use gpui_kit::assets::AllAssets;
use ui::{assert_color, assert_px, assert_transparent, hex};

fn strings(args: &[&str]) -> Vec<String> {
    args.iter().map(|a| a.to_string()).collect()
}

/// RG-U5-01: cờ của gallery không lọt vào `parse` của cửa sổ ERD.
#[test]
fn rg_u5_01_erd_parse_still_rejects_the_gallery_flags() {
    for args in [
        &["--section", "buttons"][..],
        &["--open", "confirm"],
        &["--tables", "5", "--section", "display"],
    ] {
        assert!(parse(&strings(args)).is_err(), "{args:?}");
    }
}

// ---------- b1: parse_gallery, exe gallery ----------

const SECTIONS: [(&str, Section); 8] = [
    ("buttons", Section::Buttons),
    ("display", Section::Display),
    ("inputs", Section::Inputs),
    ("combobox", Section::Combobox),
    ("modals", Section::Modals),
    ("tabs", Section::Tabs),
    ("data_grid", Section::DataGrid),
    ("mongo", Section::Mongo),
];

/// (id, `OpenId`, mục chứa nó).
const OPENS: [(&str, OpenId, Section); 9] = [
    ("combobox", OpenId::Combobox, Section::Combobox),
    ("confirm", OpenId::Confirm, Section::Modals),
    ("date_time", OpenId::DateTime, Section::Modals),
    ("export_profile", OpenId::ExportProfile, Section::Modals),
    ("import_password", OpenId::ImportPassword, Section::Modals),
    ("toast", OpenId::Toast, Section::Modals),
    ("grid_menu", OpenId::GridMenu, Section::DataGrid),
    ("mongo_add", OpenId::MongoAdd, Section::Mongo),
    ("mongo_edit", OpenId::MongoEdit, Section::Mongo),
];

#[track_caller]
fn gallery(args: &[&str]) -> GalleryArgs {
    parse_gallery(&strings(args)).unwrap_or_else(|e| panic!("{args:?}: {e}"))
}

fn gallery_defaults() -> GalleryArgs {
    GalleryArgs {
        section: Section::Buttons,
        open: None,
        theme: UiMode::Light,
        size: UiSize::Medium,
        ready_file: None,
        glass: GlassMode::Off,
        still: false,
    }
}

#[test]
fn u5_b1_gallery_without_args_gives_the_defaults() {
    assert_eq!(gallery(&[]), gallery_defaults());
}

#[test]
fn u5_b1_gallery_reads_every_section() {
    for (id, section) in SECTIONS {
        assert_eq!(
            gallery(&["--section", id]),
            GalleryArgs {
                section,
                ..gallery_defaults()
            },
            "{id}"
        );
    }
}

#[test]
fn u5_b1_open_alone_selects_the_section_that_holds_it() {
    for (id, open, section) in OPENS {
        assert_eq!(
            gallery(&["--open", id]),
            GalleryArgs {
                section,
                open: Some(open),
                ..gallery_defaults()
            },
            "{id}"
        );
    }
}

#[test]
fn u5_b1_open_with_its_section_works_in_either_order() {
    for (id, open, section) in OPENS {
        let name = SECTIONS.iter().find(|(_, s)| *s == section).unwrap().0;
        let expected = GalleryArgs {
            section,
            open: Some(open),
            ..gallery_defaults()
        };
        assert_eq!(gallery(&["--section", name, "--open", id]), expected);
        assert_eq!(gallery(&["--open", id, "--section", name]), expected);
    }
}

#[test]
fn u5_b1_gallery_reads_theme_size_and_ready_file() {
    for (theme_id, theme) in [("light", UiMode::Light), ("dark", UiMode::Dark)] {
        for (size_id, size) in [
            ("small", UiSize::Small),
            ("medium", UiSize::Medium),
            ("large", UiSize::Large),
        ] {
            let got = gallery(&[
                "--theme",
                theme_id,
                "--size",
                size_id,
                "--ready-file",
                "out dir/đã sẵn sàng.json",
            ]);
            assert_eq!(
                got,
                GalleryArgs {
                    theme,
                    size,
                    ready_file: Some(PathBuf::from("out dir/đã sẵn sàng.json")),
                    ..gallery_defaults()
                }
            );
        }
    }
}

#[test]
fn u5_b1_gallery_rejects_bad_arguments_with_a_one_line_reason() {
    for args in [
        &["--section", "nope"][..],
        &["--section", ""],
        &["--section", "Buttons"],
        &["--section", "data-grid"],
        &["--open", "nope"],
        &["--open", "grid-menu"],
        &["--theme", "blue"],
        &["--size", "huge"],
        &["--section"],
        &["--open"],
        &["--theme"],
        &["--size"],
        &["--ready-file"],
        &["--tables", "5"],
        &["buttons"],
        &["--section", "buttons", "--nope"],
    ] {
        match parse_gallery(&strings(args)) {
            Ok(got) => panic!("{args:?}: phải lỗi, nhận {got:?}"),
            Err(reason) => assert!(
                !reason.trim().is_empty() && !reason.trim_end().contains('\n'),
                "{args:?}: {reason:?}"
            ),
        }
    }
}

#[test]
fn u5_b1_gallery_usage_lists_every_flag() {
    for flag in ["--section", "--open", "--theme", "--size", "--ready-file"] {
        assert!(GALLERY_USAGE.contains(flag), "thiếu {flag}");
    }
}

#[test]
fn u5_b1_gallery_exe_prints_usage_and_exits_2_on_bad_arguments() {
    let mut child = Command::new(env!("CARGO_BIN_EXE_erd-gpui-gallery"))
        .args(["--section", "nope"])
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .expect("chạy exe gallery");
    // Exe nhận sai tham số mà vẫn mở cửa sổ thì không để test treo.
    let deadline = Instant::now() + Duration::from_secs(20);
    while child.try_wait().expect("chờ exe").is_none() {
        if Instant::now() > deadline {
            child.kill().expect("dừng exe do test mở");
            break;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    let output = child.wait_with_output().expect("đọc stderr");
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert_eq!(output.status.code(), Some(2), "{stderr}");
    assert!(stderr.contains(GALLERY_USAGE.trim()), "{stderr}");
}

fn crate_file(path: &str) -> String {
    let full = Path::new(env!("CARGO_MANIFEST_DIR")).join(path);
    std::fs::read_to_string(&full).unwrap_or_else(|e| panic!("{path}: {e}"))
}

#[test]
fn u5_b1_cargo_run_still_starts_the_erd_exe() {
    assert!(crate_file("Cargo.toml").contains(r#"default-run = "erd-gpui-trial""#));
}

#[test]
fn u5_b1_gallery_data_covers_the_three_sections_with_vietnamese_and_japanese() {
    let text = crate_file("gallery-data.json");
    let data: serde_json::Value = serde_json::from_str(&text).expect("JSON hợp lệ");
    for key in ["buttons", "display", "inputs"] {
        assert!(data.get(key).is_some(), "thiếu mục {key}");
    }
    let text = data.to_string();
    assert!(
        text.chars()
            .any(|c| matches!(c, '\u{3040}'..='\u{30ff}' | '\u{4e00}'..='\u{9fff}')),
        "thiếu chữ Nhật"
    );
    assert!(
        text.chars()
            .any(|c| matches!(c, 'đ' | 'Đ' | 'ơ' | 'ư' | '\u{1ea0}'..='\u{1ef9}')),
        "thiếu chữ Việt"
    );
}

// ---------- b2: LoadingState ----------

#[test]
fn u5_b2_loading_state_refuses_a_second_start_until_finished() {
    let mut state = LoadingState::new();
    assert!(!state.is_loading());
    assert!(state.start());
    assert!(state.is_loading());
    assert!(!state.start(), "đang chạy thì không chạy lần hai");
    assert!(state.is_loading());
    state.finish();
    assert!(!state.is_loading());
    assert!(state.start(), "xong thì chạy lại được");
}

#[test]
fn u5_b2_loading_state_finish_when_idle_changes_nothing() {
    let mut state = LoadingState::new();
    state.finish();
    assert!(!state.is_loading());
    assert!(state.start());
    state.finish();
    state.finish();
    assert!(state.start());
}

#[test]
fn u5_b2_loading_states_are_independent() {
    let (mut a, mut b) = (LoadingState::new(), LoadingState::new());
    assert!(a.start());
    assert!(!b.is_loading());
    assert!(b.start());
    a.finish();
    assert!(b.is_loading());
}

// ---------- b3: progress_view ----------

#[track_caller]
fn assert_percent(written: u64, total: u64, expected: f32) {
    let view = progress_view(written, total);
    let percent = view
        .percent
        .unwrap_or_else(|| panic!("{written}/{total}: thiếu phần trăm"));
    assert_px(percent, expected, &format!("{written}/{total}"));
    assert!(!view.animated, "{written}/{total}: đã biết tổng");
}

#[test]
fn u5_b3_known_total_gives_the_whole_percent() {
    assert_percent(50, 100, 50.0);
    assert_percent(1024, 2048, 50.0);
    assert_percent(0, 100, 0.0);
    assert_percent(100, 100, 100.0);
    // Như React: làm tròn xuống, chưa xong thì chưa báo 100.
    assert_percent(1, 3, 33.0);
    assert_percent(999, 1000, 99.0);
}

#[test]
fn u5_b3_percent_is_capped_and_survives_huge_sizes() {
    assert_percent(3000, 2000, 100.0);
    assert_percent(u64::MAX, u64::MAX, 100.0);
    assert_percent(u64::MAX / 2, u64::MAX, 49.0);
    assert_percent(u64::MAX, 1, 100.0);
}

#[test]
fn u5_b3_unknown_total_is_animated_without_percent() {
    for written in [0, 1024, u64::MAX] {
        let view = progress_view(written, 0);
        assert_eq!(view.percent, None, "{written}");
        assert!(view.animated, "{written}");
    }
}

// ---------- b4: submit_value, snap, add_tag ----------

#[test]
fn u5_b4_submit_value_trims_the_keyword() {
    for (text, expected) in [
        (" a ", "a"),
        ("  abc  ", "abc"),
        ("key", "key"),
        (" hai  từ ", "hai  từ"),
        ("\u{3000}検索\u{3000}", "検索"),
        ("", ""),
        ("   ", ""),
        ("\t\r\n", ""),
    ] {
        assert_eq!(submit_value(text), expected, "{text:?}");
    }
}

#[track_caller]
fn assert_snap(value: f64, min: f64, max: f64, step: f64, expected: f64) {
    let got = snap(value, min, max, step);
    assert!(
        (got - expected).abs() < 1e-9,
        "snap({value}, {min}, {max}, {step}) = {got}, mong đợi {expected}"
    );
}

#[test]
fn u5_b4_snap_clamps_to_the_range() {
    assert_snap(-5.0, 0.0, 2.0, 1.0, 0.0);
    assert_snap(7.0, 0.0, 2.0, 1.0, 2.0);
    assert_snap(0.0, 0.0, 2.0, 1.0, 0.0);
    assert_snap(2.0, 0.0, 2.0, 1.0, 2.0);
    assert_snap(-100.0, -10.0, 10.0, 5.0, -10.0);
    assert_snap(100.0, -10.0, 10.0, 5.0, 10.0);
}

#[test]
fn u5_b4_snap_rounds_to_the_nearest_step_counted_from_min() {
    assert_snap(1.4, 0.0, 2.0, 1.0, 1.0);
    assert_snap(1.6, 0.0, 2.0, 1.0, 2.0);
    assert_snap(4.2, 1.0, 9.0, 2.0, 5.0);
    assert_snap(3.9, 1.0, 9.0, 2.0, 3.0);
    assert_snap(-6.0, -10.0, 10.0, 5.0, -5.0);
    assert_snap(0.31, 0.0, 1.0, 0.1, 0.3);
}

fn tags(list: &[&str]) -> Vec<String> {
    strings(list)
}

#[test]
fn u5_b4_add_tag_appends_the_trimmed_tag() {
    let one = add_tag(&[], "one");
    assert_eq!(one, tags(&["one"]));
    assert_eq!(add_tag(&one, "  two "), tags(&["one", "two"]));
    assert_eq!(add_tag(&tags(&["b"]), "ảnh 写真"), tags(&["b", "ảnh 写真"]));
}

#[test]
fn u5_b4_add_tag_ignores_blank_text() {
    let current = tags(&["a"]);
    for text in ["", "   ", "\t", "\u{3000}"] {
        assert_eq!(add_tag(&current, text), current, "{text:?}");
    }
    assert_eq!(add_tag(&[], " "), Vec::<String>::new());
}

/// Mantine `TagsInput` (bản React đang dùng) coi trùng không phân biệt hoa thường.
#[test]
fn u5_b4_add_tag_ignores_duplicates() {
    let current = tags(&["Alpha", "đà nẵng"]);
    for text in ["Alpha", " Alpha ", "alpha", "ALPHA", "ĐÀ NẴNG"] {
        assert_eq!(add_tag(&current, text), current, "{text:?}");
    }
}

// ---------- b2, b4 bổ sung: default, dấu phẩy của TagsInput ----------

#[test]
fn u5_b2_loading_state_default_equals_new() {
    assert_eq!(LoadingState::default(), LoadingState::new());
    assert!(!LoadingState::default().is_loading());
}

#[test]
fn u5_b4_add_tag_keeps_commas_inside_one_tag() {
    assert_eq!(add_tag(&[], "a,b"), tags(&["a,b"]));
    assert_eq!(add_tag(&tags(&["a"]), "a,b"), tags(&["a", "a,b"]));
}

#[test]
fn u5_b4_split_tags_adds_every_part_between_commas() {
    for (current, text, expected) in [
        (&[][..], "one,two", &["one", "two"][..]),
        (&[], " a , ,b,", &["a", "b"]),
        (&[], "a,A", &["a"]),
        (&[], "one", &["one"]),
        (&[], " two ", &["two"]),
        (&["x"], "y,z", &["x", "y", "z"]),
        (
            &["One", "đà nẵng"],
            "one,ĐÀ NẴNG,mới",
            &["One", "đà nẵng", "mới"],
        ),
        (&["x"], "x", &["x"]),
        (&["x"], "", &["x"]),
        (&["x"], " , ,", &["x"]),
        (&[], "", &[]),
        // Chỉ ',' là dấu tách; dấu phẩy toàn độ rộng là một phần của tag.
        (&[], "東京，大阪", &["東京，大阪"]),
    ] {
        assert_eq!(
            split_tags(&tags(current), text),
            tags(expected),
            "{current:?} + {text:?}"
        );
    }
}

#[test]
fn u5_b4_typed_tags_leaves_the_input_alone_until_a_tag_precedes_a_comma() {
    for current in [&[][..], &["x"]] {
        for text in [
            "",
            "   ",
            "one",
            " one ",
            "東京，",
            ",",
            " ,",
            ",,",
            " , ,",
            ",a",
            " ,a b",
        ] {
            assert_eq!(
                typed_tags(&tags(current), text),
                None,
                "{current:?} + {text:?}"
            );
        }
    }
}

#[test]
fn u5_b4_typed_tags_splits_once_a_tag_precedes_the_last_comma() {
    for (current, text, expected) in [
        (&[][..], "one,", &["one"][..]),
        (&[], "one, ", &["one"]),
        (&[], ",a,", &["a"]),
        (&[], "a,,", &["a"]),
        (&[], "one,two", &["one", "two"]),
        (&["x"], "one,", &["x", "one"]),
        // Toàn tag trùng: vẫn `Some` để component xoá ô.
        (&["One"], "one,", &["One"]),
        (&["a", "b"], "b,a,", &["a", "b"]),
    ] {
        assert_eq!(
            typed_tags(&tags(current), text),
            Some(tags(expected)),
            "{current:?} + {text:?}"
        );
    }
}

// ---------- b5 bổ sung: token mới, StatusDot, WarningIcon ----------

/// `warning_icon` theo bảng Giá trị token (`yellow-6` sáng, `yellow-4` tối).
const WARNING_ICON: [(UiMode, u32); 2] = [(UiMode::Light, 0xfab005), (UiMode::Dark, 0xffd43b)];

#[test]
fn u5_b5_new_palette_tokens_match_the_mantine_colors() {
    for (mode, warning) in WARNING_ICON {
        let p = tokens::palette(mode);
        let label = format!("{mode:?}");
        assert_color(p.status_on, hex(0x40c057), &format!("{label} status_on"));
        assert_color(p.status_off, hex(0xfa5252), &format!("{label} status_off"));
        assert_color(
            p.warning_icon,
            hex(warning),
            &format!("{label} warning_icon"),
        );
    }
}

#[test]
fn u5_b5_status_dot_is_green_until_the_connection_is_lost() {
    for theme in themes() {
        for state in every_state() {
            let s = status_dot::style(state, &theme);
            let label = format!("{theme:?} {state:?}");
            let bg = if state.error { 0xfa5252 } else { 0x40c057 };
            assert_color(s.bg, hex(bg), &label);
            assert_px(s.height, rem(theme.size, 0.625), &label);
            assert_px(s.radius, tokens::radii(theme.size).pill, &label);
        }
    }
}

#[test]
fn u5_b5_warning_icon_is_yellow_on_a_transparent_background() {
    for theme in themes() {
        let (_, fg) = WARNING_ICON
            .into_iter()
            .find(|(mode, _)| *mode == theme.mode)
            .expect("đủ hai theme");
        for state in every_state() {
            let s = warning_icon::style(state, &theme);
            let label = format!("{theme:?} {state:?}");
            assert_color(s.fg, hex(fg), &label);
            assert_transparent(s.bg, &label);
            assert_px(s.height, rem(theme.size, 1.0), &label);
        }
    }
}

// ---------- b1–2, b5: icon ----------

/// Tên biến thể `IconName` theo đúng quy tắc trong `build.rs` của `gpui-kit-assets`.
fn variant_of(path: &str) -> String {
    let stem = path.trim_start_matches("icons/").trim_end_matches(".svg");
    stem.split(['-', '_', '.'])
        .filter(|part| !part.is_empty())
        .map(|part| {
            let (first, rest) = part.split_at(1);
            first.to_ascii_uppercase() + &rest.to_ascii_lowercase()
        })
        .collect()
}

fn rust_files(dir: &Path, found: &mut Vec<PathBuf>) {
    for entry in std::fs::read_dir(dir).unwrap_or_else(|e| panic!("{}: {e}", dir.display())) {
        let path = entry.expect("đọc thư mục").path();
        if path.is_dir() {
            rust_files(&path, found);
        } else if path.extension().is_some_and(|e| e == "rs") {
            found.push(path);
        }
    }
}

#[test]
fn u5_b5_every_icon_named_in_gc_and_gallery_loads() {
    let paths: HashMap<String, String> = AllAssets
        .list("icons/")
        .expect("danh mục icon")
        .iter()
        .map(|p| (variant_of(p), p.to_string()))
        .collect();
    let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    let mut files = Vec::new();
    rust_files(&src.join("gc"), &mut files);
    rust_files(&src.join("gallery"), &mut files);
    let mut checked = 0;
    for file in files {
        let text = std::fs::read_to_string(&file).expect("đọc source");
        for prefix in ["IconName::", "FullIcon::"] {
            for after in text.split(prefix).skip(1) {
                let name: String = after
                    .chars()
                    .take_while(char::is_ascii_alphanumeric)
                    .collect();
                let Some(path) = paths.get(&name) else {
                    continue;
                };
                assert!(
                    matches!(AppAssets.load(path), Ok(Some(_))),
                    "{}: {name} ({path}) không có trong AppAssets",
                    file.display()
                );
                checked += 1;
            }
        }
    }
    assert!(checked > 0, "không quét được icon nào");
}

// ---------- b5: style ----------

type StyleFn = fn(VisualState, &AppTheme) -> ComponentStyle;

const COMPONENTS: [(&str, StyleFn); 13] = [
    ("close_button", close_button::style),
    ("empty_state", empty_state::style),
    ("status_dot", status_dot::style),
    ("update_progress", update_progress::style),
    ("warning_icon", warning_icon::style),
    ("profile_card", profile_card::style),
    ("check_box_input", check_box_input::style),
    ("switch_input", switch_input::style),
    ("select_input", select_input::style),
    ("tags_input", tags_input::style),
    ("search_input", search_input::style),
    ("segmented_control", segmented_control::style),
    ("slider_input", slider_input::style),
];

fn themes() -> Vec<AppTheme> {
    let mut all = Vec::new();
    for mode in [UiMode::Light, UiMode::Dark] {
        for size in [UiSize::Small, UiSize::Medium, UiSize::Large] {
            all.push(AppTheme {
                mode,
                size,
                reduced_motion: false,
            });
        }
    }
    all
}

fn every_state() -> impl Iterator<Item = VisualState> {
    (0u8..64).map(|bits| VisualState {
        hovered: bits & 1 != 0,
        selected: bits & 2 != 0,
        focused: bits & 4 != 0,
        disabled: bits & 8 != 0,
        loading: bits & 16 != 0,
        error: bits & 32 != 0,
    })
}

fn normal() -> VisualState {
    VisualState::default()
}
fn hovered() -> VisualState {
    VisualState {
        hovered: true,
        ..normal()
    }
}
fn selected() -> VisualState {
    VisualState {
        selected: true,
        ..normal()
    }
}
fn disabled() -> VisualState {
    VisualState {
        disabled: true,
        ..normal()
    }
}
fn error() -> VisualState {
    VisualState {
        error: true,
        ..normal()
    }
}
fn focused() -> VisualState {
    VisualState {
        focused: true,
        ..normal()
    }
}

#[track_caller]
fn assert_one_of(value: f32, allowed: &[f32], label: &str) {
    assert!(
        allowed.iter().any(|a| (a - value).abs() <= 0.001),
        "{label}: {value}, mong đợi một trong {allowed:?}"
    );
}

#[test]
fn u5_b5_every_style_keeps_to_the_design_scales() {
    for theme in themes() {
        let radii = tokens::radii(theme.size);
        let f = tokens::font_sizes(theme.size);
        for (name, style) in COMPONENTS {
            for state in every_state() {
                let s = style(state, &theme);
                let label = format!("{name} {theme:?} {state:?}");
                assert_one_of(s.radius, &[0.0, radii.sm, radii.md, radii.pill], &label);
                assert_one_of(
                    s.font_size,
                    &[0.0, f.micro, f.xs, f.sm, f.md, f.lg, f.xl],
                    &label,
                );
                assert_one_of(s.border_width, &[0.0, 1.0], &label);
                // `status_dot` cao đúng 0,625 rem như React nên không làm tròn chẵn.
                let even = name == "status_dot" || s.height % 2.0 == 0.0;
                assert!(s.height >= 0.0 && even, "{label}: {s:?}");
                assert!(s.padding_x >= 0.0 && s.padding_x.is_finite(), "{label}");
                assert!(s.opacity > 0.0 && s.opacity <= 1.0, "{label}");
            }
        }
    }
}

#[track_caller]
fn assert_same_style(actual: ComponentStyle, expected: ComponentStyle, label: &str) {
    for (a, e, part) in [
        (actual.bg, expected.bg, "bg"),
        (actual.fg, expected.fg, "fg"),
    ] {
        if e.a == 0.0 {
            assert_transparent(a, &format!("{label} {part}"));
        } else {
            assert_color(a, e, &format!("{label} {part}"));
        }
    }
    if expected.border_width > 0.0 {
        assert_color(actual.border, expected.border, &format!("{label} border"));
    }
    for (a, e, part) in [
        (actual.border_width, expected.border_width, "border_width"),
        (actual.height, expected.height, "height"),
        (actual.radius, expected.radius, "radius"),
        (actual.font_size, expected.font_size, "font_size"),
        (actual.padding_x, expected.padding_x, "padding_x"),
        (actual.opacity, expected.opacity, "opacity"),
    ] {
        assert_px(a, e, &format!("{label} {part}"));
    }
}

/// React: `ActionIcon` cỡ `md`, class `ds-quiet`.
#[test]
fn u5_b5_close_button_is_a_quiet_md_action_icon() {
    for theme in themes() {
        for state in every_state() {
            assert_same_style(
                close_button::style(state, &theme),
                action_icon::style(ButtonVariant::Quiet, ControlSize::Md, false, state, &theme),
                &format!("{theme:?} {state:?}"),
            );
        }
    }
}

#[test]
fn u5_b5_empty_state_is_muted_and_turns_danger_on_error() {
    for theme in themes() {
        let p = tokens::palette(theme.mode);
        let font = tokens::font_sizes(theme.size).sm;
        for (state, fg) in [(normal(), p.muted), (error(), p.danger)] {
            let s = empty_state::style(state, &theme);
            let label = format!("{theme:?} {state:?}");
            assert_color(s.fg, fg, &label);
            assert_transparent(s.bg, &label);
            assert_px(s.border_width, 0.0, &label);
            assert_px(s.font_size, font, &label);
        }
    }
}

#[test]
fn u5_b5_update_progress_text_is_xs() {
    for theme in themes() {
        let s = update_progress::style(normal(), &theme);
        let font = tokens::font_sizes(theme.size).xs;
        assert_px(s.font_size, font, &format!("{theme:?}"));
    }
}

#[test]
fn u5_b5_profile_card_is_a_hairline_surface_that_fills_on_hover() {
    for theme in themes() {
        let p = tokens::palette(theme.mode);
        for (state, bg) in [(normal(), p.surface), (hovered(), p.fill)] {
            let s = profile_card::style(state, &theme);
            let label = format!("{theme:?} {state:?}");
            assert_color(s.bg, bg, &label);
            assert_color(s.fg, p.ink, &label);
            assert_color(s.border, p.hairline, &label);
            assert_px(s.border_width, 1.0, &label);
            assert_px(s.radius, tokens::radii(theme.size).md, &label);
        }
    }
}

#[test]
fn u5_b5_checked_box_switch_and_segment_use_the_accent_fill() {
    let toggles: [(&str, StyleFn); 3] = [
        ("check_box_input", check_box_input::style),
        ("switch_input", switch_input::style),
        ("segmented_control", segmented_control::style),
    ];
    for theme in themes() {
        let accent = tokens::palette(theme.mode).accent_fill;
        for (name, style) in toggles {
            let label = format!("{name} {theme:?}");
            assert_color(style(selected(), &theme).bg, accent, &label);
            assert_ne!(style(normal(), &theme).bg, accent, "{label}: chưa chọn");
            assert_ne!(
                style(disabled(), &theme),
                style(normal(), &theme),
                "{label}"
            );
        }
    }
}

#[test]
fn u5_b5_check_box_has_the_small_radius_and_switch_is_a_pill() {
    for theme in themes() {
        let radii = tokens::radii(theme.size);
        for state in [normal(), selected()] {
            let label = format!("{theme:?} {state:?}");
            let check = check_box_input::style(state, &theme);
            assert_px(check.radius, radii.sm, &label);
            // D2: ô nhỏ, không quá 22px ở medium.
            assert!(
                check.height > 0.0 && check.height <= rem(theme.size, 1.375),
                "{label}: {check:?}"
            );
            assert_px(
                switch_input::style(state, &theme).radius,
                radii.pill,
                &label,
            );
        }
    }
}

#[test]
fn u5_b5_select_and_tags_share_the_field_input_frame() {
    let fields: [(&str, StyleFn); 2] = [
        ("select_input", select_input::style),
        ("tags_input", tags_input::style),
    ];
    for theme in themes() {
        for (name, style) in fields {
            for state in [normal(), hovered(), focused(), error(), disabled()] {
                assert_same_style(
                    style(state, &theme),
                    field_input::style(false, state, &theme),
                    &format!("{name} {theme:?} {state:?}"),
                );
            }
        }
    }
}

#[test]
fn u5_b5_search_input_is_a_pill_field() {
    for theme in themes() {
        for state in [normal(), hovered(), focused(), error(), disabled()] {
            assert_same_style(
                search_input::style(state, &theme),
                field_input::style(true, state, &theme),
                &format!("{theme:?} {state:?}"),
            );
        }
    }
}

#[test]
fn u5_b5_segmented_control_has_white_active_text() {
    for theme in themes() {
        let p = tokens::palette(theme.mode);
        let label = format!("{theme:?}");
        let active = segmented_control::style(selected(), &theme);
        assert_color(active.fg, p.on_dark, &label);
        assert_px(active.radius, tokens::radii(theme.size).md, &label);
        assert_px(active.font_size, tokens::font_sizes(theme.size).sm, &label);
        assert_color(
            segmented_control::style(disabled(), &theme).fg,
            p.line,
            &label,
        );
    }
}

#[test]
fn u5_b5_slider_label_is_sm_and_greys_out_when_disabled() {
    for theme in themes() {
        let p = tokens::palette(theme.mode);
        let label = format!("{theme:?}");
        let s = slider_input::style(normal(), &theme);
        assert_px(s.font_size, tokens::font_sizes(theme.size).sm, &label);
        assert_color(slider_input::style(disabled(), &theme).fg, p.line, &label);
    }
}

// ---------- bổ sung: gallery đọc đúng khoá của dữ liệu mẫu ----------

/// Khoá viết tay sai chỉ cho ra chữ rỗng trên gallery, không báo lỗi.
#[test]
fn u5_b1_gallery_sources_read_only_keys_present_in_the_data() {
    let data: serde_json::Value =
        serde_json::from_str(&crate_file("gallery-data.json")).expect("JSON hợp lệ");
    for section in ["buttons", "display", "inputs"] {
        let source = crate_file(&format!("src/gallery/{section}.rs"));
        let values = &data[section];
        let mut found = 0;
        for (call, is_list) in [("text(", false), ("list(", true)] {
            for owner in ["&self.data", "&data"] {
                let marker = format!("{call}{owner}, \"");
                for rest in source.split(&marker).skip(1) {
                    let key = rest.split('"').next().unwrap_or_default();
                    let value = &values[key];
                    if is_list {
                        let items = value.as_array();
                        assert!(
                            items.is_some_and(|items| !items.is_empty()
                                && items.iter().all(|item| item.is_string())),
                            "{section}.{key} phải là mảng chuỗi"
                        );
                    } else {
                        assert!(value.is_string(), "{section}.{key} phải là chuỗi");
                    }
                    found += 1;
                }
            }
        }
        assert!(found > 0, "không thấy chỗ đọc dữ liệu trong {section}.rs");
    }
    let len = |section: &str, key: &str| data[section][key].as_array().map_or(0, Vec::len);
    assert_eq!(len("buttons", "variants"), 8);
    assert_eq!(len("buttons", "sizes"), 5);
    assert!(
        len("inputs", "marks") >= 2,
        "thanh trượt cần ít nhất hai mốc"
    );
    for key in ["long", "vietnamese", "japanese"] {
        assert!(data["buttons"][key].is_string(), "buttons.{key}");
    }
    let profiles = data["display"]["profiles"].as_array().expect("profiles");
    let mut states = Vec::new();
    for profile in profiles {
        for key in ["name", "provider", "auth", "color", "state"] {
            assert!(profile[key].is_string(), "profile.{key}: {profile}");
        }
        let color = profile["color"].as_str().unwrap_or_default();
        assert!(
            gpui_kit::Rgba::try_from(color).is_ok(),
            "màu sai: {color:?}"
        );
        states.push(profile["state"].as_str().unwrap_or_default());
    }
    states.sort_unstable();
    assert_eq!(states, ["connected", "connecting", "disconnected"]);
}
