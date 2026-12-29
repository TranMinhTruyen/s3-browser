//! U11 bước 4: `quantize_font`.

use erd_gpui_trial::erd::table_node::quantize_font;

/// Cỡ chữ node (`micro`, `xs`, `sm`) của ba cỡ giao diện.
const NODE_FONTS: [f32; 4] = [10.0, 12.0, 14.0, 17.0];

#[test]
fn u11_b4_font_size_rounds_to_the_nearest_quarter_pixel() {
    assert_eq!(quantize_font(12.0), 12.0);
    assert_eq!(quantize_font(12.1), 12.0);
    assert_eq!(quantize_font(12.2), 12.25);
    // Phân biệt làm tròn gần nhất với cắt xuống và làm tròn lên.
    assert_eq!(quantize_font(12.15), 12.25);
    assert_eq!(quantize_font(12.35), 12.25);
}

#[test]
fn u11_b4_font_size_never_goes_below_a_quarter_pixel() {
    assert_eq!(quantize_font(0.05), 0.25);
    assert_eq!(quantize_font(0.0), 0.25);
    assert_eq!(quantize_font(0.25), 0.25);
}

#[test]
fn u11_b4_nearby_zoom_levels_share_one_font_size() {
    let first = quantize_font(12.0 * 1.000);
    let second = quantize_font(12.0 * 1.005);
    assert_eq!(first, 12.0);
    assert_eq!(second, first);
}

/// Khoá cache layout chữ có `font_size`: 101 mức zoom liền nhau chỉ được sinh vài cỡ.
#[test]
fn u11_b4_a_zoom_sweep_produces_few_distinct_font_sizes() {
    let mut sizes: Vec<f32> = (0..=100)
        .map(|step| quantize_font(12.0 * (1.0 + step as f32 * 0.001)))
        .collect();
    sizes.dedup();
    assert_eq!(sizes, [12.0, 12.25, 12.5, 12.75, 13.0, 13.25]);
}

/// Zoom có chữ trong node (0,3 đến 2): chữ lệch cỡ đúng không quá nửa bước.
#[test]
fn u11_b4_quantized_size_stays_within_an_eighth_of_a_pixel() {
    for font in NODE_FONTS {
        for step in 300..=2000 {
            let size = font * (step as f32 / 1000.0);
            let quantized = quantize_font(size);
            assert_eq!((quantized * 4.0).fract(), 0.0, "size {size}: {quantized}");
            assert!(
                (quantized - size).abs() <= 0.125 + 1e-4,
                "size {size}: {quantized}"
            );
        }
    }
}
