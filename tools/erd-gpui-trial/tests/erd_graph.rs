//! U3 bước 1: `build_graph`.

mod fixtures;

use erd_gpui_trial::erd::graph::{Edge, Graph, build_graph};
use erd_gpui_trial::schema::generate::generate;
use fixtures::{foreign_key, schema, table};

fn built(
    foreign_key: usize,
    (source, source_column): (usize, Option<usize>),
    (target, target_column): (usize, Option<usize>),
    label: Option<&str>,
) -> Edge {
    Edge {
        foreign_key,
        source,
        target,
        source_column,
        target_column,
        label: label.map(str::to_string),
    }
}

#[test]
fn u3_b1_composite_fk_makes_one_edge_per_pair_with_one_label() {
    let graph = build_graph(&schema(
        vec![
            table("child", &["id", "b_ref", "a_ref"]),
            table("parent", &["k1", "k2", "other"]),
        ],
        vec![foreign_key(
            "fk_pair",
            ("child", &["a_ref", "b_ref"]),
            ("parent", &["k2", "k1"]),
        )],
    ));
    assert_eq!(graph.column_counts, vec![3, 3]);
    assert_eq!(
        graph.edges,
        vec![
            built(0, (0, Some(2)), (1, Some(1)), Some("fk_pair")),
            built(0, (0, Some(1)), (1, Some(0)), None),
        ]
    );
}

#[test]
fn u3_b1_uneven_column_lists_use_the_shorter_one() {
    let tables = vec![table("a", &["x", "y", "z"]), table("b", &["x", "y", "z"])];
    let graph = build_graph(&schema(
        tables,
        vec![
            foreign_key("more_source", ("a", &["x", "y", "z"]), ("b", &["x", "y"])),
            foreign_key("more_target", ("a", &["z"]), ("b", &["y", "z"])),
            foreign_key("no_pair", ("a", &[]), ("b", &["x"])),
        ],
    ));
    assert_eq!(
        graph.edges,
        vec![
            built(0, (0, Some(0)), (1, Some(0)), Some("more_source")),
            built(0, (0, Some(1)), (1, Some(1)), None),
            built(1, (0, Some(2)), (1, Some(1)), Some("more_target")),
        ]
    );
}

#[test]
fn u3_b1_fk_to_a_missing_table_is_dropped_and_keeps_later_indices() {
    let graph = build_graph(&schema(
        vec![table("a", &["id", "ref"]), table("b", &["id"])],
        vec![
            foreign_key("no_target", ("a", &["ref"]), ("ghost", &["id"])),
            foreign_key("no_source", ("ghost", &["ref"]), ("b", &["id"])),
            foreign_key("kept", ("a", &["ref"]), ("b", &["id"])),
        ],
    ));
    assert_eq!(
        graph.edges,
        vec![built(2, (0, Some(1)), (1, Some(0)), Some("kept"))]
    );
    assert_eq!(graph.column_counts, vec![2, 1]);
}

#[test]
fn u3_b1_unknown_column_becomes_none_but_the_edge_stays() {
    // Cột chỉ tìm trong chính bảng của đầu đó, kể cả khi bảng kia có cột cùng tên.
    let graph = build_graph(&schema(
        vec![table("a", &["id", "only_a"]), table("b", &["id", "only_b"])],
        vec![foreign_key("lost", ("a", &["only_b"]), ("b", &["only_a"]))],
    ));
    assert_eq!(
        graph.edges,
        vec![built(0, (0, None), (1, None), Some("lost"))]
    );
}

#[test]
fn u3_b1_self_reference_and_unicode_names() {
    let graph = build_graph(&schema(
        vec![
            table("lẻ_loi", &["id"]),
            table("đơn_hàng", &["mã", "mã_cha"]),
        ],
        vec![foreign_key(
            "khoá_cha",
            ("đơn_hàng", &["mã_cha"]),
            ("đơn_hàng", &["mã"]),
        )],
    ));
    assert_eq!(graph.column_counts, vec![1, 2]);
    assert_eq!(
        graph.edges,
        vec![built(0, (1, Some(1)), (1, Some(0)), Some("khoá_cha"))]
    );
}

#[test]
fn u3_b1_empty_schema_and_table_without_columns() {
    let empty = build_graph(&schema(vec![], vec![]));
    assert_eq!(
        empty,
        Graph {
            column_counts: vec![],
            edges: vec![]
        }
    );
    let bare = build_graph(&schema(vec![table("bare", &[])], vec![]));
    assert_eq!(bare.column_counts, vec![0]);
    assert!(bare.edges.is_empty());
}

#[test]
fn u3_b1_generated_schema_keeps_every_pair_and_one_label_per_fk() {
    let schema = generate(1000, 1);
    let graph = build_graph(&schema);
    let pairs: usize = schema
        .foreign_keys
        .iter()
        .map(|fk| fk.source_columns.len().min(fk.target_columns.len()))
        .sum();
    assert_eq!(graph.column_counts.len(), schema.tables.len());
    assert_eq!(graph.edges.len(), pairs);
    let labels: Vec<&str> = graph
        .edges
        .iter()
        .filter_map(|e| e.label.as_deref())
        .collect();
    let names: Vec<&str> = schema
        .foreign_keys
        .iter()
        .map(|fk| fk.name.as_str())
        .collect();
    assert_eq!(labels, names);
    for edge in &graph.edges {
        let fk = &schema.foreign_keys[edge.foreign_key];
        assert_eq!(schema.tables[edge.source].name, fk.source_table);
        assert_eq!(schema.tables[edge.target].name, fk.target_table);
        assert!(edge.source_column.is_some() && edge.target_column.is_some());
    }
}
