//! Mục `mongo`: bộ xem document với vài document sửa được, hoặc 10.000 document chỉ xem.

use std::rc::Rc;

use gpui_kit::{
    AppContext, Context, Entity, IntoElement, ParentElement, Render, Styled, Window, div, px,
};
use serde_json::{Value, json};

use super::data_grid::toggle_delete;
use super::{row, text};
use crate::cli::OpenId;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::button::Button;
use crate::gc::display::data_grid::data_grid::Handler;
use crate::gc::display::data_grid::edit::GridEdit;
use crate::gc::display::mongo_view::mongo_docs::DocChanges;
use crate::gc::display::mongo_view::mongo_document_view::{
    MongoData, MongoDocumentView, MongoHooks, MongoLabels,
};
use crate::theme::{AppTheme, rem};

const MANY: usize = 10_000;

pub struct MongoSection {
    data: Value,
    /// Dữ liệu đang xem; bộ xem chỉ báo thay đổi, mục này giữ.
    main: MongoData,
    view: Entity<MongoDocumentView>,
}

impl MongoSection {
    pub fn new(data: Value, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let main = sample_data(&data);
        let shown = copy(&main);
        let hooks = hooks(cx);
        let labels = labels(&data["labels"]);
        let view =
            cx.new(|cx| MongoDocumentView::new(shown, labels, Some(hooks), None, window, cx));
        Self { data, main, view }
    }

    /// Mở sẵn ô sửa của chế độ Cây, trên hai document ngắn để mọi dòng vừa màn hình.
    pub fn open(&mut self, id: OpenId, window: &mut Window, cx: &mut Context<Self>) {
        if !matches!(id, OpenId::MongoAdd | OpenId::MongoEdit) {
            return;
        }
        let doc = |oid: &str, name: &str| raw(&json!({ "_id": { "$oid": oid }, "name": name }));
        let rows = vec![
            doc("65a4f0c2e1b2c3d400000001", "Bàn phím"),
            doc("65a4f0c2e1b2c3d400000002", "Chuột"),
        ];
        let edit = GridEdit {
            new_rows: Vec::new(),
            edited: Default::default(),
            deleted: Default::default(),
        };
        let data = MongoData {
            edit: Some(Rc::new(edit)),
            ..read_only(rows)
        };
        self.show(data, cx);
        let edit = id == OpenId::MongoEdit;
        self.view
            .update(cx, |view, cx| view.open_sample(edit, window, cx));
    }

    fn show(&mut self, data: MongoData, cx: &mut Context<Self>) {
        self.main = data;
        self.refresh(cx);
    }

    fn refresh(&mut self, cx: &mut Context<Self>) {
        let data = copy(&self.main);
        self.view.update(cx, |view, cx| view.set_data(data, cx));
    }

    fn change(
        &mut self,
        cx: &mut Context<Self>,
        run: impl FnOnce(&[Option<String>], &mut GridEdit),
    ) {
        let Some(edit) = &mut self.main.edit else {
            return;
        };
        run(&self.main.rows, Rc::make_mut(edit));
        self.refresh(cx);
    }
}

fn copy(data: &MongoData) -> MongoData {
    MongoData {
        rows: data.rows.clone(),
        edit: data.edit.clone(),
        has_more: data.has_more,
        loading: data.loading,
    }
}

fn read_only(rows: Vec<Option<String>>) -> MongoData {
    MongoData {
        rows: Rc::new(rows),
        edit: None,
        has_more: false,
        loading: false,
    }
}

fn raw(value: &Value) -> Option<String> {
    (!value.is_null()).then(|| value.to_string())
}

/// Đủ trạng thái: hàng mới, đã sửa, đã xoá, hàng null.
fn sample_data(data: &Value) -> MongoData {
    let list = |key: &str| data[key].as_array().into_iter().flatten();
    let edited = data["edited"].as_object().into_iter().flatten();
    let edit = GridEdit {
        new_rows: list("new_rows").map(|doc| vec![raw(doc)]).collect(),
        edited: edited
            .filter_map(|(row, doc)| Some((row.parse().ok()?, [(0, raw(doc))].into())))
            .collect(),
        deleted: list("deleted")
            .filter_map(Value::as_u64)
            .map(|row| row as usize)
            .collect(),
    };
    MongoData {
        edit: Some(Rc::new(edit)),
        ..read_only(list("rows").map(raw).collect())
    }
}

/// Khoảng 400 byte: sáu field đơn và một document hai field, mở hết thành 11 dòng.
fn generated(index: usize) -> Option<String> {
    let note = "mô tả dài của sản phẩm ".repeat(6);
    let doc = json!({
        "_id": { "$oid": format!("65a4f0c2e1b2c3d4{index:08x}") },
        "name": format!("Sản phẩm {index:05} — {note}"),
        "quantity": index % 1000,
        "price": index as f64 + 0.5,
        "active": index.is_multiple_of(2),
        "created_at": { "$date": "2026-01-15T08:30:00.000Z" },
        "note": null,
        "address": { "city": "Đà Nẵng", "country": "Việt Nam" },
    });
    Some(doc.to_string())
}

fn apply_changes(rows: &[Option<String>], edit: &mut GridEdit, changes: DocChanges) {
    for (row, raw) in changes {
        let Some(loaded) = row.checked_sub(edit.new_rows.len()) else {
            edit.new_rows[row] = vec![raw];
            continue;
        };
        if rows.get(loaded) == Some(&raw) {
            edit.edited.remove(&loaded);
        } else {
            edit.edited.entry(loaded).or_default().insert(0, raw);
        }
    }
}

fn hooks(cx: &mut Context<MongoSection>) -> MongoHooks {
    let section = cx.weak_entity();
    let on_set_docs: Handler<DocChanges> = Rc::new(move |changes, _, cx| {
        let _ = section.update(cx, |section, cx| {
            section.change(cx, |rows, edit| apply_changes(rows, edit, changes));
        });
    });
    let section = cx.weak_entity();
    let on_toggle_delete_rows: Handler<Vec<usize>> = Rc::new(move |selected, _, cx| {
        let _ = section.update(cx, |section, cx| {
            section.change(cx, |_, edit| toggle_delete(edit, &selected));
        });
    });
    MongoHooks {
        on_set_docs,
        on_toggle_delete_rows,
        on_selection_change: Rc::new(|_, _, _| {}),
    }
}

fn labels(data: &Value) -> MongoLabels {
    let t = |key: &str| text(data, key);
    MongoLabels {
        null: t("null"),
        document_summary: t("document_summary"),
        array_summary: t("array_summary"),
        expand: t("expand"),
        collapse: t("collapse"),
        expand_all: t("expand_all"),
        collapse_all: t("collapse_all"),
        add_field: t("add_field"),
        delete_field: t("delete_field"),
        field_name: t("field_name"),
        field_value: t("field_value"),
        field_type: t("field_type"),
        cancel: t("cancel"),
        invalid_value: t("invalid_value"),
        invalid_field_name: t("invalid_field_name"),
        field_exists: t("field_exists"),
        copy: t("copy"),
        copy_with_headers: t("copy_with_headers"),
        set_null: t("set_null"),
        delete_rows: t("delete_rows"),
        restore_rows: t("restore_rows"),
        state_new: t("state_new"),
        state_edited: t("state_edited"),
        state_deleted: t("state_deleted"),
        modes: [t("grid"), t("tree"), t("json")],
    }
}

impl Render for MongoSection {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let many = Button::new("many", text(&self.data, "many"), ButtonVariant::Gray).on_click(
            cx.listener(|this, _, _, cx| {
                this.show(read_only((0..MANY).map(generated).collect()), cx);
            }),
        );
        let clear = Button::new("clear", text(&self.data, "clear"), ButtonVariant::Gray)
            .on_click(cx.listener(|this, _, _, cx| this.show(read_only(Vec::new()), cx)));
        div()
            .flex()
            .flex_col()
            .gap(px(rem(theme.size, 0.625)))
            .child(row(&theme).child(many).child(clear))
            .child(
                div()
                    .h(px(rem(theme.size, 30.0)))
                    .min_w_0()
                    .child(self.view.clone()),
            )
    }
}
