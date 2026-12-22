//! Đo đỉnh cấp phát và thời gian đọc một lệnh MongoDB lớn (`command::parse` rồi `to_raw`).
//! Chạy: `cargo run --release --example mongo_parse_mem --features bench-alloc`.

use s3b_db::bench_alloc;
use s3b_db::drivers::mongodb::command::parse;
use std::fmt::Write;
use std::time::{Duration, Instant};

/// Cỡ lệnh mongosh; lệnh JSON có cùng các document.
const SIZE: usize = 4_400_000;
const RUNS: usize = 5;

fn main() -> Result<(), String> {
    let (shell, docs) = insert_many("db.t.insertMany([", "])", "", |len, _| len >= SIZE);
    let (json, _) = insert_many(r#"{"insert":"t","documents":["#, "]}", "\"", |_, n| {
        n >= docs
    });
    for (label, text) in [("mongosh", shell), ("JSON", json)] {
        let (peak, time) = measure(&text)?;
        println!(
            "{label}: lệnh {:.2} MB, {docs} document, đỉnh {:.1} MB, {:.1} ms",
            text.len() as f64 / 1e6,
            peak as f64 / 1e6,
            time.as_secs_f64() * 1e3,
        );
    }
    Ok(())
}

/// `<open>{a:1,b:2,c:3},{a:4,...}<close>` với giá trị tăng dần, thêm document tới khi
/// `done(độ dài, số document)`. `quote` bọc tên khoá.
fn insert_many(
    open: &str,
    close: &str,
    quote: &str,
    done: impl Fn(usize, usize) -> bool,
) -> (String, usize) {
    let mut text = String::from(open);
    let (mut docs, mut v) = (0, 1);
    while !done(text.len(), docs) {
        let comma = if docs == 0 { "" } else { "," };
        // `write!` vào `String` không lỗi.
        let _ = write!(
            text,
            "{comma}{{{quote}a{quote}:{v},{quote}b{quote}:{},{quote}c{quote}:{}}}",
            v + 1,
            v + 2
        );
        docs += 1;
        v += 3;
    }
    text.push_str(close);
    (text, docs)
}

/// Đỉnh cấp phát (trừ phần đang dùng trước khi đo, lấy lần lớn nhất) và trung vị thời gian.
fn measure(text: &str) -> Result<(usize, Duration), String> {
    let mut peak = 0;
    let mut times = [Duration::ZERO; RUNS];
    for time in &mut times {
        let base = bench_alloc::reset_peak();
        let start = Instant::now();
        let mut parsed = parse(text);
        if let Some(e) = parsed.error {
            return Err(e.message);
        }
        let raw = parsed
            .commands
            .first_mut()
            .ok_or("không đọc được lệnh nào")?
            .to_raw(1000)?;
        *time = start.elapsed();
        peak = peak.max(bench_alloc::peak() - base);
        std::hint::black_box(raw);
    }
    times.sort_unstable();
    Ok((peak, times[RUNS / 2]))
}
