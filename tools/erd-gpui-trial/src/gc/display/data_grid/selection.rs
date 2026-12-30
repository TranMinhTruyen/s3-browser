//! Vùng chọn của lưới và chữ TSV; hành vi theo `useGridSelection.ts`.

use std::collections::BTreeSet;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Cell {
    pub row: usize,
    pub col: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum SelKind {
    Cell,
    Col,
    Row,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Arrow {
    Left,
    Right,
    Up,
    Down,
}

#[derive(Debug, Clone, PartialEq)]
pub struct GridSelection {
    rows: usize,
    cols: usize,
    cursor: Option<Cell>,
    anchor: Cell,
    kind: SelKind,
    /// Các hàng hoặc cột đang chọn khi `kind` là `Row` hoặc `Col`.
    picked: BTreeSet<usize>,
}

impl GridSelection {
    pub fn new(rows: usize, cols: usize) -> Self {
        Self {
            rows,
            cols,
            cursor: None,
            anchor: Cell { row: 0, col: 0 },
            kind: SelKind::Cell,
            picked: BTreeSet::new(),
        }
    }

    /// Con trỏ ra ngoài số dòng, cột mới thì bỏ chọn.
    pub fn set_count(&mut self, rows: usize, cols: usize) {
        (self.rows, self.cols) = (rows, cols);
        let Some(cursor) = self.cursor else {
            return;
        };
        if cursor.row >= rows || cursor.col >= cols {
            self.clear();
            return;
        }
        self.anchor.row = self.anchor.row.min(rows - 1);
        self.anchor.col = self.anchor.col.min(cols - 1);
        let limit = if self.kind == SelKind::Row {
            rows
        } else {
            cols
        };
        self.picked.retain(|index| *index < limit);
    }

    pub fn cursor(&self) -> Option<Cell> {
        self.cursor
    }

    pub fn kind(&self) -> Option<SelKind> {
        self.cursor.map(|_| self.kind)
    }

    pub fn click(&mut self, cell: Cell, shift: bool, _ctrl: bool) {
        if !shift || self.cursor.is_none() {
            self.anchor = cell;
        }
        self.set_cells(cell);
    }

    pub fn drag_to(&mut self, cell: Cell) {
        if self.kind() == Some(SelKind::Cell) {
            self.cursor = Some(cell);
        }
    }

    pub fn key(&mut self, arrow: Arrow, shift: bool) {
        if self.rows == 0 || self.cols == 0 {
            return;
        }
        let Some(from) = self.cursor else {
            self.click(Cell { row: 0, col: 0 }, false, false);
            return;
        };
        let mut next = from;
        match arrow {
            Arrow::Left => next.col = from.col.saturating_sub(1),
            Arrow::Right => next.col = (from.col + 1).min(self.cols - 1),
            Arrow::Up => next.row = from.row.saturating_sub(1),
            Arrow::Down => next.row = (from.row + 1).min(self.rows - 1),
        }
        if !shift {
            self.anchor = next;
        } else if self.kind != SelKind::Cell {
            self.anchor = from;
        }
        self.set_cells(next);
    }

    pub fn select_col(&mut self, col: usize, shift: bool, ctrl: bool) {
        if self.rows == 0 || col >= self.cols {
            return;
        }
        let row = self.cursor.map_or(0, |cursor| cursor.row);
        let cursor = Cell { row, col };
        if shift {
            let from = match (self.kind(), self.cursor) {
                (Some(SelKind::Col), _) => self.anchor.col,
                (_, Some(active)) => active.col,
                _ => col,
            };
            self.anchor = Cell { row, col: from };
            self.picked = (from.min(col)..=from.max(col)).collect();
        } else {
            let mut picked = BTreeSet::new();
            if ctrl && self.kind() == Some(SelKind::Col) {
                picked = std::mem::take(&mut self.picked);
            }
            if !(ctrl && picked.remove(&col)) {
                picked.insert(col);
            }
            self.anchor = cursor;
            self.picked = picked;
        }
        self.set_picked(SelKind::Col, cursor);
    }

    pub fn select_row(&mut self, row: usize, shift: bool, ctrl: bool) {
        if row >= self.rows || self.cols == 0 {
            return;
        }
        let col = self.cursor.map_or(0, |cursor| cursor.col);
        let cursor = Cell { row, col };
        if shift {
            if matches!(self.kind(), None | Some(SelKind::Col)) {
                self.anchor = cursor;
            }
            self.picked = (self.anchor.row.min(row)..=self.anchor.row.max(row)).collect();
        } else {
            // Click lại hàng đang chọn duy nhất thì bỏ chọn.
            let only = self.picked.len() == 1 && self.picked.contains(&row);
            if !ctrl && only && self.kind() == Some(SelKind::Row) {
                self.clear();
                return;
            }
            let mut picked = if ctrl {
                self.selected_rows().into_iter().collect()
            } else {
                BTreeSet::new()
            };
            if !(ctrl && picked.remove(&row)) {
                picked.insert(row);
            }
            self.anchor = cursor;
            self.picked = picked;
        }
        self.set_picked(SelKind::Row, cursor);
    }

    /// Chuột phải: trong vùng chọn thì giữ, ngoài thì chọn ô đó; ngoài các ô thì không mở menu.
    pub fn context(&mut self, cell: Option<Cell>) -> bool {
        let Some(cell) = cell else {
            return false;
        };
        if !self.contains(cell) {
            self.click(cell, false, false);
        }
        true
    }

    pub fn contains(&self, cell: Cell) -> bool {
        let Some(cursor) = self.cursor else {
            return false;
        };
        let within = |a: usize, b: usize, at: usize| a.min(b) <= at && at <= a.max(b);
        match self.kind {
            SelKind::Row => self.picked.contains(&cell.row),
            SelKind::Col => self.picked.contains(&cell.col),
            SelKind::Cell => {
                within(self.anchor.row, cursor.row, cell.row)
                    && within(self.anchor.col, cursor.col, cell.col)
            }
        }
    }

    /// Các hàng được chọn; chọn ô thì là hàng của con trỏ.
    pub fn selected_rows(&self) -> Vec<usize> {
        match (self.kind(), self.cursor) {
            (Some(SelKind::Row), _) => self.picked.iter().copied().collect(),
            (Some(SelKind::Cell), Some(cursor)) => vec![cursor.row],
            _ => Vec::new(),
        }
    }

    /// (hàng, cột) trong vùng chọn, tăng dần.
    pub fn target(&self) -> (Vec<usize>, Vec<usize>) {
        let Some(cursor) = self.cursor else {
            return (Vec::new(), Vec::new());
        };
        let span = |a: usize, b: usize| (a.min(b)..=a.max(b)).collect::<Vec<_>>();
        let picked = || self.picked.iter().copied().collect::<Vec<_>>();
        match self.kind {
            SelKind::Row => (picked(), (0..self.cols).collect()),
            SelKind::Col => ((0..self.rows).collect(), picked()),
            SelKind::Cell => (
                span(self.anchor.row, cursor.row),
                span(self.anchor.col, cursor.col),
            ),
        }
    }

    fn set_cells(&mut self, cursor: Cell) {
        self.cursor = Some(cursor);
        self.kind = SelKind::Cell;
        self.picked.clear();
    }

    /// Bỏ hàng, cột cuối cùng thì không còn gì được chọn.
    fn set_picked(&mut self, kind: SelKind, cursor: Cell) {
        if self.picked.is_empty() {
            self.clear();
            return;
        }
        self.cursor = Some(cursor);
        self.kind = kind;
    }

    fn clear(&mut self) {
        *self = Self::new(self.rows, self.cols);
    }
}

/// Tab giữa cột, xuống dòng giữa hàng, NULL là rỗng; để dán vào Excel.
pub fn to_tsv(columns: &[String], rows: &[Vec<Option<String>>], with_headers: bool) -> String {
    let quote = |value: &str| {
        if value.contains(['\t', '\n', '\r', '"']) {
            format!("\"{}\"", value.replace('"', "\"\""))
        } else {
            value.to_owned()
        }
    };
    let line = |values: &[Option<String>]| {
        let cells = values
            .iter()
            .map(|value| value.as_deref().map(quote).unwrap_or_default());
        cells.collect::<Vec<_>>().join("\t")
    };
    let header = with_headers.then(|| {
        let names = columns.iter().map(|name| quote(name));
        names.collect::<Vec<_>>().join("\t")
    });
    let lines = header
        .into_iter()
        .chain(rows.iter().map(|row| line(row)))
        .collect::<Vec<_>>();
    lines.join("\n")
}
