//! Đo thời gian `read_file`/`write_file` với file Shift_JIS 10 MB.
//! Chạy: `cargo test --release -p s3b_file --test perf -- --ignored --nocapture`

use s3b_file::file_io::{read_file, write_file};
use s3b_file::protocol::{Eol, ReadFileParams, WriteFileParams, WriteFileResult};
use std::time::Instant;

fn big_text() -> String {
    let line = "SELECT * FROM 顧客 WHERE 名前 = '山田太郎' -- 東京都渋谷区の顧客を検索します\n";
    // Kích thước Shift_JIS của một dòng; lặp tới sát 10 MB nhưng dưới giới hạn đọc 10 MiB.
    let per_line = encoding_rs::SHIFT_JIS.encode(line).0.len();
    line.repeat((10 * 1024 * 1024 - 4096) / per_line)
}

#[test]
#[ignore]
fn perf_read_and_write_10mb_shift_jis() {
    let dir = std::env::temp_dir().join(format!("s3b_file_perf_{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("big.sql").to_string_lossy().into_owned();
    let text = big_text();

    let t = Instant::now();
    let r = write_file(WriteFileParams {
        path: path.clone(),
        content: text.clone(),
        encoding: "Shift_JIS".into(),
        bom: false,
        eol: Eol::Lf,
        expected_stamp: None,
        force: false,
    })
    .unwrap();
    eprintln!("writeFile elapsed ms: {}", t.elapsed().as_millis());
    assert!(matches!(r, WriteFileResult::Saved { .. }));
    eprintln!("size bytes: {}", std::fs::metadata(&path).unwrap().len());

    let t = Instant::now();
    let d = read_file(ReadFileParams {
        path,
        encoding: None,
    })
    .unwrap();
    eprintln!(
        "readFile (auto detect) elapsed ms: {}, encoding {}",
        t.elapsed().as_millis(),
        d.encoding
    );
    assert_eq!(d.encoding, "Shift_JIS");
    let _ = std::fs::remove_dir_all(&dir);
}
