//! Phần sửa ô không phụ thuộc cửa sổ; hành vi theo `useGridEdit.ts`.

use std::collections::{HashMap, HashSet};
use std::rc::Rc;

use gpui_kit::{App, SharedString, Window};

/// Thay đổi chưa lưu. Khoá của `edited`, `deleted` là chỉ số hàng đã tải; hàng mới đứng trước.
#[derive(Debug, Clone, PartialEq)]
pub struct GridEdit {
    pub new_rows: Vec<Vec<Option<String>>>,
    pub edited: HashMap<usize, HashMap<usize, Option<String>>>,
    pub deleted: HashSet<usize>,
}

impl GridEdit {
    /// `row` là vị trí trên lưới; hàng đã xoá không sửa được.
    pub fn can_edit(&self, row: usize) -> bool {
        row.checked_sub(self.new_rows.len())
            .is_none_or(|loaded| !self.deleted.contains(&loaded))
    }
}

/// `(hàng, cột)`.
pub type CanPick = Rc<dyn Fn(usize, usize) -> bool>;
/// `(hàng, cột, chữ đang gõ)`.
pub type OnPick = Rc<dyn Fn(usize, usize, &str, &mut Window, &mut App)>;

/// Nút chọn giá trị trong ô đang sửa.
#[derive(Clone)]
pub struct GridPicker {
    pub label: SharedString,
    pub can_pick: CanPick,
    pub on_pick: OnPick,
}

#[derive(Debug, Clone, PartialEq)]
pub enum EditAction {
    /// Mở ô sửa; `None` giữ giá trị đang có.
    Open(Option<String>),
    SetNull,
    SetEmpty,
    Commit,
    Cancel,
    CommitMove(i32),
}

/// `modifier` là Ctrl, Meta hay Alt. `editing` là phím gõ trong ô sửa.
pub fn key_action(key: &str, modifier: bool, shift: bool, editing: bool) -> Option<EditAction> {
    if editing {
        return match key {
            "enter" => Some(EditAction::Commit),
            "escape" => Some(EditAction::Cancel),
            "tab" => Some(EditAction::CommitMove(if shift { -1 } else { 1 })),
            _ => None,
        };
    }
    match key {
        "f2" => Some(EditAction::Open(None)),
        "delete" => Some(EditAction::SetEmpty),
        // Bộ gõ đang ghép chữ: mở ô trống để chữ vào thẳng ô.
        "process" => Some(EditAction::Open(Some(String::new()))),
        "0" if modifier => Some(EditAction::SetNull),
        _ if !modifier && key.chars().count() == 1 => Some(EditAction::Open(Some(key.to_owned()))),
        _ => None,
    }
}

/// Ô NULL chỉ lưu khi đã gõ hoặc có chữ; ô có giá trị chỉ lưu khi chữ khác.
pub fn should_save(original: Option<&str>, text: &str, typed: bool) -> bool {
    match original {
        None => typed || !text.is_empty(),
        Some(original) => original != text,
    }
}
