---
name: xlsx
description: Đọc, sửa, điền file Excel (.xlsx, .xlsm, .csv) bằng openpyxl, pandas; tính lại công thức bằng LibreOffice. Dùng khi file Excel là đầu vào hoặc đầu ra, ví dụ điền mẫu test case, evidence.
license: Complete terms in LICENSE.txt
---

Dịch và rút gọn từ `anthropics/skills` (`skills/xlsx`, commit `c82f95b`, 2026-12-04), giấy phép Apache 2.0. Thay đổi: dịch sang tiếng Việt, bỏ phần mô hình tài chính, biểu đồ, `markitdown`, thêm phần điền mẫu và ảnh cho S3Browser; `scripts/office/soffice.py` sửa để chạy trên Windows.

# Excel: đọc, sửa, điền mẫu

| Việc | Cách |
|---|---|
| Điền hoặc sửa, giữ định dạng | `openpyxl` (lưu ý bên dưới) |
| Đọc nhiều dữ liệu | `pandas.read_excel` |
| Đọc cả công thức lẫn giá trị | hai lần `load_workbook` |

Cần Python, `openpyxl`, `pandas`, `Pillow` (chèn ảnh); LibreOffice chỉ khi phải tính lại công thức. Thiếu → dừng, "Cần hỏi người dùng". **Không tự `pip install`.** Đường dẫn script tính từ thư mục skill: `.claude/skills/xlsx/`.

## Luật cho mọi file
- **Sửa file có sẵn hay điền mẫu: theo đúng quy ước của file**, hơn mọi luật ở đây: font, màu, định dạng số, tên sheet, tiêu đề cột. Tìm ô cần điền trước (thường có màu nền, màu chữ riêng), chỉ ghi vào đó, không đụng công thức có sẵn.
- Làm đúng yêu cầu từng chữ: tên sheet, tiêu đề cột, công thức người dùng ghi.
- Dùng công thức chứ không ghi kết quả tính sẵn (`'=SUM(B2:B9)'`), nhưng chỉ khi file cần công thức; dữ liệu test case, evidence là giá trị thường.
- Không lỗi công thức: có công thức thì phải chạy `recalc.py` và sửa tới khi sạch.

## Điền mẫu test case, evidence
```python
from openpyxl import load_workbook
from openpyxl.drawing.image import Image

wb = load_workbook("mau.xlsx")              # .xlsm: thêm keep_vba=True
ws = wb["Testcases"]
row = 2                                      # dòng đầu tiên trống dưới tiêu đề của mẫu
for case in cases:                           # đọc từ testcases.md
    ws.cell(row=row, column=1, value=case["id"])
    ws.cell(row=row, column=2, value=case["title"])
    row += 1
sheet = wb.copy_worksheet(wb["CaseTemplate"])  # sheet mẫu cho mỗi case, nếu mẫu có
sheet.title = "TC-R1-01"
img = Image("evidence/branch/TC-R1-01-01.png")
img.width, img.height = img.width * 0.5, img.height * 0.5
sheet.add_image(img, "B5")
wb.save("evidence/sprint-NN_mau.xlsx")
```
`copy_worksheet` không chép ảnh và biểu đồ của sheet gốc. Ảnh nhiều bước: đặt nối tiếp theo `-01`, `-02`… và chừa đủ dòng giữa các ảnh.

## Tính lại công thức (bắt buộc khi file có công thức)
openpyxl ghi công thức dạng chuỗi, **không có giá trị đã tính**: pandas, `load_workbook(data_only=True)` và phần lớn trình xem đọc ra `None` cho tới khi tính lại.
```bash
python .claude/skills/xlsx/scripts/recalc.py output.xlsx [giây_chờ]   # mặc định 30
```
LibreOffice tính trên bản sao, chỉ ghi giá trị vào file, và in JSON: `status` (`success` | `errors_found`), `total_formulas`, `total_errors`, `error_summary` (tối đa 100 ô mỗi loại lỗi; tin `total_errors`). **JSON có khoá `error` thay vì `status` nghĩa là chưa tính được gì**, và chỉ trường hợp này exit khác 0: `errors_found` vẫn exit 0. Trên Windows `soffice` phải có trong PATH (`C:\Program Files\LibreOffice\program`).

Tính lại sạch chỉ chứng minh công thức chạy được, không chứng minh đúng: viết 2–3 công thức, kiểm giá trị, rồi mới nhân ra.

`not_computed` liệt kê công thức LibreOffice không tính được, kể cả khi `success` (hàm nó không có, liên kết sang file khác): chúng giữ giá trị cũ, sau khi openpyxl lưu thì trống tới khi Excel mở. Báo người dùng.

Chọn hàm: ưu tiên hàm thời Excel 2007 (`SUMIFS`, `INDEX`, `MATCH`, `IFERROR`, `SUMPRODUCT`). Sáu hàm mới cần tiền tố `_xlfn.`: `TEXTJOIN`, `CONCAT`, `IFS`, `SWITCH`, `MAXIFS`, `MINIFS`; thiếu tiền tố → `#NAME?`. Không dùng `XLOOKUP`, `XMATCH`, `SORT`, `FILTER`, `UNIQUE`, `SEQUENCE`: lọc, sắp xếp bằng Python rồi ghi ô.

## Lưu ý openpyxl
- Đọc cả công thức và giá trị cần hai lần load: `data_only=True` cho giá trị (mất công thức), mặc định cho công thức (không có giá trị).
- **Lưu workbook mở bằng `data_only=True` là xoá mọi công thức**, vĩnh viễn.
- `data_only=True` trên file openpyxl vừa ghi trả `None` khắp nơi: chạy `recalc.py` trước.
- Ô gộp: chỉ ghi ô trên cùng bên trái; ô còn lại là `MergedCell`, chỉ đọc.
- `.xlsm` mất macro nếu không có `keep_vba=True`.
- Tên sheet có dấu cách phải đặt trong nháy đơn khi tham chiếu: `='Dữ liệu vào'!$B$5`.
- Lưu file có sẵn làm mất text box, shape, slicer: tìm `<xdr:sp ` trong `xl/drawings/` và thư mục `xl/slicers/` trước; có thì báo người dùng.
- Chữ đậm, nghiêng một phần trong ô bị gộp thành một kiểu, trừ khi `load_workbook(rich_text=True)`.
- Ô mới cần `number_format` riêng (ngày, %, tiền); không thì ngày hiện thành số `45337`.
