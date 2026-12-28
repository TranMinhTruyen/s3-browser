# react-frontend — SP-22/mongo_documents — UI-9 — vòng 2 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: `047-react-frontend.md` (người dùng thấy "Áp dụng", "Lưu" ở cỡ lớn nay lệch lên)
- Tiếp tục từ: không có

## Cần xử lý
**Báo cho planner** — UI-9: không có "mức giữa" cho từng cỡ; ảnh cỡ lớn (cái người dùng phàn nàn) **y hệt bản 047**.
- Chỗ nào: `frontend/src/components/buttons/button.module.css` `.label` `padding-block`. Chữ snap theo pixel nên ở một cỡ chỉ có hai vị trí: bản gốc hoặc bản 047. Đo trên modal Settings thật, DPR 1.25/1.5 cùng ngưỡng với DPR 1.
- Đã thử: 0.36–0.50em (bước 0.01). Không giá trị nào ra vị trí thứ ba. Thử `translateY(-0.5px)`: ở DPR 1 vẫn chỉ ra hai vị trí.
- Phương án (mỗi dòng là kết quả trên modal Settings; "gốc" = thấp như ban đầu, "047" = nhích lên):

| đáy (`padding-block: 0.35em X`) | nhỏ | vừa | lớn |
|---|---|---|---|
| ≤ 0.39em | gốc | gốc | gốc |
| 0.40–0.41em | gốc | 047 | gốc |
| **0.42–0.43em (đang dùng 0.42)** | gốc | 047 | 047 |
| ≥ 0.44em (047 là 0.5em) | 047 | 047 | 047 |

- Đã sửa cho task: giữ `0.35em 0.42em` như được giao. Cần người dùng chọn vị trí ở cỡ lớn: giữ như 047 (0.42em) hay về như ban đầu (0.41em, hơi thấp).

## Thiết kế
- UI-9: `button.module.css` `.label` `padding-block: 0.35em 0.5em` → `0.35em 0.42em`, sửa comment cho khớp; vẫn xoá `top: 1px`.
- Vì sao: một giá trị dùng chung, không override theo cỡ.
- Ước lượng: -2 +2 dòng.

## Kết quả

### Modal Settings trên app thật (bản server, sf-pro, tiếng Việt)
Trọng tâm mực của "Áp dụng" so với tâm nút, px, dương = thấp hơn; gốc > 0.42em (047).

| DPR | nhỏ | vừa | lớn |
|---|---|---|---|
| 1 | +1.10 > +1.10 (047: +0.10) | +1.50 > +0.49 (047: +0.49) | +1.59 > +0.59 (047: +0.59) |
| 1.25 | +0.94 > +0.94 (047: +0.14) | +1.52 > +0.72 (047: +0.72) | +2.00 > +0.40 (047: +0.40) |
| 1.5 | +1.51 > +1.51 (047: +0.18) | +1.57 > +0.91 (047: +0.91) | +1.61 > +0.94 (047: +0.94) |

- So điểm ảnh ảnh mới (DPR 1): nhỏ y hệt bản gốc; vừa và lớn y hệt bản 047.
- Ảnh: `sprints/sprint-22/verify/mongo_documents/out/UI-9-settings-{small,medium,large}-after.png` (ghi đè; đã xem, không có đường dẫn máy).
- Console lúc chụp chỉ có lỗi WebSocket `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS` (script chụp phục vụ dist qua `page.route`).

### Harness như 047 (11 font ở DPR 1; 4 font ở 1.25/1.5)
Snap còn phụ thuộc toạ độ nút trên trang nên harness khác modal thật: ví dụ sf-pro `button-sm` ở 0.42em y hệt bản gốc cả 3 cỡ. Độ dịch trung bình so với gốc (px, âm = lên), 047 > 0.42em, trên chuỗi tiếng Việt:

| DPR | loại | nhỏ | vừa | lớn |
|---|---|---|---|---|
| 1 | button-sm | -1.00 > -0.09 | -1.00 > -0.45 | -1.18 > -0.18 |
| 1 | button-xs | -2.00 > -2.00 | -0.91 > -0.09 | -1.00 > -0.45 |
| 1.25 | button-sm | -0.80 > 0.00 | -0.80 > -0.20 | -1.80 > -0.20 |
| 1.25 | button-xs | -2.40 > -2.39 | -0.60 > 0.00 | -1.00 > -0.60 |
| 1.5 | button-sm | -0.67 > 0.00 | -1.33 > -0.33 | -1.00 > -0.33 |
| 1.5 | button-xs | -2.00 > -2.00 | -0.83 > 0.00 | -1.17 > -1.00 |

- `button-xs` cỡ nhỏ vẫn như 047 (phần lớn là do đã xoá `top: 1px`).
- Chiều cao hộp đổi: 0. Thành phần không sửa bị đổi: 0.
- **WebView2 thật chưa đo** (cần exe portable).

### Kiểm tra
- `biome check --write`: không sửa gì. `vitest related`: 1857/1857 PASS. `s3b-check verify --only fe --skip-tests`: ĐẠT.
- File đã sửa: `frontend/src/components/buttons/button.module.css`. Đã rà lại: 1/1; lỗi tự tìm thấy và đã sửa: comment "nhích lên nửa px" sai (chữ không dịch nửa pixel).
- Dòng chưa có test: khai báo `padding-block` (CSS, unit test không đo được).
