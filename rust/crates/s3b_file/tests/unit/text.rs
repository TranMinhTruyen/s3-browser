//! Unit test của `text`: dò encoding, giải mã/mã hoá, BOM, xuống dòng, unmappable.

use super::*;
use encoding_rs::{BIG5, EUC_JP, GBK, ISO_2022_JP, SHIFT_JIS, WINDOWS_1252, WINDOWS_1258};

/// Lặp mẫu `n` lần (mỗi lần một dòng) để đủ dài cho bộ dò.
fn repeat(s: &str, n: usize) -> String {
    let mut out = String::new();
    for i in 0..n {
        out.push_str(&format!("{s} {i}\n"));
    }
    out
}

fn enc_bytes(enc: &'static Encoding, s: &str) -> Vec<u8> {
    let (b, _, bad) = enc.encode(s);
    assert!(!bad);
    let v = b.into_owned();
    assert!(v.len() >= 200);
    v
}

fn detect(bytes: &[u8]) -> Decoded {
    decode(bytes, None).unwrap()
}

const VI: &str = "Tiếng Việt có dấu: Đường Nguyễn Huệ, thành phố Hồ Chí Minh";
// windows-1258 không có chữ dựng sẵn như ế, ệ: dùng dạng tổ hợp (chữ cái + dấu rời).
const VI_1258: &str = "Tiê\u{301}ng Viê\u{323}t co\u{301} da\u{301}u: Đươ\u{300}ng Nguyê\u{303}n";
const JA: &str = "SELECT * FROM 顧客 WHERE 名前 = '山田太郎' -- 東京都渋谷区の顧客を検索します";
const ZH_CN: &str = "SELECT * FROM 用户 WHERE 名称 = '张三' -- 查询北京市所有的用户信息和订单";
const ZH_TW: &str =
    "SELECT * FROM 使用者 WHERE 名稱 = '陳大文' -- 查詢臺灣地區所有的使用者資訊與訂單";
const DE_FR: &str =
    "SELECT * FROM Größe WHERE Straße = 'Müller' -- été à Genève, crème brûlée, façade";

#[test]
fn detect_utf8_without_bom() {
    let d = detect(repeat(VI, 5).as_bytes());
    assert_eq!(d.encoding, UTF_8);
    assert!(!d.bom && !d.malformed);
    assert!(d.content.starts_with("Tiếng Việt"));
}

#[test]
fn detect_utf8_bom_strips_feff() {
    let mut b = vec![0xEF, 0xBB, 0xBF];
    b.extend_from_slice("select 1".as_bytes());
    let d = detect(&b);
    assert_eq!(d.encoding, UTF_8);
    assert!(d.bom);
    assert_eq!(d.content, "select 1");
    assert!(!d.content.contains('\u{FEFF}'));
}

#[test]
fn detect_utf16_with_bom() {
    let text = "SELECT 'Việt';\r\n";
    let Encoded::Bytes(le) = encode(text, "UTF-16LE", true, Eol::Crlf).unwrap() else {
        panic!()
    };
    let d = detect(&le);
    assert_eq!((d.encoding, d.bom), (UTF_16LE, true));
    assert_eq!(d.content, "SELECT 'Việt';\n");
    let Encoded::Bytes(be) = encode(text, "UTF-16BE", true, Eol::Crlf).unwrap() else {
        panic!()
    };
    assert_eq!(&be[..2], &[0xFE, 0xFF]);
    let d = detect(&be);
    assert_eq!((d.encoding, d.bom), (UTF_16BE, true));
    assert_eq!(d.eol, Eol::Crlf);
}

#[test]
fn detect_legacy_encodings() {
    let cases: [(&'static Encoding, String); 5] = [
        (SHIFT_JIS, repeat(JA, 4)),
        (EUC_JP, repeat(JA, 4)),
        (GBK, repeat(ZH_CN, 4)),
        (BIG5, repeat(ZH_TW, 4)),
        (WINDOWS_1252, repeat(DE_FR, 4)),
    ];
    for (enc, text) in cases {
        let d = detect(&enc_bytes(enc, &text));
        assert_eq!(d.encoding, enc, "dò sai cho {}", enc.name());
        assert!(!d.bom);
        assert_eq!(d.content, text, "nội dung sai cho {}", enc.name());
    }
}

#[test]
fn windows_1258_decodes_with_label_and_detection_is_informational() {
    let text = repeat(VI_1258, 8);
    let bytes = enc_bytes(WINDOWS_1258, &text);
    let d = decode(&bytes, Some("windows-1258")).unwrap();
    assert_eq!(d.encoding, WINDOWS_1258);
    assert_eq!(d.content, text);
    // Rủi ro 55: bộ dò có thể không ra windows-1258, chỉ in để theo dõi.
    eprintln!("windows-1258 tự dò ra: {}", detect(&bytes).encoding.name());
}

#[test]
fn label_matching_bom_strips_it() {
    let mut b = vec![0xFF, 0xFE];
    b.extend("ab".encode_utf16().flat_map(|u| u.to_le_bytes()));
    let d = decode(&b, Some("utf-16le")).unwrap();
    assert!(d.bom);
    assert_eq!(d.content, "ab");
}

#[test]
fn label_windows_1252_on_utf8_bom_keeps_mojibake() {
    let mut b = vec![0xEF, 0xBB, 0xBF];
    b.extend_from_slice(b"abc");
    let d = decode(&b, Some("windows-1252")).unwrap();
    assert!(!d.bom);
    assert!(d.content.starts_with("ï»¿"));
}

#[test]
fn invalid_utf8_with_label_sets_malformed() {
    let d = decode(&[b'a', 0xFF, 0xFE, b'b'], Some("UTF-8")).unwrap();
    assert!(d.malformed);
    assert!(d.content.contains('\u{FFFD}'));
}

#[test]
fn unknown_label_on_decode_is_invalid_request() {
    let e = decode(b"x", Some("foo")).err().unwrap();
    assert_eq!(e.code, INVALID_REQUEST);
}

#[test]
fn decode_empty_is_utf8_crlf_default() {
    let d = detect(b"");
    assert_eq!(
        (d.encoding, d.eol, d.content.as_str()),
        (UTF_8, Eol::Crlf, "")
    );
}

#[test]
fn normalize_eol_cases() {
    assert_eq!(normalize_eol("a\r\nb\nc"), ("a\nb\nc".into(), Eol::Crlf));
    assert_eq!(normalize_eol("a\nb\r\n"), ("a\nb\n".into(), Eol::Lf));
    assert_eq!(normalize_eol("a\rb"), ("a\nb".into(), Eol::Lf));
    assert_eq!(normalize_eol("abc"), ("abc".into(), Eol::Crlf));
    assert_eq!(normalize_eol(""), (String::new(), Eol::Crlf));
    assert_eq!(normalize_eol("\r\r\n\n"), ("\n\n\n".into(), Eol::Lf));
    assert_eq!(normalize_eol("é\r\nñ\rü"), ("é\nñ\nü".into(), Eol::Crlf));
    assert_eq!(normalize_eol("a\r"), ("a\n".into(), Eol::Lf));
}

fn bytes_of(r: ApiResult<Encoded>) -> Vec<u8> {
    match r.unwrap() {
        Encoded::Bytes(b) => b,
        Encoded::Unmappable { ch, line } => panic!("unmappable {ch} line {line}"),
    }
}

#[test]
fn encode_roundtrip_in_all_nine_encodings() {
    let cases = [
        ("UTF-8", "Tiếng Việt\nđường 😀\n"),
        ("UTF-16LE", "Tiếng Việt\nđường 😀\n"),
        ("UTF-16BE", "Tiếng Việt\nđường 😀\n"),
        ("Shift_JIS", "顧客\n名前\n"),
        ("EUC-JP", "顧客\n名前\n"),
        ("GBK", "用户\n名称\n"),
        ("Big5", "使用者\n名稱\n"),
        ("windows-1252", "Größe\nété\n"),
        ("windows-1258", "Tiê\u{301}ng\nViê\u{323}t\n"),
    ];
    for (label, text) in cases {
        for eol in [Eol::Lf, Eol::Crlf] {
            let b = bytes_of(encode(text, label, false, eol));
            let d = decode(&b, Some(label)).unwrap();
            assert_eq!(d.content, text, "{label}");
            assert!(!d.malformed, "{label}");
            assert_eq!(d.eol, eol, "{label}");
        }
    }
}

#[test]
fn encode_crlf_does_not_double_cr() {
    let b = bytes_of(encode("a\r\nb\nc\rd", "UTF-8", false, Eol::Crlf));
    assert_eq!(b, b"a\r\nb\r\nc\r\nd");
    let b = bytes_of(encode("a\r\nb", "UTF-8", false, Eol::Lf));
    assert_eq!(b, b"a\nb");
}

#[test]
fn encode_bom_rules() {
    let b = bytes_of(encode("a", "UTF-16LE", true, Eol::Lf));
    assert_eq!(b, [0xFF, 0xFE, b'a', 0]);
    let b = bytes_of(encode("a", "UTF-16BE", true, Eol::Lf));
    assert_eq!(b, [0xFE, 0xFF, 0, b'a']);
    let b = bytes_of(encode("a", "UTF-8", true, Eol::Lf));
    assert_eq!(b, [0xEF, 0xBB, 0xBF, b'a']);
    let b = bytes_of(encode("abc", "Shift_JIS", true, Eol::Lf));
    assert_eq!(b, b"abc");
    let b = bytes_of(encode("é", "windows-1252", true, Eol::Lf));
    assert_eq!(b, [0xE9]);
}

#[test]
fn encode_unmappable_reports_char_and_line() {
    let r = encode("a\nb\nc😀d", "Shift_JIS", false, Eol::Crlf).unwrap();
    match r {
        Encoded::Unmappable { ch, line } => assert_eq!((ch, line), ('😀', 3)),
        Encoded::Bytes(_) => panic!("phải unmappable"),
    }
    let r = encode("日本😀", "windows-1252", false, Eol::Lf).unwrap();
    assert!(matches!(r, Encoded::Unmappable { ch: '日', line: 1 }));
}

#[test]
fn encode_large_input_in_shift_jis() {
    let text = "あ".repeat(50_000);
    let b = bytes_of(encode(&text, "Shift_JIS", false, Eol::Lf));
    assert_eq!(b.len(), 100_000);
}

#[test]
fn encode_rejects_unknown_and_decode_only_labels() {
    for label in ["foo", "replacement", "iso-2022-kr"] {
        let e = encode("a", label, false, Eol::Lf)
            .err()
            .unwrap_or_else(|| panic!("{label} được nhận"));
        assert_eq!(e.code, INVALID_REQUEST, "{label}");
    }
    assert!(encoding_for("utf-16le").is_ok());
    assert!(encoding_for("UTF-8").is_ok());
}

// --- Q38: cửa sổ dò 1 MiB ---

const ASCII_LINE: &str = "SELECT 1;
";
const OVER_WINDOW: usize = 1_100_000;

fn ascii_lines(len: usize) -> Vec<u8> {
    ASCII_LINE.as_bytes().repeat(len / ASCII_LINE.len())
}

/// ISO-2022-JP tự dựng (encoding_rs không mã hoá được): EUC-JP bỏ bit cao, bọc ESC $ B ... ESC ( B.
fn iso_2022_jp_lines(n: usize) -> Vec<u8> {
    let (euc, _, bad) = EUC_JP.encode("日本語のテキスト");
    assert!(!bad);
    let mut line = b"$B".to_vec();
    line.extend(euc.iter().map(|b| b & 0x7F));
    line.extend_from_slice(
        b"(B
",
    );
    line.repeat(n)
}

#[test]
fn detect_window_skips_long_ascii_prefix_to_shift_jis() {
    let jp = repeat(JA, 4);
    let mut bytes = ascii_lines(OVER_WINDOW);
    let tail = enc_bytes(SHIFT_JIS, &jp);
    bytes.extend_from_slice(&tail);
    let d = detect(&bytes);
    assert_eq!(d.encoding, SHIFT_JIS);
    assert!(d.content.starts_with(
        "SELECT 1;
"
    ));
    assert!(d.content.ends_with(&jp));
}

#[test]
fn detect_window_cut_mid_file_still_decodes_whole_file() {
    let jp = repeat(JA, 40_000);
    let bytes = enc_bytes(SHIFT_JIS, &jp);
    assert!(bytes.len() > 3 << 20);
    let d = detect(&bytes);
    assert_eq!(d.encoding, SHIFT_JIS);
    assert!(!d.malformed);
    assert_eq!(d.content, jp);
}

#[test]
fn detect_window_finds_iso_2022_jp_after_ascii_prefix() {
    let mut bytes = ascii_lines(OVER_WINDOW);
    bytes.extend(iso_2022_jp_lines(10));
    assert!(bytes.len() - OVER_WINDOW >= 200);
    assert_eq!(detect_encoding(&bytes), ISO_2022_JP);
}

#[test]
fn seven_bit_iso_2022_jp_data_decodes_as_utf8() {
    let mut bytes = ascii_lines(OVER_WINDOW);
    bytes.extend(iso_2022_jp_lines(10));
    assert_eq!(detect(&bytes).encoding, UTF_8);
}

#[test]
fn detect_window_single_long_ascii_line_looks_back_at_most_4096() {
    let mut bytes = vec![b'a'; OVER_WINDOW];
    bytes.extend_from_slice(&enc_bytes(SHIFT_JIS, &repeat(JA, 4)));
    assert_eq!(detect_encoding(&bytes), SHIFT_JIS);
}
