# react-frontend — SP-22/mongo_documents — UI-11 — vòng 6 — 2026-12-23

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/060-react-frontend.md

## Cần xử lý

- Không.

## Thiết kế

- Khe dưới = khe bên = `--ds-tab-gap` (4/4/5px). Khi chân loe và góc dưới tab bên cạnh cùng bán kính thì đường cong không lại gần tab bên cạnh hơn một khe, nên bỏ `--ds-tab-raise` (3px) thêm ở 060.
- S3/SQL: bỏ `margin-bottom` và `top` bù của tab, chiều cao và padding tab về như trước 060.
- ERD: tab cao bằng thanh tiêu đề trừ hai khe (30/36/40px, trước 28/32/36), canh giữa hàng nên khe trên = khe dưới = khe bên, chữ vẫn thẳng hàng với thanh tiêu đề.
- Không thêm abstraction, prop hay token mới.

## Kết quả

File đã sửa (trong `frontend/src`):

- `common/theme/design.css`: bỏ `--ds-tab-raise`, sửa comment `--ds-tab-gap`.
- `components/tabs/chromeTab.module.css`: bỏ hai rule nâng tab; `::before`, `::after` tính theo `--chrome-join`; sửa comment.
- `components/tabs/tabConst.ts`: bỏ `TAB_PADDING_BOTTOM` (file giống HEAD).
- `components/tabs/SortableTab.tsx`, `components/tabs/TabDragPreview.tsx`: bỏ `pb`.
- `pages/erd/ErdApp.module.css`: `--chrome-join`, chiều cao và padding tab.

Số đo (CSS px, nhỏ/vừa/lớn, DPR 2, sáng và tối, thường và hover, hai bên):

| Màn | Khe bên | Khe dưới | Khoảng gần nhất | Lệch tâm chữ | Cao tab |
|---|---|---|---|---|---|
| S3, SQL | 4/4/5 | 4/4/5 | 4/4/5 | -0.25 / -0.25 / -0.88 | 29.75/34/38.25 |
| ERD | 4/4/5 | 4/4/5 | 4/4/5 | +0.25 / -0.5 / -0.25 | 30/36/40 |

- Lệch tâm chữ: tâm nét chữ "N" trừ tâm nền tab, tab thường và đang chọn như nhau. -0.88 ở S3/SQL cỡ lớn là do metric font, hộp tab giống trước 060.
- Nút đóng lệch 0; chấm chưa lưu (SQL) lệch 0. Không nét viền nội dung nào lọt dưới tab đang chọn.
- DPR 1.25/1.5/1.75 (theme sáng): khe bên và khe dưới lệch nhau tối đa khoảng 1 điểm ảnh thiết bị do bám lưới; khoảng gần nhất từ 3.2 đến 4.8px, không chạm ở ca nào.
- Tab đầu tiên của S3/SQL vẫn chưa có chân trái (như 060).

## Test và kiểm tra

- `vitest related` (6 file): PASS, 19/19 file, 216/216 test. Không có test đỏ mới cho vòng này.
- `tsc --noEmit`, `biome check` 6 file: sạch. `vite build`: xong.
- `s3b-check verify --only fe --skip-tests`: ĐẠT. tsc, oxlint, biome, knip, `console.*`, "File FE đổi có test" PASS. CẢNH BÁO "Test cũ không bị sửa" cho `TabDragPreview.test.tsx`, `TabScroller.test.tsx`, `TabStrip.test.tsx` (thay đổi của tester từ vòng trước, mình không sửa test).
- Console khi đo: không lỗi/cảnh báo nào ngoài WebSocket `/wails/events` bị chặn do cách dựng môi trường đo; không có `pageerror`.
- Coverage: không chạy, vòng này chỉ đổi CSS, hằng và bỏ prop `pb`.

## Dòng chưa có test

- Khe dưới, chân loe và chiều cao tab ERD là CSS, chỉ kiểm bằng số đo trên trình duyệt.

## Đã rà lại

- 6/6 file đã đổi. Lỗi tự tìm thấy: không có. Không còn tham chiếu `--ds-tab-raise`, `TAB_PADDING_BOTTOM` trong `frontend/src`.

## Cỡ giao diện và ảnh

- Đo và chụp bằng Playwright trên bản server build, root 14/16/18px, sáng và tối. Chưa xem tay trong app desktop.
- `sprints/sprint-22/verify/mongo_documents/out/UI-11-{s3,sql,erd}-{light,dark}-{small,medium,large}.png`, `UI-11-foot-{light,dark}.png`.

## Log đã đọc

- sprints/sprint-22/logs/mongo_documents/060-react-frontend.md
