# react-frontend — SP-22/mongo_documents — UI-9 — vòng 1 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: không có (đã đọc tiền lệ: `020-react-frontend.md`)
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- UI-9: `components/buttons/button.module.css` `.label` `padding-block: 0.35em` → `0.35em 0.5em` (chữ lên 0.075em, khoảng 1px: bù trọng tâm chữ thường); xoá quy tắc `top: 1px` của xs cỡ nhỏ (không còn nút xs nào có icon).
- Vì sao: một dòng CSS dùng chung, không prop, không theo font. Không dùng `text-box-edge: ex` (đẩy 1.3–2px); dịch theo em để đúng ở mọi scale màn hình.
- Ước lượng: -6 +2 dòng.

## Kết quả

### Nguyên nhân
- Hộp nhãn đã nằm đúng tâm nút (đo trên app thật, 3 cỡ): Mantine cắt hộp theo chữ hoa nên canh giữa theo chữ hoa. Chữ thường tiếng Việt trông thấp hơn tâm (trọng tâm mực dương ở mọi font, button-sm trung bình +0.3..+1.8px).
- Riêng xs cỡ nhỏ còn lệch hình học thật (chữ hoa +0.9..+1.4px) do `top: 1px`.

### Sau khi sửa
- Đã sửa: nút chung (`Button`). Chiều cao hộp không đổi và các thành phần khác không đổi một điểm số nào (so 3003 phép đo, DPR 1).
- Đánh đổi: theo bbox mực, nhãn không có chân chữ hay dấu nặng (Lưu, Áp dụng, Cancel, chữ hoa, số) nay nằm trên tâm hình học khoảng 1px (tối đa khoảng 2px ở vài font); theo trọng tâm mực thì cân. Hoàn lại: `padding-block: 0.35em` (vẫn giữ việc xoá `top: 1px`).

### Cách đo
- Playwright Chromium, gốc 14/16/18px và `data-ui-size` small/medium/large, 11 font của app (font đi kèm nạp từ `style.css`; sf-pro rơi về Inter).
- Số là px, so với tâm nút, dương = thấp hơn. "trọng tâm mực" = trọng tâm điểm ảnh chữ (cảm nhận); "bbox mực" = tâm khung bao chữ nhìn thấy (gồm dấu, chân chữ).
- DPR 1: 11 font. DPR 1.25 và 1.5: 4 font (sf-pro, segoe-ui, arial, be-vietnam-pro). "Trước" ở 1.25/1.5 dựng lại bằng CSS cũ chèn vào (đã đối chiếu ở DPR 1: 1092 dòng, không sai khác).
- Edge (cùng engine với WebView2) cho số giống Chromium. **WebView2 thật chưa đo** (cần exe portable).
- Ảnh modal Settings (server mode, tiếng Việt, DPR 1): `sprints/sprint-22/verify/mongo_documents/out/UI-9-settings-{small,medium,large}-{before,after}.png`. Nút "Kiểm tra cập nhật" không hiện ở server mode, chỉ đo trong harness.

### Khoảng min..max trên mọi font
Cột: trọng tâm mực (chữ tiếng Việt) trước > sau | bbox mực (chữ tiếng Việt) trước > sau | bbox `HHH` trước > sau.

DPR 1:

| loại | cỡ | trọng tâm mực | bbox mực | HHH |
|---|---|---|---|---|
| button-sm | nhỏ | +0.1..+1.3 > -0.9..+0.3 | -0.8..+1.2 > -1.8..+0.2 | -0.8..+0.3 > -1.8..-0.8 |
| button-sm | vừa | +0.4..+1.6 > -0.6..+0.6 | -1.0..+1.5 > -2.0..+0.5 | -0.5..+0.1 > -1.5..-0.8 |
| button-sm | lớn | -0.2..+2.2 > -1.2..+0.5 | -1.3..+2.2 > -2.3..+0.3 | -0.8..+0.8 > -1.8..-1.2 |
| button-xs | nhỏ | +1.3..+2.5 > -0.7..+0.5 | +0.5..+2.3 > -1.5..+0.3 | +0.9..+1.4 > -1.1..-0.6 |
| button-xs | vừa | -0.1..+1.3 > -1.1..+0.5 | -1.0..+1.2 > -2.0..+0.7 | -1.0..+0.2 > -1.5..-0.8 |
| button-xs | lớn | +0.1..+1.8 > -0.9..+0.8 | -0.8..+1.7 > -1.8..+0.7 | -0.6..+0.4 > -1.6..-0.6 |

`button-sm-icon` (nút có icon) trùng `button-sm` trong 0.1px.

DPR 1.25:

| loại | cỡ | trọng tâm mực | bbox mực | HHH |
|---|---|---|---|---|
| button-sm | nhỏ | +0.5..+1.1 > -0.3..+0.3 | -0.5..+1.1 > -1.3..+0.3 | -0.1..-0.1 > -0.9..-0.9 |
| button-sm | vừa | +0.5..+1.5 > -0.3..+0.7 | -0.4..+1.6 > -1.2..+0.8 | -0.4..0.0 > -1.2..-0.8 |
| button-sm | lớn | +0.9..+2.6 > -0.7..+0.3 | 0.0..+3.0 > -1.6..+0.6 | -0.1..+0.9 > -1.7..-1.4 |
| button-xs | nhỏ | +1.9..+2.6 > -0.5..+0.2 | +1.2..+2.5 > -1.1..+0.2 | +1.3..+1.7 > -1.1..-0.7 |
| button-xs | vừa | +0.5..+1.1 > -0.3..+1.0 | -0.6..+1.1 > -1.0..+0.9 | -0.2..-0.1 > -1.0..-0.2 |
| button-xs | lớn | +0.6..+1.8 > -1.0..+1.0 | -0.1..+2.1 > -1.7..+1.3 | -0.2..+0.4 > -1.8..-0.4 |

DPR 1.5:

| loại | cỡ | trọng tâm mực | bbox mực | HHH |
|---|---|---|---|---|
| button-sm | nhỏ | +0.4..+1.2 > -0.3..+0.5 | -0.4..+1.3 > -1.1..+0.6 | -0.4..-0.1 > -1.1..-0.8 |
| button-sm | vừa | +1.0..+1.8 > -0.4..+0.4 | +0.3..+2.0 > -1.0..+0.7 | +0.2..+0.3 > -1.1..-1.0 |
| button-sm | lớn | +0.5..+2.4 > -0.4..+0.8 | -0.6..+2.4 > -1.6..+0.8 | -0.6..+0.8 > -1.3..-0.9 |
| button-xs | nhỏ | +1.8..+2.3 > -0.2..+0.3 | +0.9..+2.3 > -1.1..+0.3 | +1.2..+1.2 > -0.8..-0.8 |
| button-xs | vừa | +0.5..+1.2 > -0.7..+1.0 | -0.3..+1.3 > -1.3..+1.3 | -0.3..0.0 > -1.3..-0.3 |
| button-xs | lớn | +0.2..+2.2 > -0.4..+0.9 | -0.4..+2.6 > -1.1..+1.2 | -0.5..+0.9 > -1.2..-0.4 |

### Thành phần giống nút không sửa (DPR 1, min..max, trước = sau)
Trọng tâm mực, nhỏ / vừa / lớn:

| loại | nhỏ | vừa | lớn |
|---|---|---|---|
| segmented-xs | +0.1..+1.6 | +0.2..+1.7 | +0.5..+1.5 |
| segmented-sm | -0.1..+1.1 | +0.5..+1.7 | +0.3..+2.1 |
| tab-default | -0.9..+1.3 | -1.6..+1.2 | -1.1..+1.3 |
| tab-pills | -0.4..+1.7 | -0.5..+2.1 | -0.1..+2.3 |
| badge xs..lg | -1.3..+0.9 | -1.0..+1.3 | -1.4..+1.0 |
| menu-item | -0.2..+2.1 | -0.1..+2.0 | -0.1..+2.8 |
| accordion | -0.6..+1.6 | -0.5..+2.4 | -0.7..+2.9 |

- segmented/tab/menu/accordion: chữ thường cũng hơi thấp theo trọng tâm, chưa sửa (xem "Báo cho planner"). Badge dao động hai phía, không lệch một chiều.

### Kiểm tra
- `biome check --write`: không sửa gì. `vitest related`: 83 file, 1857/1857 PASS. `s3b-check verify --only fe --skip-tests`: ĐẠT.
- Đã rà lại: 1/1 file đổi; lỗi tự tìm thấy: không có.
- Dòng chưa có test: khai báo `padding-block` (CSS, unit test không đo được).

### Báo cho planner
- Segmented control, tab, mục menu, accordion có cùng kiểu lệch quang học (bảng trên) nhưng chưa sửa: người dùng nêu nút; `verify.spec.mts` (VF-MGD-12) bắt hộp nhãn segmented lệch tâm không quá 0.5px nên đổi segmented cần quyết định và cập nhật kịch bản đó. Nút chuyển S3/SQL là chữ hoa, đã cân.

## Số đo theo font (DPR 1)
Mỗi ô: trung bình 5 chuỗi tiếng Việt (Hủy, Lưu, Áp dụng, Đặt lại mặc định, Kiểm tra cập nhật), trước > sau.

trọng tâm mực
| font | loại | nhỏ | vừa | lớn |
|---|---|---|---|---|
| sf-pro | button-sm | +0.6 > -0.4 | +0.8 > -0.2 | +0.8 > -0.2 |
| nunito | button-sm | +0.9 > -0.1 | +1.2 > +0.2 | +1.1 > +0.1 |
| system-ui | button-sm | +0.9 > -0.1 | +1.2 > +0.2 | +0.9 > -0.1 |
| segoe-ui | button-sm | +0.9 > -0.1 | +1.2 > +0.2 | +0.9 > -0.1 |
| arial | button-sm | +0.5 > -0.5 | +0.9 > -0.1 | +1.0 > 0.0 |
| roboto | button-sm | +0.5 > -0.5 | +0.8 > -0.2 | +0.8 > -0.2 |
| be-vietnam-pro | button-sm | +0.4 > -0.6 | +0.6 > -0.4 | +1.8 > -0.2 |
| verdana | button-sm | +0.4 > -0.6 | +0.7 > -0.3 | +0.8 > -0.2 |
| meiryo-ui | button-sm | +0.4 > -0.6 | +0.7 > -0.3 | +1.7 > -0.3 |
| monospace | button-sm | +1.0 > 0.0 | +1.2 > +0.2 | +0.9 > -0.1 |
| jetbrains-mono | button-sm | +0.4 > -0.6 | +0.7 > -0.3 | +0.3 > -0.7 |
| sf-pro | button-xs | +1.9 > -0.1 | +0.4 > -0.6 | +0.5 > -0.5 |
| nunito | button-xs | +2.1 > +0.1 | +0.7 > -0.3 | +1.3 > +0.3 |
| system-ui | button-xs | +2.1 > +0.1 | +0.9 > -0.1 | +1.4 > +0.4 |
| segoe-ui | button-xs | +2.1 > +0.1 | +0.9 > -0.1 | +1.4 > +0.4 |
| arial | button-xs | +2.1 > +0.1 | +0.2 > -0.8 | +1.3 > +0.3 |
| roboto | button-xs | +2.1 > +0.1 | +0.2 > -0.8 | +0.3 > -0.7 |
| be-vietnam-pro | button-xs | +1.6 > -0.4 | +0.1 > +0.1 | +1.2 > +0.2 |
| verdana | button-xs | +2.0 > 0.0 | +0.1 > -0.9 | +0.5 > -0.5 |
| meiryo-ui | button-xs | +1.8 > -0.2 | +0.9 > -0.1 | +0.5 > -0.5 |
| monospace | button-xs | +2.1 > +0.1 | +0.8 > -0.2 | +0.6 > -0.4 |
| jetbrains-mono | button-xs | +1.6 > -0.4 | +0.2 > -0.8 | +0.5 > -0.5 |

bbox mực
| font | loại | nhỏ | vừa | lớn |
|---|---|---|---|---|
| sf-pro | button-sm | +0.3 > -0.7 | +0.4 > -0.6 | +0.2 > -0.8 |
| nunito | button-sm | +0.4 > -0.6 | +0.5 > -0.5 | +0.3 > -0.7 |
| system-ui | button-sm | +0.4 > -0.6 | +0.6 > -0.4 | +0.4 > -0.6 |
| segoe-ui | button-sm | +0.4 > -0.6 | +0.6 > -0.4 | +0.4 > -0.6 |
| arial | button-sm | -0.3 > -1.3 | +0.3 > -0.7 | +0.3 > -0.8 |
| roboto | button-sm | +0.1 > -0.9 | +0.4 > -0.6 | +0.2 > -0.8 |
| be-vietnam-pro | button-sm | -0.2 > -1.2 | -0.1 > -1.1 | +1.0 > -1.0 |
| verdana | button-sm | -0.1 > -1.1 | +0.3 > -0.7 | -0.3 > -1.3 |
| meiryo-ui | button-sm | 0.0 > -1.0 | +0.2 > -0.8 | +0.8 > -1.3 |
| monospace | button-sm | +0.4 > -0.6 | +0.4 > -0.6 | +0.1 > -0.9 |
| jetbrains-mono | button-sm | -0.1 > -1.1 | +0.3 > -0.7 | -0.5 > -1.5 |
| sf-pro | button-xs | +1.5 > -0.5 | +0.1 > -0.9 | 0.0 > -1.0 |
| nunito | button-xs | +1.5 > -0.5 | +0.2 > -0.8 | +0.6 > -0.4 |
| system-ui | button-xs | +1.4 > -0.6 | +0.4 > -0.6 | +0.9 > -0.1 |
| segoe-ui | button-xs | +1.4 > -0.6 | +0.4 > -0.6 | +0.9 > -0.1 |
| arial | button-xs | +1.3 > -0.7 | -0.6 > -1.6 | +0.7 > -0.3 |
| roboto | button-xs | +1.6 > -0.4 | -0.2 > -1.2 | -0.1 > -1.1 |
| be-vietnam-pro | button-xs | +1.1 > -0.9 | -0.5 > -0.5 | +0.4 > -0.6 |
| verdana | button-xs | +1.5 > -0.5 | -0.4 > -1.4 | 0.0 > -1.0 |
| meiryo-ui | button-xs | +1.2 > -0.8 | +0.4 > -0.6 | 0.0 > -1.0 |
| monospace | button-xs | +1.7 > -0.3 | +0.2 > -0.8 | -0.2 > -1.2 |
| jetbrains-mono | button-xs | +1.1 > -0.9 | -0.4 > -1.4 | +0.1 > -0.9 |

không sửa: trọng tâm mực (nhỏ/vừa/lớn)
| font | segmented-xs | segmented-sm | tab-default | tab-pills | badge-xs | badge-sm | badge-md | badge-lg | menu-item | accordion |
|---|---|---|---|---|---|---|---|---|---|---|
| sf-pro | +1.0/+1.1/+0.9 | +0.5/+1.0/+1.5 | -0.2/0.0/0.0 | +0.2/+0.8/+0.8 | +0.3/+0.2/-0.9 | -0.1/-0.3/-0.6 | -0.6/0.0/+0.6 | +0.7/0.0/+0.4 | +0.5/+1.5/+1.4 | +1.0/+1.0/+0.3 |
| nunito | +1.2/+1.4/+1.1 | +0.8/+1.3/+1.7 | -0.2/-0.9/-0.2 | +0.3/+0.1/+0.7 | +0.2/+0.1/-1.0 | -0.3/-0.5/+0.1 | +0.2/-0.3/+0.4 | -0.8/-0.2/+0.2 | +0.6/+0.6/+0.2 | +0.2/-0.2/+0.2 |
| system-ui | +1.2/+0.8/+1.0 | +0.7/+1.3/+1.6 | +0.9/+0.1/+0.9 | +1.3/+1.1/+1.9 | +0.2/-0.2/-1.0 | -0.6/-0.6/0.0 | 0.0/-0.4/+0.2 | -0.5/-0.5/-0.1 | +1.7/+1.6/+2.4 | +1.2/+2.0/+2.4 |
| segoe-ui | +1.2/+0.8/+1.0 | +0.7/+1.3/+1.6 | +0.9/+0.1/+0.9 | +1.3/+1.1/+1.9 | +0.2/-0.2/-1.0 | -0.6/-0.6/0.0 | 0.0/-0.4/+0.2 | -0.5/-0.5/-0.1 | +1.7/+1.6/+2.4 | +1.2/+2.0/+2.4 |
| arial | +1.2/+0.9/+0.9 | +0.3/+1.0/+1.7 | -0.5/-0.3/-0.1 | -0.1/+0.7/+0.8 | +0.1/-0.1/-0.8 | -0.5/-0.4/+0.2 | -0.8/-0.2/+0.4 | -0.8/-0.4/+0.2 | +0.2/+0.2/+0.3 | -0.2/-0.1/+0.4 |
| roboto | +1.2/+0.9/+0.7 | +0.3/+0.9/+1.6 | -0.5/-1.2/-0.1 | 0.0/-0.2/+0.9 | +0.2/-0.1/-0.9 | -0.5/-0.5/+0.2 | +0.2/-0.2/+0.4 | -0.8/0.0/0.0 | +0.3/+0.3/+1.4 | -0.2/+1.0/+0.3 |
| be-vietnam-pro | +0.7/+0.8/+0.8 | +0.2/+0.8/+1.5 | -0.6/-0.4/-0.1 | -0.2/+0.6/+0.8 | -0.2/+0.1/-1.1 | -0.3/-0.6/-0.5 | -1.0/0.0/-0.8 | +0.1/-0.3/+0.2 | +0.2/+0.1/+1.3 | -0.3/+0.9/+0.3 |
| verdana | +1.1/+0.8/+0.8 | +0.2/+0.9/+1.5 | -0.6/-0.3/+0.8 | -0.1/+0.7/+1.7 | +0.2/-0.1/-0.8 | -0.4/-0.3/-0.7 | -0.7/-0.1/+0.5 | +0.6/+0.1/+0.1 | +0.2/+1.2/+1.2 | +0.8/+0.8/+0.7 |
| meiryo-ui | +0.9/+0.6/+0.9 | +0.3/+0.9/+1.4 | +0.5/+0.7/+0.7 | +0.9/+1.7/+1.6 | +0.3/+0.2/-0.8 | -0.2/-0.4/-0.5 | -0.7/0.0/-0.3 | +0.7/+0.1/+0.3 | +1.3/+1.2/+2.1 | +0.7/+1.7/+1.9 |
| monospace | +0.2/+0.5/+1.0 | +0.8/+1.3/+0.6 | +0.1/+0.2/+0.1 | +0.5/+1.2/+0.9 | -0.9/+0.1/-1.1 | -0.3/+0.4/0.0 | 0.0/-0.4/+0.6 | -0.8/+0.9/+0.4 | +0.9/+0.7/+1.5 | +0.3/+1.1/+0.5 |
| jetbrains-mono | +0.7/+0.9/+0.8 | +0.3/+0.9/+1.0 | -0.5/-0.2/-0.4 | -0.1/+0.8/+0.3 | -0.3/0.0/-1.2 | -0.4/-0.8/-0.6 | -1.1/-0.1/+0.5 | +0.2/-0.4/-0.4 | +0.3/+0.3/+0.8 | -0.2/+0.4/-0.2 |
