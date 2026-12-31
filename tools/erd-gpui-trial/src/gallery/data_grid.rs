//! Mục `DataGrid`: một lưới lớn sửa được và một lưới rộng chỉ xem.

use std::rc::Rc;

use gpui_kit::{
    AppContext, Context, Div, Entity, IntoElement, ParentElement, Render, Styled, Window, div, px,
};
use serde_json::Value;

use super::{block, list, row, text};
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::button::Button;
use crate::gc::display::data_grid::data_grid::{
    DataGrid, GridData, GridEditHooks, GridEditLabels, GridLabels, Handler,
};
use crate::gc::display::data_grid::edit::{GridEdit, GridPicker};
use crate::gc::display::data_grid::rows::GridRows;
use crate::theme::{AppTheme, rem};

const ROWS: usize = 100_000;
const WIDE_ROWS: usize = 200;
const WIDE_COLUMNS: usize = 100;
const PICKER_COLUMN: usize = 2;

type Row = Vec<Option<String>>;

pub struct DataGridSection {
    data: Value,
    /// Dữ liệu của lưới sửa được; lưới chỉ báo thay đổi, mục này giữ.
    main: GridData,
    grid: Entity<DataGrid>,
    wide: Entity<DataGrid>,
}

impl DataGridSection {
    pub fn new(data: Value, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let columns: Vec<String> = list(&data, "columns")
            .iter()
            .map(|name| name.to_string())
            .collect();
        let samples: Vec<Row> = serde_json::from_value(data["rows"].clone())
            .expect("data_grid rows are strings or null");
        let rows = GridRows::new(columns.len(), generate(&samples, ROWS));
        let main = GridData {
            columns: Rc::new(columns),
            rows: Rc::new(rows),
            has_more: false,
            loading: false,
            edit: Some(Rc::new(GridEdit {
                new_rows: Vec::new(),
                edited: Default::default(),
                deleted: Default::default(),
            })),
        };
        let hooks = hooks(&data, cx);
        let grid =
            cx.new(|cx| DataGrid::new(main.clone(), labels(&data), None, Some(hooks), window, cx));
        let wide_data = wide_data(&samples);
        let wide = cx.new(|cx| DataGrid::new(wide_data, labels(&data), None, None, window, cx));
        Self {
            data,
            main,
            grid,
            wide,
        }
    }

    pub fn open_menu(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.grid.update(cx, |grid, cx| grid.open_menu(window, cx));
    }

    fn change(
        &mut self,
        window: &mut Window,
        cx: &mut Context<Self>,
        run: impl FnOnce(&mut GridEdit),
    ) {
        let Some(edit) = &mut self.main.edit else {
            return;
        };
        run(Rc::make_mut(edit));
        let data = self.main.clone();
        self.grid
            .update(cx, |grid, cx| grid.set_data(data, window, cx));
    }

    fn toolbar(&self, theme: &AppTheme, cx: &mut Context<Self>) -> Div {
        let button = |key: &'static str, run: fn(&mut Self, &mut Window, &mut Context<Self>)| {
            Button::new(key, text(&self.data, key), ButtonVariant::Gray)
                .on_click(cx.listener(move |this, _, window, cx| run(this, window, cx)))
        };
        row(theme)
            .child(button("add_row", |this, window, cx| {
                let cols = this.main.columns.len();
                this.change(window, cx, |edit| edit.new_rows.insert(0, vec![None; cols]));
            }))
            .child(button("remove_new_row", |this, window, cx| {
                this.change(window, cx, |edit| {
                    if !edit.new_rows.is_empty() {
                        edit.new_rows.remove(0);
                    }
                });
            }))
            .child(button("fit_columns", |this, window, cx| {
                this.grid
                    .update(cx, |grid, cx| grid.fit_columns(window, cx));
            }))
    }
}

/// `row` là vị trí trên lưới; hàng mới đứng trước.
fn set_cell(edit: &mut GridEdit, row: usize, col: usize, value: Option<String>) {
    match row.checked_sub(edit.new_rows.len()) {
        None => edit.new_rows[row][col] = value,
        Some(loaded) if !edit.deleted.contains(&loaded) => {
            edit.edited.entry(loaded).or_default().insert(col, value);
        }
        Some(_) => {}
    }
}

pub(super) fn toggle_delete(edit: &mut GridEdit, rows: &[usize]) {
    let new_count = edit.new_rows.len();
    let restore = rows.iter().all(|row| !edit.can_edit(*row));
    for loaded in rows.iter().filter_map(|row| row.checked_sub(new_count)) {
        if restore {
            edit.deleted.remove(&loaded);
        } else {
            edit.deleted.insert(loaded);
        }
    }
}

fn handler<A: 'static>(
    cx: &mut Context<DataGridSection>,
    run: impl Fn(&mut GridEdit, A) + 'static,
) -> Handler<A> {
    let section = cx.weak_entity();
    Rc::new(move |value, window, cx| {
        let _ = section.update(cx, |section, cx| {
            section.change(window, cx, |edit| run(edit, value));
        });
    })
}

fn hooks(data: &Value, cx: &mut Context<DataGridSection>) -> GridEditHooks {
    let picked = text(data, "picked").to_string();
    let section = cx.weak_entity();
    let picker = GridPicker {
        label: text(data, "pick"),
        can_pick: Rc::new(|_, col| col == PICKER_COLUMN),
        on_pick: Rc::new(move |row, col, _, window, cx| {
            let _ = section.update(cx, |section, cx| {
                section.change(window, cx, |edit| {
                    set_cell(edit, row, col, Some(picked.clone()));
                });
            });
        }),
    };
    GridEditHooks {
        labels: GridEditLabels {
            set_null: text(data, "set_null"),
            delete_rows: text(data, "delete_rows"),
            restore_rows: text(data, "restore_rows"),
        },
        on_set_cell: handler(cx, |edit, (row, col, value)| {
            set_cell(edit, row, col, value)
        }),
        on_set_cells: handler(
            cx,
            |edit, (rows, cols, value): (Vec<_>, Vec<_>, Option<String>)| {
                for row in rows {
                    for col in &cols {
                        set_cell(edit, row, *col, value.clone());
                    }
                }
            },
        ),
        on_toggle_delete_rows: handler(cx, |edit, rows: Vec<usize>| toggle_delete(edit, &rows)),
        on_selection_change: Rc::new(|_, _, _| {}),
        picker: Some(picker),
    }
}

fn labels(data: &Value) -> GridLabels {
    GridLabels {
        null: text(data, "null"),
        copy: text(data, "copy"),
        copy_with_headers: text(data, "copy_with_headers"),
    }
}

/// Lặp các dòng mẫu; cột đầu là số thứ tự.
fn generate(samples: &[Row], count: usize) -> impl Iterator<Item = Row> {
    let rows = samples.iter().cycle().take(count).enumerate();
    rows.map(|(index, sample)| {
        let mut row = sample.clone();
        row[0] = Some((index + 1).to_string());
        row
    })
}

fn wide_data(samples: &[Row]) -> GridData {
    let columns = (0..WIDE_COLUMNS).map(|col| format!("column_{}", col + 1));
    let rows = (0..WIDE_ROWS).map(|row| {
        let values = &samples[row % samples.len()];
        (0..WIDE_COLUMNS)
            .map(|col| values[col % values.len()].clone())
            .collect()
    });
    GridData {
        columns: Rc::new(columns.collect()),
        rows: Rc::new(GridRows::new(WIDE_COLUMNS, rows)),
        has_more: false,
        loading: false,
        edit: None,
    }
}

impl Render for DataGridSection {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let frame = |height: f32| div().h(px(rem(theme.size, height))).min_w_0();
        let title = |key: &str| div().child(text(&self.data, key));
        div()
            .child(
                block("DataGrid", &theme)
                    .child(title("editable_title"))
                    .child(self.toolbar(&theme, cx))
                    .child(frame(24.0).child(self.grid.clone())),
            )
            .child(
                block("DataGrid (rộng)", &theme)
                    .child(title("wide_title"))
                    .child(frame(16.0).child(self.wide.clone())),
            )
    }
}
