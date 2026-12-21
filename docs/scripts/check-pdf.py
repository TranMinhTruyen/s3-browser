#!/usr/bin/env python3
"""Kiểm PDF hướng dẫn người dùng so với Markdown gốc, in một bảng cho verifier.

Cách dùng (ở gốc repo):  python docs/scripts/check-pdf.py [docs/user-guide]
Mỗi thư mục con <lang>/ có user-guide.md và S3Browser-user-guide.<lang>.pdf.
Kiểm: mở được, mọi heading (#, ##, ###) có trong chữ PDF, chữ đúng hệ chữ của ngôn ngữ,
số ảnh khác nhau không ít hơn Markdown, có chữ đậm khi Markdown có ** (thiếu chỉ cảnh báo,
vì font CJK hay giả đậm), bookmark, và các ngôn ngữ cùng số mục, số ảnh. Không sửa file nào. Exit 0 đạt, 1 có FAIL, 2 lỗi dùng.
Cần: pip install pypdf pdfplumber
"""

import hashlib
import logging
import re
import sys
import unicodedata
from pathlib import Path

try:
    import pdfplumber
    from pypdf import PdfReader
except ImportError as e:  # pragma: no cover - chỉ khi thiếu thư viện
    print(f"Thiếu thư viện: {e.name}. Cài: pip install pypdf pdfplumber", file=sys.stderr)
    sys.exit(2)

HEADING = re.compile(r"^(#{1,3})\s+(.+?)\s*#*\s*$")
IMAGE = re.compile(r"!\[[^\]]*\]\(\s*([^)\s]+)[^)]*\)|<img\s[^>]*src=\"([^\"]+)\"", re.IGNORECASE)
BOLD_MD = re.compile(r"\*\*[^*\s][^*]*\*\*")
FENCE = re.compile(r"^(```|~~~)")

# Hệ chữ phải có trong PDF theo mã ngôn ngữ (thư mục).
SCRIPTS = {
    "ja": ("chữ Nhật", lambda c: "\u3040" <= c <= "\u30ff" or "\u4e00" <= c <= "\u9fff"),
    "zh": ("chữ Hán", lambda c: "\u4e00" <= c <= "\u9fff"),
    "ko": ("chữ Hàn", lambda c: "\uac00" <= c <= "\ud7a3"),
    "ru": ("chữ Kirin", lambda c: "\u0400" <= c <= "\u04ff"),
    "uk": ("chữ Kirin", lambda c: "\u0400" <= c <= "\u04ff"),
    "vi": ("chữ Việt có dấu", lambda c: c in "ăâđêôơưĂÂĐÊÔƠƯ" or "\u1ea0" <= c <= "\u1ef9"),
}
MIN_SCRIPT_CHARS = 20


def plain(text: str) -> str:
    """Bỏ định dạng Markdown trong heading, chuẩn hoá Unicode, bỏ khoảng trắng để so với chữ PDF."""
    text = re.sub(r"\{#[^}]*\}", "", text)  # neo {#id}
    text = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", text)  # link, ảnh
    text = re.sub(r"[*_`~]", "", text)
    text = re.sub(r"<[^>]+>", "", text)
    return re.sub(r"\s+", "", unicodedata.normalize("NFC", text)).casefold()


def loose(text: str) -> str:
    """Bỏ dấu (NFD, bỏ ký tự kết hợp) và khoảng trắng; giữ \\x00 (glyph không map được sang Unicode)."""
    text = "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))
    return re.sub(r"\s+", "", text).casefold()


def found_loosely(heading: str, flat_loose: str) -> bool:
    """Heading có trong PDF nếu coi \\x00 là ký tự bất kỳ: chữ hiển thị đúng nhưng lớp text hỏng."""
    h = loose(plain(heading))
    return bool(h) and re.search("".join(f"(?:{re.escape(c)}|\x00)" for c in h), flat_loose) is not None


def read_markdown(md: Path) -> tuple[list[str], int, bool]:
    """Heading, số ảnh khác nhau (theo đường dẫn), có chữ đậm không; bỏ qua khối code."""
    headings, images, bold, in_code = [], set(), False, False
    for line in md.read_text(encoding="utf-8").splitlines():
        if FENCE.match(line.strip()):
            in_code = not in_code
            continue
        if in_code:
            continue
        m = HEADING.match(line)
        if m:
            headings.append(m.group(2))
        images.update(a or b for a, b in IMAGE.findall(line))
        bold = bold or bool(BOLD_MD.search(line))
    return headings, len(images), bold


def pdf_has_bold(pdf: Path, max_pages: int = 30) -> bool:
    with pdfplumber.open(pdf) as doc:
        for page in doc.pages[:max_pages]:
            if any(re.search(r"bold|heavy|black|semibold|w[6-9]", ch.get("fontname", ""), re.IGNORECASE) for ch in page.chars):
                return True
    return False


def check_lang(lang_dir: Path) -> tuple[dict, list[str], list[str], tuple[int, int]]:
    lang = lang_dir.name
    md = lang_dir / "user-guide.md"
    pdf = lang_dir / f"S3Browser-user-guide.{lang}.pdf"
    row = {"Ngôn ngữ": lang}
    problems: list[str] = []
    warnings: list[str] = []
    if not md.exists() or not pdf.exists():
        missing = ", ".join(p.name for p in (md, pdf) if not p.exists())
        row.update({"Trang": "FAIL"})
        return row, [f"{lang}: thiếu {missing}"], [], (-1, -1)
    headings, md_images, md_bold = read_markdown(md)
    try:
        reader = PdfReader(pdf)
        text = "".join(page.extract_text() or "" for page in reader.pages)
    except Exception as e:  # PDF hỏng
        row["Trang"] = "FAIL"
        return row, [f"{lang}: không mở được PDF ({e})"], [], (len(headings), md_images)
    pages = len(reader.pages)
    row["Trang"] = f"PASS ({pages})" if pages else "FAIL (0)"
    if not pages:
        problems.append(f"{lang}: PDF không có trang nào")

    flat = plain(text)
    missing = [h for h in headings if plain(h) not in flat]
    flat_loose = loose(text)
    unmapped = [h for h in missing if found_loosely(h, flat_loose)]
    missing = [h for h in missing if h not in unmapped]
    row["Mục"] = f"PASS ({len(headings)})" if not missing else f"FAIL (thiếu {len(missing)}/{len(headings)})"
    if unmapped and not missing:
        row["Mục"] = f"CẢNH BÁO ({len(unmapped)}/{len(headings)} có chữ không map được)"
    nul = text.count("\x00")
    if nul:
        warnings.append(
            f"{lang}: {nul} ký tự trong PDF không map sang Unicode (hiển thị có thể đúng, nhưng tìm và copy chữ sẽ sai; thường do font hay bộ dựng PDF)"
            + (". Mục bị ảnh hưởng: " + "; ".join(re.sub(r"\s*\{#[^}]*\}", "", h) for h in unmapped[:5]) if unmapped else "")
        )
    if missing:
        problems.append(f"{lang}: heading không thấy trong PDF: " + "; ".join(re.sub(r"\s*\{#[^}]*\}", "", h) for h in missing[:5]) + (" …" if len(missing) > 5 else ""))

    script = SCRIPTS.get(lang.split("-")[0].split("_")[0].lower())
    if script:
        name, is_char = script
        count = sum(1 for c in unicodedata.normalize("NFC", text) if is_char(c))
        row["Chữ"] = f"PASS ({count} {name})" if count >= MIN_SCRIPT_CHARS else f"FAIL ({count} {name})"
        if count < MIN_SCRIPT_CHARS:
            problems.append(f"{lang}: gần như không có {name} trong PDF: font thiếu dấu hoặc chữ bị mất")
    else:
        row["Chữ"] = "không kiểm"

    # Ảnh khác nhau theo nội dung: một ảnh dùng lại nhiều chỗ chỉ được nhúng một lần.
    pdf_images = len({hashlib.sha1(img.data).hexdigest() for page in reader.pages for img in page.images})
    row["Ảnh"] = f"PASS ({pdf_images}/{md_images})" if pdf_images >= md_images else f"FAIL ({pdf_images}/{md_images})"
    if pdf_images < md_images:
        problems.append(f"{lang}: PDF có {pdf_images} ảnh, Markdown có {md_images}")

    if md_bold:
        ok = pdf_has_bold(pdf)
        row["Đậm"] = "PASS" if ok else "CẢNH BÁO (không thấy font đậm)"
    else:
        row["Đậm"] = "không có"

    outline = reader.outline
    row["Bookmark"] = f"PASS ({len(outline)})" if outline else "CẢNH BÁO (không có)"
    return row, problems, warnings, (len(headings), md_images)


def main(argv: list[str]) -> int:
    # Windows: stdout bị chuyển hướng dùng bảng mã cũ (cp1252), in tiếng Việt sẽ lỗi.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    logging.getLogger("pdfminer").setLevel(logging.ERROR)  # cảnh báo FontBBox của font CJK, không ảnh hưởng kết quả
    root = Path(argv[1] if len(argv) > 1 else "docs/user-guide")
    if len(argv) > 2 or not root.is_dir():
        print("Cách dùng: python docs/scripts/check-pdf.py [docs/user-guide]", file=sys.stderr)
        return 2
    langs = sorted(d for d in root.iterdir() if d.is_dir() and (d / "user-guide.md").exists())
    if not langs:
        print(f"Không thấy thư mục ngôn ngữ nào có user-guide.md trong {root}", file=sys.stderr)
        return 2
    cols = ["Ngôn ngữ", "Trang", "Mục", "Chữ", "Ảnh", "Đậm", "Bookmark"]
    rows, problems, warnings, shapes = [], [], [], {}
    for d in langs:
        row, probs, warns, shape = check_lang(d)
        rows.append(row)
        problems += probs
        warnings += warns
        shapes[d.name] = shape
    distinct = {s for s in shapes.values() if s != (-1, -1)}
    if len(distinct) > 1:
        problems.append("Các ngôn ngữ khác số mục hoặc số ảnh: " + ", ".join(f"{k}={v[0]} mục/{v[1]} ảnh" for k, v in shapes.items()))

    print("## Kết quả check-pdf\n")
    print("| " + " | ".join(cols) + " |\n|" + "---|" * len(cols))
    for r in rows:
        print("| " + " | ".join(r.get(c, "") for c in cols) + " |")
    print(f"\nCùng số mục, số ảnh giữa các ngôn ngữ: {'PASS' if len(distinct) <= 1 else 'FAIL'}")
    if problems:
        print("\n### Lỗi")
        for p in problems:
            print(f"- {p}")
    if warnings:
        print("\n### Cảnh báo")
        for w in warnings:
            print(f"- {w}")
    failed = bool(problems)
    print(f"\nKết luận: {'CÓ FAIL' if failed else 'ĐẠT'} (chữ vỡ thành ô vuông vẫn cần mắt người: xem vài trang có ảnh và bảng)")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
