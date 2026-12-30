//! U10c: màu đánh dấu document trong lưới Mongo, cùng quy ước với `DataGrid`.

use super::row_mark;
use crate::gc::display::mongo_view::mongo_docs::DocState;
use crate::theme::UiMode;
use crate::theme::tokens::palette;

#[test]
fn u10_row_mark_follows_the_data_grid_colors_in_both_modes() {
    for mode in [UiMode::Light, UiMode::Dark] {
        let p = palette(mode);
        for (state, expected) in [
            (DocState::Loaded, None),
            (DocState::New, Some(p.row_new)),
            (DocState::Edited, Some(p.row_edited)),
            (DocState::Deleted, Some(p.red)),
        ] {
            assert_eq!(row_mark(state, &p), expected, "{mode:?} {state:?}");
        }
    }
}
