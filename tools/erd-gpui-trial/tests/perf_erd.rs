//! PERF-U3-01: `build_graph` + `layout_graph` 2000 bảng ≤ 1,1 s.
//! PERF-U3-02: một lần `SearchIndex::search` trong 2000 bảng ≤ 5 ms. Đo bản release.

use std::hint::black_box;
use std::time::{Duration, Instant};

use erd_gpui_trial::erd::graph::build_graph;
use erd_gpui_trial::erd::layout::{LAYOUT_ENGINE, layout_graph};
use erd_gpui_trial::erd::search::SearchIndex;
use erd_gpui_trial::schema::generate::generate;
use erd_gpui_trial::theme::UiSize;

/// Lấy lần nhanh nhất để máy đang tải không làm test fail giả.
fn best_of_5<T>(mut run: impl FnMut() -> T) -> Duration {
    (0..5)
        .map(|_| {
            let start = Instant::now();
            let result = black_box(run());
            let elapsed = start.elapsed();
            drop(result);
            elapsed
        })
        .min()
        .expect("5 lần đo")
}

#[test]
#[cfg_attr(debug_assertions, ignore = "mốc chỉ áp dụng cho bản release")]
fn perf_u3_01_graph_and_layout_of_2000_tables_within_1100_ms() {
    let schema = generate(2000, 1);
    let best = best_of_5(|| {
        let graph = build_graph(black_box(&schema));
        let nodes = layout_graph(&graph, UiSize::Medium, LAYOUT_ENGINE).expect("layout");
        assert_eq!(nodes.len(), 2000);
        nodes
    });
    assert!(best <= Duration::from_millis(1100), "mất {best:?}");
}

#[test]
#[cfg_attr(debug_assertions, ignore = "mốc chỉ áp dụng cho bản release")]
fn perf_u3_02_one_search_in_2000_tables_within_5_ms() {
    let index = SearchIndex::new(&generate(2000, 1));
    // Khớp tất cả, khớp một phần, không khớp gì.
    for query in ["", "ユーザー", "fk_1", "không_có_tên_này"] {
        let best = best_of_5(|| index.search(black_box(query)));
        assert!(best <= Duration::from_millis(5), "{query:?} mất {best:?}");
    }
}
