//! U16: nguồn asset của app phải có đủ icon đang dùng và giữ nguyên bộ mặc định.

use erd_gpui_trial::assets::AppAssets;
use gpui_kit::AssetSource;
use gpui_kit::assets::{Assets, IconName as FullIcon};
use gpui_kit::component::IconName;

const EXTRA: [&str; 4] = [
    "icons/zoom-in.svg",
    "icons/zoom-out.svg",
    "icons/table-2.svg",
    "icons/spline.svg",
];

fn paths(source: &impl AssetSource, prefix: &str) -> Vec<String> {
    let list = source.list(prefix).expect("list");
    list.iter().map(|path| path.to_string()).collect()
}

fn text_of(path: &str) -> String {
    let bytes = AppAssets
        .load(path)
        .unwrap_or_else(|error| panic!("{path}: {error}"))
        .unwrap_or_else(|| panic!("{path}: không có"));
    String::from_utf8(bytes.into_owned()).unwrap_or_else(|_| panic!("{path}: không phải UTF-8"))
}

// U16 bước 1

#[test]
fn u16_b1_loads_the_four_missing_icons() {
    for path in EXTRA {
        let text = text_of(path);
        assert!(text.starts_with("<svg"), "{path}: {text:?}");
    }
}

#[test]
fn u16_b1_loads_every_icon_used_by_the_app() {
    // Liệt kê bằng `grep -rE "(FullIcon|IconName)::" src`.
    let full = [
        FullIcon::ZoomIn,
        FullIcon::ZoomOut,
        FullIcon::Table2,
        FullIcon::Spline,
    ];
    let component = [
        IconName::Moon,
        IconName::Sun,
        IconName::Search,
        IconName::Maximize,
        IconName::Close,
        IconName::WindowRestore,
        IconName::WindowMaximize,
        IconName::WindowMinimize,
        IconName::WindowClose,
    ];
    for icon in full
        .into_iter()
        .chain(component.into_iter().map(FullIcon::from))
    {
        // Icon cửa sổ của kit mở đầu bằng khai báo XML.
        let path = icon.path();
        assert!(text_of(&path).contains("<svg"), "{path}");
    }
}

#[test]
fn u16_b1_list_merges_both_sources_sorted_without_duplicates() {
    let defaults = paths(&Assets, "");
    let merged = paths(&AppAssets, "");

    for path in defaults.iter().map(String::as_str).chain(EXTRA) {
        assert!(merged.iter().any(|p| p == path), "thiếu {path}");
    }
    // Tăng chặt = đã sắp xếp và không trùng.
    for pair in merged.windows(2) {
        assert!(pair[0] < pair[1], "sai thứ tự hoặc trùng: {pair:?}");
    }
    for path in &merged {
        assert!(matches!(AppAssets.load(path), Ok(Some(_))), "{path}");
    }
    // Chỉ thêm icon đang dùng, không nhúng cả catalog.
    let added = merged.iter().filter(|p| !defaults.contains(p)).count();
    assert!(added <= 60, "thêm {added} icon ngoài bộ mặc định");
}

#[test]
fn u16_b1_list_filters_both_sources_by_prefix() {
    let zoom = paths(&AppAssets, "icons/zoom-");
    assert_eq!(zoom, ["icons/zoom-in.svg", "icons/zoom-out.svg"]);
    assert_eq!(paths(&AppAssets, "khong-co/"), Vec::<String>::new());
}

// RG-U16-01

#[test]
fn rg_u16_01_every_default_asset_loads_the_same_bytes() {
    let defaults = paths(&Assets, "");
    assert!(!defaults.is_empty());
    for path in defaults {
        let want = Assets.load(&path).expect("bộ mặc định");
        let got = AppAssets
            .load(&path)
            .unwrap_or_else(|error| panic!("{path}: {error}"));
        assert!(want.is_some(), "{path}");
        assert_eq!(got, want, "{path}");
    }
}

#[test]
fn rg_u16_01_empty_and_unknown_paths_behave_like_the_default_source() {
    assert_eq!(AppAssets.load("").expect("đường dẫn rỗng"), None);

    for path in ["icons/khong-co.svg", "icons/zoom-in", "zoom-in.svg"] {
        let want = Assets.load(path).expect_err(path).to_string();
        let got = AppAssets.load(path).expect_err(path).to_string();
        assert_eq!(got, want, "{path}");
    }
}
