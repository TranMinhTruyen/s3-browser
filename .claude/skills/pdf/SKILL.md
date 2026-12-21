---
name: pdf
description: "Đọc và kiểm PDF bằng pypdf, pdfplumber, pypdfium2: chữ, bảng, font có nhúng không, ảnh, bookmark, xem trang thành ảnh; gộp, tách PDF. Dùng khi chẩn đoán lỗi check-pdf.py hoặc khi làm việc với file PDF."
license: Complete terms in LICENSE.txt
---

Dịch và rút gọn từ `anthropics/skills` (`skills/pdf`, commit `c82f95b`, 2026-12-04), giấy phép Apache 2.0. Thay đổi: dịch sang tiếng Việt, chỉ giữ phần đọc, kiểm, gộp, tách; bỏ điền form, mã hoá, watermark, OCR, thư viện JavaScript, `REFERENCE.md`, `FORMS.md` và script đi kèm; thêm kiểm font và bookmark cho tài liệu người dùng.

# PDF: đọc, kiểm, chẩn đoán

**Tạo PDF hướng dẫn: dùng `docs/scripts/build-pdf.mjs` của repo**, không tự dựng bằng thư viện khác. Skill này để tìm nguyên nhân khi `docs/scripts/check-pdf.py` báo lỗi, hoặc để đọc, gộp, tách PDF.

Cần Python, `pypdf`, `pdfplumber`; `pypdfium2` để xem trang thành ảnh (không cần Poppler). Thiếu → dừng, "Cần hỏi người dùng". **Không tự `pip install`.**

## Chữ theo trang, tìm trang thiếu mục
```python
from pypdf import PdfReader

reader = PdfReader("S3Browser-user-guide.vi.pdf")
for i, page in enumerate(reader.pages, 1):
    text = page.extract_text() or ""
    if "Kết nối hồ sơ" in text:
        print("có ở trang", i)
```
Chữ trích ra mất dấu hoặc rỗng trong khi trang có chữ → font không có glyph hoặc không có bảng mã Unicode: xem font.

## Font: có nhúng không
```python
for i, page in enumerate(reader.pages, 1):
    for key, ref in page.get("/Resources", {}).get("/Font", {}).items():
        font = ref.get_object()
        desc = font.get("/FontDescriptor")
        if desc is None and "/DescendantFonts" in font:
            desc = font["/DescendantFonts"][0].get_object().get("/FontDescriptor")
        desc = desc.get_object() if desc else {}
        embedded = any(k in desc for k in ("/FontFile", "/FontFile2", "/FontFile3"))
        print(i, key, font.get("/BaseFont"), "nhúng" if embedded else "KHÔNG nhúng")
```
Font chuẩn không nhúng (`Helvetica`, `Times-Roman`, `ZapfDingbats`) không có chữ Việt có dấu, CJK hay Kirin: chữ thành ô vuông hoặc mất. Font của từng ký tự: `pdfplumber.open(f).pages[n].chars` (khoá `fontname`).

## Ảnh và bookmark
```python
for i, page in enumerate(reader.pages, 1):
    for img in page.images:
        print("ảnh", i, img.name, img.image.size)   # img.data: byte ảnh

def walk(items, depth=0):
    for it in items:
        if isinstance(it, list):
            walk(it, depth + 1)
        else:
            print("  " * depth + it.title, "→ trang", reader.get_destination_page_number(it) + 1)
walk(reader.outline)
```
Cùng một ảnh dùng nhiều chỗ chỉ được nhúng một lần.

## Xem trang thành ảnh
```python
import pypdfium2 as pdfium

pdf = pdfium.PdfDocument("S3Browser-user-guide.vi.pdf")
pdf[4].render(scale=1.5).to_pil().save("trang-5.png")   # trang thứ 5
```
Mỗi ảnh tốn khoảng 1,5k token khi đọc: chỉ xem trang bị báo lỗi, không xem cả file.

## Bảng
```python
import pdfplumber

with pdfplumber.open("file.pdf") as pdf:
    for i, page in enumerate(pdf.pages, 1):
        for table in page.extract_tables():
            print(i, table[0])   # dòng tiêu đề
```

## Gộp, tách
```python
from pypdf import PdfReader, PdfWriter

writer = PdfWriter()
for f in ["a.pdf", "b.pdf"]:
    for page in PdfReader(f).pages:
        writer.add_page(page)
writer.write("gop.pdf")

reader = PdfReader("vao.pdf")
for i, page in enumerate(reader.pages, 1):
    w = PdfWriter()
    w.add_page(page)
    w.write(f"trang-{i}.pdf")
```

## Lệnh Poppler (nếu đã cài)
`pdffonts file.pdf` (font, có nhúng, có Unicode), `pdftotext -layout file.pdf out.txt`, `pdfimages -list file.pdf`.
