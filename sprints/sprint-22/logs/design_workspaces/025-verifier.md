# 025 verifier — design_workspaces (chạy lại VF-DSW-04, 05 bằng -g)

Code FE không đổi (fe=4028f7aae1de). Docker test-env đang healthy. Chạy `playwright test -g "VF-DSW-04|VF-DSW-05"`.

## VF-DSW-04 — KHÔNG ĐẠT (lỗi spec)
- `verify.spec.mts:430`: `separators.evaluateAll(els => els.map(measure))` báo `ReferenceError: measure is not defined`. `measure` là hàm khai báo ngoài, không được serialize vào ngữ cảnh trang. Spec chết trước khi chụp `VF-DSW-04-03` và trước khi vào B1 (hai theme), nên không có ảnh 04-03, không có annotation Q2.
- Hệ quả: B1 (hai theme) và Q2 CHƯA được kiểm. Không có số đo thật của dải dọc / dải ngang SqlTabDetail; không so được với bản trước ef5dfa70 (không có số đo để so, và verifier không được đổi spec hay checkout).
- Số đo duy nhất có: log 023 (ảnh lỗi cũ) ghi dải ngang 325.34x1, nền transparent, không thumb; dải dọc chỉ thấy chấm nhỏ mờ quanh x=336. Đó là quan sát từ ảnh cũ, chưa phải số đo.
- Sửa: e2e-writer — đưa `measure` vào trong callback `evaluateAll` (hoặc truyền qua `page.evaluate` với hàm inline), rồi chạy lại.

## VF-DSW-05 — KHÔNG ĐẠT (lỗi spec)
- Bấm label Grid/Tree/JSON đã chạy được (lỗi cũ hết). Dòng 527 (3 dạng cùng màu) PASS.
- Dòng 528 FAIL: màu Mongo `rgb(102, 102, 107)` khác lưới SQL `rgb(29, 29, 31)`. Nhìn `out/VF-DSW-05-01.png`: `body.getByText(/\d|[a-z]/i).first()` trúng ô số thứ tự hàng (cột gutter "1", chữ xám mờ), còn SQL lấy `[data-col="1"]` (ô dữ liệu). So hai thứ khác loại, không phải lỗi màu của code. Chữ ô dữ liệu Mongo (vd "paid", "8") nhìn ảnh là đen đậm như SQL.
- Sửa: e2e-writer — lấy ô dữ liệu của Mongo (không phải gutter) khi so với SQL.

## Ảnh
`out/VF-DSW-05-01..03.png` mới (11:46). Không có `VF-DSW-04-*` mới.
