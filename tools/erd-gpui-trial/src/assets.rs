//! Nguồn asset của app: bộ icon mặc định và các icon bộ đó không có.

use std::borrow::Cow;

use gpui_kit::assets::{Assets, icon_assets};
use gpui_kit::{AssetSource, Result, SharedString};

icon_assets!(
    ExtraIcons,
    [
        ZoomIn,
        ZoomOut,
        CircleMinus,
        FoldVertical,
        UnfoldVertical,
        X,
        Table2,
        Spline,
        Cable,
        Unplug,
        FileDown,
        FileUp,
        ClipboardList,
        RotateCcw,
        Trash
    ]
);

/// Bộ icon của gpui-kit không có `trash-2` (lucide) nên nhúng file riêng.
pub const TRASH_2_ICON: &str = "icons/trash-2.svg";
const TRASH_2_SVG: &[u8] = include_bytes!("icons/trash-2.svg");

pub struct AppAssets;

impl AssetSource for AppAssets {
    fn load(&self, path: &str) -> Result<Option<Cow<'static, [u8]>>> {
        if path == TRASH_2_ICON {
            return Ok(Some(Cow::Borrowed(TRASH_2_SVG)));
        }
        match ExtraIcons.load(path)? {
            Some(bytes) => Ok(Some(bytes)),
            None => Assets.load(path),
        }
    }

    fn list(&self, path: &str) -> Result<Vec<SharedString>> {
        let mut paths = Assets.list(path)?;
        paths.extend(ExtraIcons.list(path)?);
        if TRASH_2_ICON.starts_with(path) {
            paths.push(TRASH_2_ICON.into());
        }
        paths.sort();
        paths.dedup();
        Ok(paths)
    }
}
