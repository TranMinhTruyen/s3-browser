//! Dò encoding, giải mã/mã hoá và chuẩn hoá xuống dòng. Thuần tính toán, không I/O.
//!
//! Vị trí trong luồng: `file_io` gọi `decode` sau khi đọc file và `encode` trước khi ghi.
//! Khái niệm Rust: `&'static Encoding` là tham chiếu tới bảng encoding có sẵn trong thư viện
//! `encoding_rs`, sống suốt chương trình nên không cần giải phóng.

use crate::protocol::{ApiError, ApiResult, Eol, INVALID_REQUEST};
use encoding_rs::{EncoderResult, Encoding, UTF_8, UTF_16BE, UTF_16LE};

/// Kết quả giải mã.
pub struct Decoded {
    pub content: String,
    pub encoding: &'static Encoding,
    pub bom: bool,
    pub eol: Eol,
    pub malformed: bool,
}

/// Kết quả mã hoá: bytes sẵn sàng ghi, hoặc ký tự đầu tiên không mã hoá được kèm số dòng (từ 1).
pub enum Encoded {
    Bytes(Vec<u8>),
    Unmappable { ch: char, line: usize },
}

/// Tra encoding theo nhãn (không phân biệt hoa thường) cho việc **ghi**: nhãn lạ hoặc nhãn trỏ tới
/// `replacement` (chỉ giải mã được) bị từ chối; UTF-16 được tự mã hoá nên cho qua.
pub fn encoding_for(label: &str) -> ApiResult<&'static Encoding> {
    let enc = lookup(label)?;
    if enc.output_encoding() != enc && enc != UTF_16LE && enc != UTF_16BE {
        return Err(ApiError::new(INVALID_REQUEST, "encoding cannot be written"));
    }
    Ok(enc)
}

/// Tra encoding theo nhãn cho việc đọc: chỉ nhãn lạ mới lỗi.
fn lookup(label: &str) -> ApiResult<&'static Encoding> {
    Encoding::for_label(label.as_bytes())
        .ok_or_else(|| ApiError::new(INVALID_REQUEST, "unknown encoding"))
}

/// Byte BOM của encoding (chỉ UTF-8/UTF-16 có), rỗng với encoding khác.
fn bom_bytes(enc: &'static Encoding) -> &'static [u8] {
    if enc == UTF_8 {
        &[0xEF, 0xBB, 0xBF]
    } else if enc == UTF_16LE {
        &[0xFF, 0xFE]
    } else if enc == UTF_16BE {
        &[0xFE, 0xFF]
    } else {
        &[]
    }
}

/// Giải mã `bytes`. `label = None`: tự dò (BOM, rồi UTF-8 hợp lệ, rồi `chardetng`); `Some`: dùng
/// đúng encoding đó. Luôn bỏ BOM nếu có và chuẩn hoá xuống dòng về `\n`.
pub fn decode(bytes: &[u8], label: Option<&str>) -> ApiResult<Decoded> {
    let (enc, bom_len) = match label {
        Some(l) => {
            let enc = lookup(l)?;
            // Chỉ bỏ BOM khi đúng BOM của chính encoding được chỉ định.
            let len = match Encoding::for_bom(bytes) {
                Some((e, n)) if e == enc => n,
                _ => 0,
            };
            (enc, len)
        }
        None => match Encoding::for_bom(bytes) {
            Some(found) => found,
            None if std::str::from_utf8(bytes).is_ok() => (UTF_8, 0),
            None => (detect_encoding(bytes), 0),
        },
    };
    let (text, malformed) = enc.decode_without_bom_handling(&bytes[bom_len..]);
    let (content, eol) = normalize_eol(&text);
    Ok(Decoded {
        content,
        encoding: enc,
        bom: bom_len > 0,
        eol,
        malformed,
    })
}

/// Cửa sổ tối đa đưa vào `chardetng`.
const DETECT_WINDOW: usize = 1 << 20;

/// Dò encoding bằng `chardetng` trên tối đa `DETECT_WINDOW` byte: dò cả file 10 MB tốn ~500 ms,
/// 1 MiB đủ để phân biệt. Cửa sổ bắt đầu ở đầu dòng chứa byte non-ASCII (hoặc ESC của
/// ISO-2022-JP) đầu tiên, để file có phần đầu toàn ASCII vẫn dò theo phần chữ thật.
fn detect_encoding(bytes: &[u8]) -> &'static Encoding {
    let first = bytes
        .iter()
        .position(|&b| b >= 0x80 || b == 0x1B)
        .unwrap_or(0);
    // Lùi tối đa 4096 byte tìm đầu dòng; dòng dài hơn thì bắt đầu ngay tại byte đó.
    let floor = first.saturating_sub(4096);
    let start = match bytes[floor..first].iter().rposition(|&b| b == b'\n') {
        Some(i) => floor + i + 1,
        None if floor == 0 => 0,
        None => first,
    };
    let end = bytes.len().min(start + DETECT_WINDOW);
    let mut det = chardetng::EncodingDetector::new();
    // Cắt giữa ký tự nhiều byte với `last = false` là hợp lệ: `chardetng` nhận dữ liệu theo luồng.
    det.feed(&bytes[start..end], end == bytes.len());
    det.guess(None, false)
}

/// Đổi mọi `\r\n` và `\r` đơn thành `\n` trong một lượt quét. `Eol` lấy theo lần xuống dòng đầu
/// tiên (`\r\n` -> `Crlf`, còn lại `Lf`); file không có xuống dòng mặc định `Crlf`.
pub fn normalize_eol(text: &str) -> (String, Eol) {
    let b = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let mut eol = None;
    let (mut start, mut i) = (0, 0);
    while i < b.len() {
        match b[i] {
            b'\r' => {
                // `\r` là ASCII nên `i` luôn nằm ở ranh giới ký tự, cắt chuỗi an toàn.
                out.push_str(&text[start..i]);
                out.push('\n');
                if b.get(i + 1) == Some(&b'\n') {
                    eol.get_or_insert(Eol::Crlf);
                    i += 1;
                } else {
                    eol.get_or_insert(Eol::Lf);
                }
                i += 1;
                start = i;
            }
            b'\n' => {
                eol.get_or_insert(Eol::Lf);
                i += 1;
            }
            _ => i += 1,
        }
    }
    out.push_str(&text[start..]);
    (out, eol.unwrap_or(Eol::Crlf))
}

/// Mã hoá `content` theo `label`: chuẩn hoá xuống dòng, đổi sang `\r\n` nếu `eol = Crlf`, thêm
/// BOM khi `bom` (chỉ UTF-8/UTF-16). Gặp ký tự không mã hoá được thì trả `Unmappable`.
pub fn encode(content: &str, label: &str, bom: bool, eol: Eol) -> ApiResult<Encoded> {
    let enc = encoding_for(label)?;
    let (normalized, _) = normalize_eol(content);
    let text = match eol {
        Eol::Lf => normalized,
        Eol::Crlf => normalized.replace('\n', "\r\n"),
    };
    let prefix = if bom { bom_bytes(enc) } else { &[] };

    if enc == UTF_8 {
        let mut out = Vec::with_capacity(prefix.len() + text.len());
        out.extend_from_slice(prefix);
        out.extend_from_slice(text.as_bytes());
        return Ok(Encoded::Bytes(out));
    }
    if enc == UTF_16LE || enc == UTF_16BE {
        let mut out = Vec::with_capacity(prefix.len() + text.len() * 2);
        out.extend_from_slice(prefix);
        for u in text.encode_utf16() {
            let pair = if enc == UTF_16LE {
                u.to_le_bytes()
            } else {
                u.to_be_bytes()
            };
            out.extend_from_slice(&pair);
        }
        return Ok(Encoded::Bytes(out));
    }

    let mut encoder = enc.new_encoder();
    let cap = encoder
        .max_buffer_length_from_utf8_without_replacement(text.len())
        .unwrap_or(text.len().saturating_mul(4) + 16);
    let mut out = vec![0u8; cap];
    let (mut read, mut written) = (0, 0);
    // Phòng thủ: `cap` là cận trên worst-case nên thường chỉ một lượt; `OutputFull` gần như không xảy ra.
    loop {
        let (result, r, w) =
            encoder.encode_from_utf8_without_replacement(&text[read..], &mut out[written..], true);
        read += r;
        written += w;
        match result {
            EncoderResult::InputEmpty => break,
            EncoderResult::OutputFull => out.resize(out.len() * 2 + 16, 0),
            EncoderResult::Unmappable(ch) => {
                // `read` đã gồm ký tự lỗi nên ký tự bắt đầu ở `read - len_utf8`.
                let start = read - ch.len_utf8();
                let line = text.as_bytes()[..start]
                    .iter()
                    .filter(|&&c| c == b'\n')
                    .count()
                    + 1;
                return Ok(Encoded::Unmappable { ch, line });
            }
        }
    }
    out.truncate(written);
    Ok(Encoded::Bytes(out))
}

#[cfg(test)]
#[path = "../tests/unit/text.rs"]
mod tests;
