# react-tester — SP-22/mongo_documents — UI-13 — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
Lỗi cho react-frontend (UI-13, người dùng báo, chưa có trong plan):
- `frontend/src/components/tabs/chromeTab.module.css`, quy tắc `.tab.tab[data-active]::after` (hai chân cong).
- Kịch bản: chọn một tab ở dải tab dùng chung, nhìn chỗ hai chân nối với khung bên dưới.
- Mong đợi: tab liền hẳn với phần dưới, không còn đường nào dưới hai chân.
- Thực tế: còn một đường mờ (một phần hoặc cả đường viền trên của khung) dưới cả hai chân; dưới thân tab thì sạch.
- Nguyên nhân: hộp của chân (`height: var(--chrome-foot)`) kết thúc đúng ngang đáy hộp của phần nối. Đường viền trên của khung bị làm tròn xuống thấp hơn đáy đó. Phần nối che được vì có `box-shadow: 0 2px 0 -1px` thò thêm 1px; hai chân không có gì thò xuống.
- Hướng sửa (đã đo): trong đúng quy tắc đó đổi `height: var(--chrome-foot)` thành `height: calc(var(--chrome-foot) + 1px)`. Giữ nguyên `top`, `background`, `clip-path`. Gradient cao 100% hộp nên cung không đổi hình, hàng thêm là màu `--chrome-bg`.
- Không dùng `box-shadow`, viền đáy hay lớp nền riêng cho chân: đã đo, vẫn còn vệt mờ ở một số tỉ lệ 1.25–1.75 vì hai mép khử răng cưa gặp nhau giữa một pixel thiết bị. `box-shadow` còn bị `clip-path: inset(... 0 ...)` cắt mất.
- Nên sửa luôn chú thích ở đầu quy tắc chân (nói rõ 1px thò xuống).

## Kết quả
- vitest (`TabFrame.test.tsx`): FAIL đúng như mong đợi ở chế độ đỏ, 3 test mới fail (`expected 106 to be greater than or equal to 107`), 15 test cũ pass. Console sạch. biome sạch.

### Test đỏ
| File / tên test | Mã task / RG | Trên code hiện tại |
|---|---|---|
| `frontend/src/test/components/tabs/TabFrame.test.tsx` / "UI-13 ... tab a: the curve of each foot is painted as far down as the join" | UI-13 | FAIL (mới) |
| như trên / tab b | UI-13 | FAIL (mới) |
| như trên / tab c | UI-13 | FAIL (mới) |

jsdom không tính layout và pseudo-element, nên test đọc CSS đã nạp: đáy hộp chân phải thấp hơn đáy hộp phần nối ít nhất 1px, phần thêm do chính gradient tô, `clip-path` không cắt cạnh dưới. Đường mờ thật chỉ kiểm được bằng ảnh chụp.

### Số đo (chromium headless, bản server + `frontend/dist` hiện tại, cửa sổ ERD, 3 tab)
Độ lệch lớn nhất so với màu nền dưới chân, gần thân tab (đường viền đầy: sáng 31, tối 27). 30 tổ hợp = 2 theme x 3 cỡ x tỉ lệ 1, 1.25, 1.5, 1.75, 2.

| Phương án | Sáng | Tối |
|---|---|---|
| hiện tại | 0–31 | 0–27 |
| `box-shadow` + `clip-path` đáy -1px | 0–8 | 0–4 |
| `height` + 1px (đề xuất) | 0 ở cả 15 tổ hợp | 0 ở cả 15 tổ hợp |

- So ảnh trước/sau với tab đầu, giữa, cuối (2 theme, cỡ nhỏ và lớn, tỉ lệ 1, 1.5, 2): khác biệt đáng kể chỉ ở hàng đáy của chân; vài pixel lẻ ở góc trên trái tab đầu (lệch vài mức). Tab đầu: cạnh trái không đổi.
- Ở tỉ lệ 1, cỡ nhỏ và lớn, chỗ cung chân chạm đường viền (đầu xa tab) nhạt hơn một chút (sáng 26→20, 28→25 trên 31), giống hệt phương án `box-shadow`; không đứt nét.

### Kịch bản hồi quy của plan
UI-13 chưa có trong plan. Các test sẵn có của `TabFrame.test.tsx` pass nguyên trạng.

### Ghi chú
- S3 và SQL chưa đo riêng; cả ba dải dùng chung quy tắc CSS này qua `TabFrame`. Chưa đo trạng thái dải tab tràn hay đã cuộn, chưa kiểm trên app desktop (WebView2).
- Cần `verify`/người dùng nhìn lại trên app thật sau khi sửa.
