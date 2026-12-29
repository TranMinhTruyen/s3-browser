//! PERF-U1-01: `generate(2000, 1)` ≤ 200 ms bản release.

use std::hint::black_box;
use std::time::{Duration, Instant};

use erd_gpui_trial::schema::generate::generate;

#[test]
#[cfg_attr(debug_assertions, ignore = "mốc chỉ áp dụng cho bản release")]
fn perf_u1_01_generate_2000_tables_within_200_ms() {
    // Lấy lần nhanh nhất để máy đang tải không làm test fail giả.
    let best = (0..5)
        .map(|_| {
            let start = Instant::now();
            black_box(generate(black_box(2000), black_box(1)));
            start.elapsed()
        })
        .min()
        .expect("5 lần đo");
    assert!(
        best <= Duration::from_millis(200),
        "generate(2000, 1) mất {best:?}"
    );
}
