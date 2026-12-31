//! U8: DataGrid. Kỳ vọng theo plan và component React hiện tại (`FC/display/dataGrid/`).
//!
//! `row` là vị trí trên lưới (hàng mới đứng trước); `target()` trả (hàng, cột) tăng dần.

mod ui;

use std::collections::{HashMap, HashSet};
use std::rc::Rc;

use erd_gpui_trial::cli::{UiMode, UiSize};
use erd_gpui_trial::gc::display::data_grid::data_grid::{
    clip, fit_width, should_load_more, style, visible_range,
};
use erd_gpui_trial::gc::display::data_grid::edit::{
    EditAction, GridEdit, GridPicker, key_action, should_save,
};
use erd_gpui_trial::gc::display::data_grid::rows::GridRows;
use erd_gpui_trial::gc::display::data_grid::selection::{
    Arrow, Cell, GridSelection, SelKind, to_tsv,
};
use erd_gpui_trial::gc::{ComponentStyle, VisualState};
use erd_gpui_trial::theme::{AppTheme, rem, tokens};
use gpui_kit::{App, SharedString, Window};
use ui::{assert_color, assert_px, assert_transparent, hex};

fn at(row: usize, col: usize) -> Cell {
    Cell { row, col }
}

/// Lưới 5 hàng x 4 cột.
fn grid() -> GridSelection {
    GridSelection::new(5, 4)
}

fn assert_target(sel: &GridSelection, rows: &[usize], cols: &[usize], label: &str) {
    assert_eq!(sel.target(), (rows.to_vec(), cols.to_vec()), "{label}");
}

fn assert_empty(sel: &GridSelection, label: &str) {
    assert_eq!(sel.cursor(), None, "{label}: con trỏ");
    assert_eq!(sel.kind(), None, "{label}: kiểu");
    assert_eq!(sel.selected_rows(), Vec::<usize>::new(), "{label}: hàng");
    let (rows, cols) = sel.target();
    assert!(
        rows.is_empty() && cols.is_empty(),
        "{label}: {rows:?} {cols:?}"
    );
}

// ---------- b1: chọn ô ----------

#[test]
fn u8_b1_starts_with_nothing_selected() {
    assert_empty(&grid(), "mới tạo");
}

#[test]
fn u8_b1_click_selects_one_cell_and_reports_its_row() {
    let mut s = grid();
    s.click(at(1, 2), false, false);
    assert_eq!(s.cursor(), Some(at(1, 2)));
    assert_eq!(s.kind(), Some(SelKind::Cell));
    assert_eq!(s.selected_rows(), vec![1]);
    assert_target(&s, &[1], &[2], "một ô");
    s.click(at(1, 2), false, false);
    assert_target(&s, &[1], &[2], "click lại ô vẫn chọn");
}

#[test]
fn u8_b1_shift_click_keeps_the_anchor() {
    let mut s = grid();
    s.click(at(2, 2), false, false);
    s.click(at(0, 1), true, false);
    assert_eq!(s.cursor(), Some(at(0, 1)));
    assert_target(&s, &[0, 1, 2], &[1, 2], "lên trái");
    assert_eq!(s.selected_rows(), vec![0], "vùng ô: hàng của con trỏ");
    s.click(at(4, 3), true, false);
    assert_target(&s, &[2, 3, 4], &[2, 3], "xuống phải, anchor giữ (2, 2)");
    s.click(at(1, 1), false, false);
    assert_target(&s, &[1], &[1], "click thường thu về một ô");
}

#[test]
fn u8_b1_shift_click_without_a_selection_and_ctrl_click_select_the_cell() {
    let mut s = grid();
    s.click(at(1, 1), true, false);
    assert_target(&s, &[1], &[1], "shift khi chưa chọn");
    s.click(at(3, 2), false, true);
    assert_target(&s, &[3], &[2], "ctrl trên ô như click thường");
}

#[test]
fn u8_b1_drag_extends_the_rectangle_from_the_pressed_cell() {
    let mut s = grid();
    s.click(at(3, 2), false, false);
    s.drag_to(at(1, 0));
    assert_eq!(s.cursor(), Some(at(1, 0)));
    assert_target(&s, &[1, 2, 3], &[0, 1, 2], "kéo lên trái");
    s.drag_to(at(4, 3));
    assert_target(&s, &[3, 4], &[2, 3], "kéo sang phía kia, anchor giữ");
}

#[test]
fn u8_b1_drag_does_not_change_a_column_or_row_selection() {
    let mut s = grid();
    s.select_col(1, false, false);
    s.drag_to(at(3, 3));
    assert_eq!(s.kind(), Some(SelKind::Col));
    assert_target(&s, &[0, 1, 2, 3, 4], &[1], "cột");
    s.select_row(2, false, false);
    s.drag_to(at(4, 3));
    assert_eq!(s.kind(), Some(SelKind::Row));
    assert_eq!(s.selected_rows(), vec![2]);
}

// ---------- b1: mũi tên ----------

#[test]
fn u8_b1_the_first_arrow_selects_the_first_cell() {
    for arrow in [Arrow::Left, Arrow::Right, Arrow::Up, Arrow::Down] {
        for shift in [false, true] {
            let mut s = grid();
            s.key(arrow, shift);
            assert_eq!(s.cursor(), Some(at(0, 0)), "{arrow:?} shift {shift}");
            assert_target(&s, &[0], &[0], "một ô");
        }
    }
}

#[test]
fn u8_b1_arrows_move_and_stop_at_the_edges() {
    let mut s = grid();
    s.click(at(1, 1), false, false);
    for (arrow, expected) in [
        (Arrow::Down, at(2, 1)),
        (Arrow::Right, at(2, 2)),
        (Arrow::Up, at(1, 2)),
        (Arrow::Left, at(1, 1)),
    ] {
        s.key(arrow, false);
        assert_eq!(s.cursor(), Some(expected), "{arrow:?}");
    }
    s.click(at(0, 0), false, false);
    s.key(Arrow::Up, false);
    s.key(Arrow::Left, false);
    assert_eq!(s.cursor(), Some(at(0, 0)), "góc trên trái");
    s.click(at(4, 3), false, false);
    s.key(Arrow::Down, false);
    s.key(Arrow::Right, false);
    assert_eq!(s.cursor(), Some(at(4, 3)), "góc dưới phải");
}

#[test]
fn u8_b1_shift_arrows_grow_and_shrink_around_the_anchor() {
    let mut s = grid();
    s.click(at(1, 1), false, false);
    s.key(Arrow::Down, true);
    s.key(Arrow::Right, true);
    assert_target(&s, &[1, 2], &[1, 2], "mở");
    s.key(Arrow::Up, true);
    s.key(Arrow::Up, true);
    assert_target(&s, &[0, 1], &[1, 2], "qua anchor");
    s.key(Arrow::Down, false);
    assert_target(&s, &[1], &[2], "mũi tên thường thu về một ô");
}

#[test]
fn u8_b1_arrows_leave_a_row_or_column_selection() {
    let mut s = grid();
    s.select_row(1, false, false);
    s.key(Arrow::Down, false);
    assert_eq!(s.kind(), Some(SelKind::Cell));
    assert_target(&s, &[2], &[0], "từ hàng");
    s.select_col(2, false, false);
    s.key(Arrow::Down, true);
    assert_eq!(s.kind(), Some(SelKind::Cell));
    assert_target(&s, &[2, 3], &[2], "shift từ cột: anchor là con trỏ");
}

// ---------- b1: chọn cột, hàng ----------

#[test]
fn u8_b1_columns_are_replaced_toggled_and_ranged() {
    let all = [0, 1, 2, 3, 4];
    let mut s = grid();
    s.select_col(1, false, false);
    assert_eq!(s.kind(), Some(SelKind::Col));
    assert_eq!(s.cursor(), Some(at(0, 1)));
    assert_eq!(s.selected_rows(), Vec::<usize>::new());
    assert_target(&s, &all, &[1], "một cột");
    s.select_col(3, false, true);
    s.select_col(0, false, true);
    assert_target(&s, &all, &[0, 1, 3], "ctrl thêm, tăng dần");
    s.select_col(1, false, true);
    assert_target(&s, &all, &[0, 3], "ctrl bỏ");
    s.select_col(2, false, false);
    assert_target(&s, &all, &[2], "click thường thay");
    s.select_col(2, false, false);
    assert_target(&s, &all, &[2], "click lại cột vẫn chọn");
    s.select_col(2, false, true);
    assert_empty(&s, "ctrl bỏ cột cuối");
}

#[test]
fn u8_b1_shift_on_a_column_starts_from_the_anchor_or_the_active_cell() {
    let all = [0, 1, 2, 3, 4];
    let mut s = grid();
    s.select_col(2, false, false);
    s.select_col(0, true, false);
    assert_target(&s, &all, &[0, 1, 2], "từ cột 2");
    s.select_col(3, true, false);
    assert_target(&s, &all, &[2, 3], "anchor giữ ở cột 2");

    let mut s = grid();
    s.click(at(3, 2), false, false);
    s.select_col(1, true, false);
    assert_eq!(s.cursor(), Some(at(3, 1)), "giữ hàng của con trỏ");
    assert_target(&s, &all, &[1, 2], "từ cột của ô đang chọn");

    let mut s = grid();
    s.select_col(1, true, false);
    assert_target(&s, &all, &[1], "chưa chọn gì");
}

#[test]
fn u8_b1_a_plain_click_on_the_only_selected_row_clears_it() {
    let cols = [0, 1, 2, 3];
    let mut s = grid();
    s.click(at(0, 2), false, false);
    s.select_row(3, false, false);
    assert_eq!(s.kind(), Some(SelKind::Row));
    assert_eq!(s.cursor(), Some(at(3, 2)), "giữ cột của con trỏ");
    assert_target(&s, &[3], &cols, "một hàng");
    s.select_row(3, false, false);
    assert_empty(&s, "click lại");

    s.select_row(1, false, false);
    s.select_row(4, false, true);
    s.select_row(4, false, false);
    assert_eq!(s.selected_rows(), vec![4], "đang chọn nhiều hàng thì giữ");
}

#[test]
fn u8_b1_ctrl_toggles_rows_and_counts_the_row_of_the_active_cell() {
    let mut s = grid();
    s.click(at(0, 1), false, false);
    s.select_row(2, false, true);
    assert_eq!(s.selected_rows(), vec![0, 2]);
    s.select_row(1, false, true);
    assert_eq!(s.selected_rows(), vec![0, 1, 2]);
    s.select_row(0, false, true);
    assert_eq!(s.selected_rows(), vec![1, 2]);
    s.select_row(1, false, true);
    s.select_row(2, false, true);
    assert_empty(&s, "bỏ hàng cuối cùng");
    s.select_row(1, false, true);
    assert_eq!(s.selected_rows(), vec![1], "ctrl khi chưa chọn");
}

#[test]
fn u8_b1_shift_on_a_row_selects_from_the_anchor() {
    let mut s = grid();
    s.click(at(2, 1), false, false);
    s.select_row(4, true, false);
    assert_eq!(s.selected_rows(), vec![2, 3, 4]);
    s.select_row(0, true, false);
    assert_eq!(s.selected_rows(), vec![0, 1, 2]);

    let mut s = grid();
    s.select_col(1, false, false);
    s.select_row(3, true, false);
    assert_eq!(s.selected_rows(), vec![3], "sau chọn cột");

    let mut s = grid();
    s.select_row(2, true, false);
    assert_eq!(s.selected_rows(), vec![2], "chưa chọn gì");
}

// ---------- b1: chuột phải ----------

#[test]
fn u8_b1_right_click_outside_the_cells_opens_no_menu_and_keeps_the_selection() {
    let mut s = grid();
    assert!(!s.context(None));
    assert_empty(&s, "chưa chọn");
    s.click(at(1, 1), false, false);
    assert!(!s.context(None));
    assert_target(&s, &[1], &[1], "giữ");
}

#[test]
fn u8_b1_right_click_inside_the_selection_keeps_it() {
    let mut s = grid();
    s.click(at(1, 1), false, false);
    s.click(at(2, 2), true, false);
    assert!(s.context(Some(at(1, 2))));
    assert_target(&s, &[1, 2], &[1, 2], "vùng ô");

    s.select_col(1, false, false);
    s.select_col(3, false, true);
    assert!(s.context(Some(at(4, 3))));
    assert_eq!(s.kind(), Some(SelKind::Col));
    assert_target(&s, &[0, 1, 2, 3, 4], &[1, 3], "cột");

    s.select_row(0, false, false);
    s.select_row(2, false, true);
    assert!(s.context(Some(at(2, 3))));
    assert_eq!(s.selected_rows(), vec![0, 2], "hàng");
}

#[test]
fn u8_b1_right_click_outside_the_selection_selects_that_cell() {
    let mut s = grid();
    assert!(s.context(Some(at(1, 1))));
    assert_target(&s, &[1], &[1], "chưa chọn gì");
    s.click(at(2, 2), true, false);
    assert!(s.context(Some(at(3, 1))));
    assert_target(&s, &[3], &[1], "ngoài vùng ô");

    s.select_col(1, false, false);
    assert!(s.context(Some(at(2, 2))));
    assert_eq!(s.kind(), Some(SelKind::Cell));
    assert_target(&s, &[2], &[2], "ngoài cột");

    s.select_row(1, false, false);
    assert!(s.context(Some(at(3, 0))));
    assert_eq!(s.kind(), Some(SelKind::Cell));
    assert_target(&s, &[3], &[0], "ngoài hàng");
}

// ---------- b1: số dòng, cột đổi ----------

#[test]
fn u8_b1_a_cursor_past_the_new_count_clears_the_selection() {
    for (rows, cols, label) in [(3, 4, "ít dòng"), (5, 2, "ít cột"), (0, 0, "rỗng")] {
        let mut s = grid();
        s.click(at(3, 2), false, false);
        s.set_count(rows, cols);
        assert_empty(&s, label);
    }
    let mut s = grid();
    s.click(at(2, 1), false, false);
    s.set_count(3, 2);
    assert_target(&s, &[2], &[1], "con trỏ còn trong lưới thì giữ");
    s.key(Arrow::Down, false);
    s.key(Arrow::Right, false);
    assert_eq!(s.cursor(), Some(at(2, 1)), "kẹp theo số mới");
}

/// Con trỏ còn trong lưới nhưng anchor đã ra ngoài: chỉ số trả ra dùng để đọc và sửa dữ liệu.
#[test]
fn u8_b1_the_target_never_points_past_the_new_count() {
    let mut s = grid();
    s.click(at(4, 3), false, false);
    s.click(at(1, 1), true, false);
    s.set_count(3, 2);
    let (rows, cols) = s.target();
    assert!(rows.iter().all(|&r| r < 3), "{rows:?}");
    assert!(cols.iter().all(|&c| c < 2), "{cols:?}");
}

#[test]
fn u8_b1_an_empty_grid_ignores_arrows_and_header_clicks() {
    let mut s = GridSelection::new(0, 3);
    s.key(Arrow::Down, false);
    s.key(Arrow::Right, true);
    assert_empty(&s, "mũi tên");
    s.select_col(1, false, false);
    assert_empty(&s, "header của kết quả 0 dòng");

    let mut s = GridSelection::new(0, 0);
    s.key(Arrow::Down, false);
    assert_empty(&s, "0 x 0");
}

// ---------- b1: TSV ----------

fn columns(names: &[&str]) -> Vec<String> {
    names.iter().map(|s| s.to_string()).collect()
}

fn row(values: &[Option<&str>]) -> Vec<Option<String>> {
    values.iter().map(|v| v.map(str::to_string)).collect()
}

#[test]
fn u8_b1_tsv_separates_with_tabs_and_newlines_with_and_without_headers() {
    let names = columns(&["id", "name"]);
    let rows = [
        row(&[Some("1"), Some("Nguyễn")]),
        row(&[Some("2"), Some("日本語")]),
    ];
    assert_eq!(to_tsv(&names, &rows, false), "1\tNguyễn\n2\t日本語");
    assert_eq!(
        to_tsv(&names, &rows, true),
        "id\tname\n1\tNguyễn\n2\t日本語"
    );
}

#[test]
fn u8_b1_tsv_writes_null_and_empty_as_nothing() {
    let names = columns(&["a", "b", "c"]);
    let rows = [row(&[None, Some(""), None]), row(&[None, None, Some("x")])];
    assert_eq!(to_tsv(&names, &rows, false), "\t\t\n\t\tx");
}

#[test]
fn u8_b1_tsv_quotes_tabs_line_breaks_and_quotes() {
    let names = columns(&["v"]);
    for (value, expected) in [
        ("a\tb", "\"a\tb\""),
        ("a\nb", "\"a\nb\""),
        ("a\rb", "\"a\rb\""),
        ("say \"hi\"", "\"say \"\"hi\"\"\""),
        ("a,b 'c' \\d", "a,b 'c' \\d"),
    ] {
        assert_eq!(
            to_tsv(&names, &[row(&[Some(value)])], false),
            expected,
            "{value:?}"
        );
    }
    let names = columns(&["a\tb", "say \"x\""]);
    assert_eq!(to_tsv(&names, &[], true), "\"a\tb\"\t\"say \"\"x\"\"\"");
    assert_eq!(to_tsv(&names, &[], false), "");
}

// ---------- b2: phím ----------

fn outside(key: &str, modifier: bool) -> Option<EditAction> {
    key_action(key, modifier, false, false)
}

#[test]
fn u8_b2_keys_that_open_or_fill_a_cell() {
    assert_eq!(outside("f2", false), Some(EditAction::Open(None)));
    assert_eq!(outside("0", true), Some(EditAction::SetNull));
    assert_eq!(outside("delete", false), Some(EditAction::SetEmpty));
    assert_eq!(
        outside("process", false),
        Some(EditAction::Open(Some(String::new())))
    );
}

#[test]
fn u8_b2_a_single_character_opens_the_editor_with_it() {
    for key in ["a", "Z", "0", "7", " ", "\"", "é", "ệ", "あ"] {
        assert_eq!(
            outside(key, false),
            Some(EditAction::Open(Some(key.to_string()))),
            "{key:?}"
        );
    }
    assert_eq!(
        key_action("A", false, true, false),
        Some(EditAction::Open(Some("A".to_string()))),
        "shift không phải modifier"
    );
}

#[test]
fn u8_b2_shortcuts_and_named_keys_do_not_open_the_editor() {
    for key in ["a", "c", "v", "1", "あ"] {
        assert_eq!(outside(key, true), None, "modifier + {key}");
    }
    for key in [
        "enter",
        "escape",
        "tab",
        "shift",
        "backspace",
        "home",
        "end",
        "left",
        "down",
        "pageup",
        "f1",
        "f12",
        "",
    ] {
        assert_eq!(outside(key, false), None, "{key:?}");
    }
}

#[test]
fn u8_b2_keys_inside_the_editor() {
    let inside = |key: &str, shift: bool| key_action(key, false, shift, true);
    assert_eq!(inside("enter", false), Some(EditAction::Commit));
    assert_eq!(inside("escape", false), Some(EditAction::Cancel));
    assert_eq!(inside("tab", false), Some(EditAction::CommitMove(1)));
    assert_eq!(inside("tab", true), Some(EditAction::CommitMove(-1)));
    for key in ["a", "0", "delete", "f2", "process", "left", "backspace"] {
        assert_eq!(inside(key, false), None, "{key:?} ở lại ô sửa");
    }
    assert_eq!(key_action("0", true, false, true), None, "Ctrl+0 trong ô");
}

// ---------- b2: lưu và quyền sửa ----------

#[test]
fn u8_b2_a_null_cell_is_saved_only_after_typing_or_with_text() {
    assert!(!should_save(None, "", false), "mở rồi đóng");
    assert!(should_save(None, "", true), "gõ rồi xoá hết → chuỗi rỗng");
    assert!(should_save(None, "x", false));
    assert!(should_save(None, "x", true));
}

#[test]
fn u8_b2_a_value_is_saved_only_when_the_text_differs() {
    for typed in [false, true] {
        assert!(!should_save(Some("a"), "a", typed));
        assert!(!should_save(Some(""), "", typed));
        assert!(should_save(Some("a"), "b", typed));
        assert!(should_save(Some("a"), "", typed));
        assert!(
            should_save(Some("a"), "a ", typed),
            "không cắt khoảng trắng"
        );
        assert!(should_save(Some(""), "NULL", typed));
    }
}

#[test]
fn u8_b2_deleted_loaded_rows_cannot_be_edited_also_after_new_rows() {
    let mut edit = GridEdit {
        new_rows: Vec::new(),
        edited: HashMap::from([(2, HashMap::from([(0, None)]))]),
        deleted: HashSet::from([0, 2]),
    };
    let editable = |edit: &GridEdit| (0..5).map(|r| edit.can_edit(r)).collect::<Vec<_>>();
    assert_eq!(editable(&edit), [false, true, false, true, true]);
    edit.new_rows = vec![vec![None], vec![Some("n".to_string())]];
    // Hàng mới 0, 1; hàng đã tải i ở vị trí 2 + i.
    assert_eq!(editable(&edit), [true, true, false, true, false]);
}

#[test]
fn u8_b2_the_picker_is_a_cloneable_set_of_callbacks() {
    let picker = GridPicker {
        label: SharedString::from("Chọn ngày"),
        can_pick: Rc::new(|_, col| col == 1),
        on_pick: Rc::new(|_, _, _: &str, _: &mut Window, _: &mut App| {}),
    };
    let copy = picker.clone();
    assert!((copy.can_pick)(0, 1));
    assert!(!(copy.can_pick)(0, 0));
}

// ---------- b3: tải thêm ----------

/// 100 hàng đã tải, còn trang sau, chưa xin.
fn more(last_index: usize, new_count: usize) -> bool {
    should_load_more(last_index, new_count, 100, true, false, None)
}

#[test]
fn u8_b3_asks_for_more_within_ten_rows_of_the_end() {
    assert!(!more(0, 0));
    assert!(!more(88, 0), "còn 11 dòng");
    assert!(more(89, 0), "còn 10 dòng");
    assert!(more(99, 0));
    assert!(!more(91, 3), "hàng mới không tính là đã tải");
    assert!(more(92, 3));
    assert!(
        should_load_more(0, 0, 0, true, false, None),
        "trang rỗng còn trang sau"
    );
}

#[test]
fn u8_b3_does_not_ask_twice_while_loading_or_after_the_last_page() {
    assert!(
        !should_load_more(99, 0, 100, false, false, None),
        "hết trang"
    );
    assert!(!should_load_more(99, 0, 100, true, true, None), "đang tải");
    assert!(
        !should_load_more(99, 0, 100, true, false, Some(100)),
        "đã xin ở 100"
    );
    assert!(
        should_load_more(99, 0, 100, true, false, Some(50)),
        "trang mới đã về, kể cả trang ngắn"
    );
}

// ---------- b3: cột ----------

/// Như `DataGrid.tsx`: ceil(đo / tỷ lệ) + 17 (đệm ô và viền), kẹp 48..600, px ở cỡ medium.
#[test]
fn u8_b3_fit_width_adds_the_cell_extra_and_clamps() {
    for (measured, scale, expected) in [
        (0.0, 1.0, 48.0),
        (31.0, 1.0, 48.0),
        (32.0, 1.0, 49.0),
        (70.0, 1.0, 87.0),
        (70.2, 1.0, 88.0),
        (582.0, 1.0, 599.0),
        (583.0, 1.0, 600.0),
        (10_000.0, 1.0, 600.0),
        (508.5, 1.125, 469.0),
    ] {
        assert_eq!(
            fit_width(measured, scale),
            expected,
            "{measured} ở tỷ lệ {scale}"
        );
    }
}

#[test]
fn u8_b3_clip_cuts_by_characters() {
    assert_eq!(clip("", 3), "");
    assert_eq!(clip("abc", 0), "");
    assert_eq!(clip("abc", 3), "abc");
    assert_eq!(clip("abc", 200), "abc");
    assert_eq!(clip("abcdef", 3), "abc");
    assert_eq!(clip("こんにちは", 2), "こん");
    assert_eq!(clip("Việt Nam", 3), "Việ");
    assert_eq!(clip("a😀b", 2), "a😀");
    let long = "あ".repeat(1500);
    assert_eq!(clip(&long, 200).chars().count(), 200);
    assert_eq!(clip(&long, 1000).chars().count(), 1000);
}

// ---------- b3, PERF-U8-01: chỉ dựng hàng trong khung ----------

const ROW: f32 = 32.0;
/// Khung 800 px trừ header 32 px.
const BODY: f32 = 768.0;

/// Đủ mọi hàng nhìn thấy cộng 5 hàng đệm mỗi phía, không quá 35 hàng.
fn assert_window(offset: f32, count: usize) {
    let range = visible_range(offset, BODY, ROW, count, 5);
    let first = (offset / ROW).floor() as usize;
    let end = ((offset + BODY) / ROW).ceil() as usize;
    assert!(range.end <= count, "{offset}: {range:?} quá {count}");
    assert!(
        range.start <= first.saturating_sub(5) && range.end >= (end + 5).min(count),
        "{offset}: {range:?} thiếu hàng"
    );
    assert!(range.len() <= 35, "{offset}: {range:?} dựng quá 35 hàng");
}

#[test]
fn u8_b3_perf_u8_01_builds_at_most_35_rows_of_100_000() {
    let bottom = 100_000.0 * ROW - BODY;
    for offset in [0.0, 1.0, 31.0, 32.0, 1_600_016.0, bottom - 1.0, bottom] {
        assert_window(offset, 100_000);
        assert_window(offset, 1_000_000);
    }
}

#[test]
fn u8_b3_visible_range_stays_inside_small_and_shrunk_lists() {
    assert!(visible_range(0.0, BODY, ROW, 0, 5).is_empty(), "0 dòng");
    assert_eq!(visible_range(0.0, BODY, ROW, 3, 5), 0..3, "ít hơn khung");
    // Vị trí cuộn cũ sau khi bảng còn ít dòng hơn.
    let range = visible_range(100_000.0, BODY, ROW, 10, 5);
    assert!(range.start <= range.end && range.end <= 10, "{range:?}");
}

// ---------- style ----------

#[test]
fn u8_b3_text_is_small_and_ink_at_every_size_and_theme() {
    for mode in [UiMode::Light, UiMode::Dark] {
        for size in [UiSize::Small, UiSize::Medium, UiSize::Large] {
            let theme = AppTheme {
                mode,
                size,
                reduced_motion: false,
            };
            let style = style(VisualState::default(), &theme);
            let label = format!("{mode:?} {size:?}");
            assert_px(style.font_size, tokens::font_sizes(size).sm, &label);
            assert_color(style.fg, tokens::palette(mode).ink, &label);
        }
    }
}

#[test]
fn u8_b3_style_changes_only_with_selected_and_focused() {
    for mode in [UiMode::Light, UiMode::Dark] {
        for size in [UiSize::Small, UiSize::Medium, UiSize::Large] {
            let theme = AppTheme {
                mode,
                size,
                reduced_motion: false,
            };
            let p = tokens::palette(mode);
            let base = style(VisualState::default(), &theme);
            let label = format!("{mode:?} {size:?}");
            assert_transparent(base.bg, &label);
            assert_color(base.fg, p.ink, &label);
            assert_color(base.border, p.grid_major, &label);
            assert_px(base.border_width, 1.0, &label);
            assert_px(base.height, rem(size, 2.0), &label);
            assert_px(base.radius, 0.0, &label);
            assert_px(base.font_size, tokens::font_sizes(size).sm, &label);
            assert_px(base.padding_x, rem(size, 0.5), &label);
            assert_px(base.opacity, 1.0, &label);

            for bits in 0..64u8 {
                let on = |bit: u8| bits & (1 << bit) != 0;
                let state = VisualState {
                    hovered: on(0),
                    selected: on(1),
                    focused: on(2),
                    disabled: on(3),
                    loading: on(4),
                    error: on(5),
                };
                let actual = style(state, &theme);
                let label = format!("{label} {state:?}");
                let mut expected: ComponentStyle = base;
                if state.selected {
                    assert_color(actual.bg, tokens::fade(p.accent, 0.12), &label);
                    expected.bg = actual.bg;
                }
                if state.focused {
                    assert_color(actual.border, p.accent, &label);
                    assert_px(actual.border_width, 2.0, &label);
                    expected.border = actual.border;
                    expected.border_width = actual.border_width;
                }
                assert_eq!(actual, expected, "{label}");
            }
        }
    }
}

// ---------- b4: token ----------

#[test]
fn u8_b4_row_state_tokens_match_the_mantine_colors() {
    for (mode, row_new, row_edited) in [
        (UiMode::Light, 0x40c057, 0xfab005),
        (UiMode::Dark, 0x2f9e44, 0xf08c00),
    ] {
        let p = tokens::palette(mode);
        assert_color(p.row_new, hex(row_new), &format!("{mode:?} row_new"));
        assert_color(
            p.row_edited,
            hex(row_edited),
            &format!("{mode:?} row_edited"),
        );
    }
}

// ---------- b8: GridRows, mọi ô đã tải trong một bộ đệm chữ ----------

/// Mọi ô trong lưới đọc lại đúng như `rows`; hàng và cột ngay ngoài lưới là `None`.
fn assert_cells(cols: usize, rows: &[Vec<Option<String>>], label: &str) {
    let grid = GridRows::new(cols, rows.iter().cloned());
    assert_eq!(grid.len(), rows.len(), "{label}: len");
    assert_eq!(grid.is_empty(), rows.is_empty(), "{label}: is_empty");
    for (r, source) in rows.iter().enumerate() {
        for c in 0..cols {
            let expected = source.get(c).and_then(|cell| cell.as_deref());
            assert_eq!(grid.get(r, c), expected, "{label}: ({r}, {c})");
        }
        assert_eq!(grid.get(r, cols), None, "{label}: ({r}, {cols}) quá cột");
    }
    for c in 0..cols {
        assert_eq!(grid.get(rows.len(), c), None, "{label}: quá hàng, cột {c}");
    }
}

#[test]
fn u8_b8_reads_back_text_of_every_kind() {
    assert_cells(
        3,
        &[
            row(&[Some("abc"), Some("Nguyễn Thị Ệ"), Some("日本語のテキスト")]),
            row(&[Some("a😀👨‍👩‍👧b"), Some("a\tb"), Some("dòng 1\ndòng 2\r\n")]),
            row(&[Some("NULL"), Some(" "), Some("\0")]),
        ],
        "chữ",
    );
}

#[test]
fn u8_b8_a_million_character_cell_does_not_shift_its_neighbours() {
    // Ký tự 3 byte: vị trí trong bộ đệm khác số ký tự.
    let long = "あ".repeat(1_000_000);
    assert_cells(
        3,
        &[
            row(&[Some("trước"), Some(&long), Some("sau")]),
            row(&[Some("x"), None, Some("y")]),
        ],
        "ô dài",
    );
}

#[test]
fn u8_b8_null_and_empty_stay_different_wherever_they_are() {
    for (rows, label) in [
        (
            vec![
                row(&[None, Some("a"), Some("b")]),
                row(&[Some("c"), None, Some("d")]),
                row(&[Some("e"), Some("f"), None]),
            ],
            "NULL ở đầu, giữa, cuối",
        ),
        (
            vec![
                row(&[Some(""), Some("a"), Some("b")]),
                row(&[Some("c"), Some(""), Some("d")]),
                row(&[Some("e"), Some("f"), Some("")]),
            ],
            "rỗng ở đầu, giữa, cuối",
        ),
        (
            vec![
                row(&[None, None, None]),
                row(&[Some(""), Some(""), Some("")]),
                row(&[None, Some(""), None]),
                row(&[Some(""), None, Some("日")]),
                row(&[Some("z"), None, None]),
                row(&[None, None, Some("cuối")]),
            ],
            "liền nhau",
        ),
    ] {
        assert_cells(3, &rows, label);
    }
}

#[test]
fn u8_b8_short_rows_are_padded_with_null_and_long_rows_are_cut() {
    let grid = GridRows::new(
        3,
        [
            row(&[Some("a")]),
            row(&[Some("b"), Some("c"), Some("d"), Some("thừa"), None]),
            Vec::new(),
            row(&[Some("e"), Some(""), Some("f")]),
        ],
    );
    assert_eq!(grid.len(), 4);
    for (r, expected) in [
        [Some("a"), None, None],
        [Some("b"), Some("c"), Some("d")],
        [None, None, None],
        [Some("e"), Some(""), Some("f")],
    ]
    .into_iter()
    .enumerate()
    {
        for (c, value) in expected.into_iter().enumerate() {
            assert_eq!(grid.get(r, c), value, "({r}, {c})");
        }
        assert_eq!(grid.get(r, 3), None, "hàng {r}: cột thừa");
    }
}

#[test]
fn u8_b8_zero_rows_and_zero_columns() {
    let empty = GridRows::new(3, Vec::<Vec<Option<String>>>::new());
    assert_eq!(empty.len(), 0);
    assert!(empty.is_empty());
    assert_eq!(empty.get(0, 0), None);

    let no_cols = GridRows::new(
        0,
        [Vec::new(), row(&[Some("thừa")]), row(&[None, Some("x")])],
    );
    assert_eq!(no_cols.len(), 3, "số hàng không suy từ số ô");
    assert!(!no_cols.is_empty());
    for r in 0..4 {
        assert_eq!(no_cols.get(r, 0), None, "hàng {r}");
    }

    let nothing = GridRows::new(0, Vec::<Vec<Option<String>>>::new());
    assert_eq!(nothing.len(), 0);
    assert!(nothing.is_empty());
    assert_eq!(nothing.get(0, 0), None);
}

#[test]
fn u8_b8_indexes_outside_the_grid_are_none() {
    let grid = GridRows::new(
        2,
        [row(&[Some("a"), Some("b")]), row(&[Some("c"), Some("d")])],
    );
    for (r, c) in [
        (2, 0),
        (0, 2),
        // `row * cols + col` vẫn nằm trong mảng: không được đọc sang hàng kế.
        (0, 3),
        (2, 2),
        (usize::MAX, 0),
        (0, usize::MAX),
        (usize::MAX, usize::MAX),
        // `row * cols` tràn về 0.
        (usize::MAX / 2 + 1, 0),
        (1, usize::MAX),
    ] {
        assert_eq!(grid.get(r, c), None, "({r}, {c})");
    }
}

/// Chữ của các ô nằm nối nhau trong một bộ đệm; `get` trả lát cắt của nó, không dựng chuỗi mới.
#[test]
fn u8_b8_cells_share_one_text_buffer() {
    let grid = GridRows::new(
        3,
        [
            row(&[Some("ab"), None, Some("cde")]),
            row(&[Some(""), Some("日本"), Some("f")]),
        ],
    );
    let filled = [(0, 0), (0, 2), (1, 1), (1, 2)];
    for pair in filled.windows(2) {
        let [(r, c), (next_r, next_c)] = [pair[0], pair[1]];
        let cell = grid.get(r, c).expect("ô có chữ");
        let next = grid.get(next_r, next_c).expect("ô có chữ");
        assert_eq!(
            next.as_ptr() as usize,
            cell.as_ptr() as usize + cell.len(),
            "({next_r}, {next_c}) không nối sau ({r}, {c})"
        );
    }
}

#[test]
fn u8_b8_a_hundred_thousand_rows_read_back_at_both_ends_and_the_middle() {
    const ROWS: usize = 100_000;
    const COLS: usize = 12;
    let cell = |r: usize, c: usize| match (r + c) % 5 {
        0 => None,
        1 => Some(String::new()),
        2 => Some(format!("Đà Nẵng {r}:{c}")),
        _ => Some(format!("{r}:{c}")),
    };
    let grid = GridRows::new(
        COLS,
        (0..ROWS).map(|r| (0..COLS).map(|c| cell(r, c)).collect()),
    );
    assert_eq!(grid.len(), ROWS);
    for r in [0, 1, ROWS / 2 - 1, ROWS / 2, ROWS - 2, ROWS - 1] {
        for c in 0..COLS {
            assert_eq!(grid.get(r, c), cell(r, c).as_deref(), "({r}, {c})");
        }
    }
    assert_eq!(grid.get(ROWS, 0), None);
}

// ---------- RG-U8-01: copy từ hàng đã nén ra đúng như từ hàng gốc ----------

#[test]
fn u8_b8_rg_u8_01_tsv_of_rows_read_back_matches_the_source_rows() {
    let names = columns(&["id", "ghi chú", "tên"]);
    let rows = [
        row(&[Some("1"), None, Some("日本語")]),
        row(&[Some(""), Some("a\tb"), None]),
        row(&[None, Some("dòng 1\ndòng 2"), Some("")]),
        row(&[None, None, None]),
        row(&[Some("5"), Some("say \"hi\""), Some("cuối")]),
    ];
    let grid = GridRows::new(names.len(), rows.iter().cloned());
    let back: Vec<Vec<Option<String>>> = (0..grid.len())
        .map(|r| {
            (0..names.len())
                .map(|c| grid.get(r, c).map(str::to_string))
                .collect()
        })
        .collect();
    assert_eq!(back, rows);

    let body =
        "1\t\t日本語\n\t\"a\tb\"\t\n\t\"dòng 1\ndòng 2\"\t\n\t\t\n5\t\"say \"\"hi\"\"\"\tcuối";
    for (headers, expected) in [
        (false, body.to_string()),
        (true, format!("id\tghi chú\ttên\n{body}")),
    ] {
        assert_eq!(to_tsv(&names, &rows, headers), expected, "gốc {headers}");
        assert_eq!(
            to_tsv(&names, &back, headers),
            expected,
            "đọc lại {headers}"
        );
    }
}
