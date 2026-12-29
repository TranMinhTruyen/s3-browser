//! U3 bước 10: `SearchIndex`, `ListRow::selection`.

mod fixtures;

use erd_gpui_trial::erd::search::{ListRow, SearchIndex};
use erd_gpui_trial::erd::selection::Selection;
use fixtures::{foreign_key, schema, table};

fn index() -> SearchIndex {
    let fk = |name| foreign_key(name, ("Users", &["mã"]), ("Größe", &["mã"]));
    SearchIndex::new(&schema(
        vec![
            table("Users", &["secret_column"]),
            table("đơn_hàng", &["mã"]),
            table("ユーザー", &["mã"]),
            table("Größe", &["mã"]),
        ],
        vec![fk("fk_orders_USERS"), fk("KHOÁ_ĐƠN"), fk("fk_ユーザー")],
    ))
}

fn rows(tables: &[usize], foreign_keys: &[usize]) -> Vec<ListRow> {
    let mut rows = vec![ListRow::TableGroup {
        count: tables.len(),
    }];
    rows.extend(tables.iter().map(|&i| ListRow::Table(i)));
    rows.push(ListRow::ForeignKeyGroup {
        count: foreign_keys.len(),
    });
    rows.extend(foreign_keys.iter().map(|&i| ListRow::ForeignKey(i)));
    rows
}

#[test]
fn u3_b10_blank_query_lists_everything_in_schema_order() {
    let index = index();
    for query in ["", "   ", "\t\n"] {
        assert_eq!(
            index.search(query),
            rows(&[0, 1, 2, 3], &[0, 1, 2]),
            "{query:?}"
        );
    }
}

#[test]
fn u3_b10_matches_table_and_fk_names_ignoring_case_and_outer_spaces() {
    let index = index();
    for (query, tables, foreign_keys) in [
        ("users", &[0][..], &[0][..]),
        ("  UsErS  ", &[0], &[0]),
        ("ĐƠN", &[1], &[1]),
        ("đơn_hàng", &[1], &[]),
        ("khoá", &[], &[1]),
        ("ユーザ", &[2], &[2]),
        ("GRÖ", &[3], &[]),
        ("fk_", &[], &[0, 2]),
    ] {
        assert_eq!(index.search(query), rows(tables, foreign_keys), "{query:?}");
    }
}

#[test]
fn u3_b10_no_match_keeps_both_group_rows() {
    let index = index();
    // Tên cột, bảng đầu cuối của FK và dấu cách ở giữa không được tính là khớp.
    for query in ["zzz", "secret_column", "đơn hàng", "don_hang"] {
        assert_eq!(index.search(query), rows(&[], &[]), "{query:?}");
    }
    let empty = SearchIndex::new(&schema(vec![], vec![]));
    assert_eq!(empty.search(""), rows(&[], &[]));
    assert_eq!(empty.search("a"), rows(&[], &[]));
}

#[test]
fn u3_b10_index_can_be_searched_again() {
    let index = index();
    assert_eq!(index.search("zzz"), rows(&[], &[]));
    assert_eq!(index.search(""), rows(&[0, 1, 2, 3], &[0, 1, 2]));
}

#[test]
fn u3_b10_row_selection() {
    assert_eq!(ListRow::Table(3).selection(), Some(Selection::Table(3)));
    assert_eq!(
        ListRow::ForeignKey(2).selection(),
        Some(Selection::ForeignKey(2))
    );
    assert_eq!(ListRow::TableGroup { count: 4 }.selection(), None);
    assert_eq!(ListRow::ForeignKeyGroup { count: 0 }.selection(), None);
}
