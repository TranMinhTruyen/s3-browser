# react-frontend — SP-22/mongo_documents — UI-11 — vòng 7 — 2026-12-23

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/061-react-frontend.md

## Cần xử lý

- Không.

## Thiết kế

- (1) Góc trên trái khung: chỉ CSS. Mặc định khung bo như ba góc kia; vuông khi tab đầu đang chọn (`:has`), và khi dải cuộn thì theo timeline `--chrome-edge` của tab đang chọn (tab cách mép trái chưa đủ một góc bo, cạnh tab nối thẳng xuống viền khung). ERD không có khung nội dung bo góc nên không áp dụng.
- (2) Nhãn tab cắt theo nét chữ (`text-box: trim-both cap alphabetic`), giữ tab chọn và không chọn trên cùng một dòng chữ.
- (3) S3/SQL: chiều cao tab làm tròn px chẵn bằng ActionIcon (30/34/38). ERD: nút cao bằng tab (30/36/40).
- (4) Dải tràn: bỏ phần lấn bên phải (margin-right 0, cắt thẳng), bên trái chỉ lấn khi chưa cuộn; khung đổi rộng thì cuộn lại tab đang chọn (helper `scrollActiveIntoView` trong `TabScroller`).
- (5) Ô chân = bán kính góc tab + khe + 1px (làm tròn), đồng tâm với góc dưới tab xám. Chiều cao đủ cho bán kính này ở cả 3 cỡ.

## Kết quả

Đã làm đủ 5 việc. File đã sửa (trong `frontend/src`):

- `components/tabs/chromeTab.module.css`: ô chân mới, góc khung, cắt khung cuộn theo `data-overflow`/`data-scrolled`.
- `components/tabs/SortableTab.module.css`: cắt chân trái khi tab sát mép; căn nhãn bằng `text-box`.
- `components/tabs/TabDragPreview.tsx`: class `preview`.
- `components/tabs/tabConst.ts`: `TAB_HEIGHT` làm tròn px chẵn.
- `components/tabs/TabStrip.tsx`: class `chrome.root`.
- `components/tabs/TabScroller.tsx`: `scrollActiveIntoView`, cuộn lại khi khung nhìn đổi cỡ, hai thuộc tính `data-*`.
- `pages/erd/ErdApp.module.css`: nút cao bằng tab.

Số đo (CSS px, nhỏ/vừa/lớn, DPR 2):

| Màn | Khe bên = khe dưới | Khe tại 45 độ | Lệch tâm chữ | Cao tab = cao nút |
|---|---|---|---|---|
| S3, SQL | 4/4/5 | 3.5/4/5 | -0.25 đến +0.25 | 30/34/38 |
| ERD | 4/4/5 | 3.5 đến 5 (vừa 4.5) | -0.5 đến +0.25 | 30/36/40 |

- Lệch tâm chữ thêm vi, ja, zh, ko, fr, de: đều trong ±0.5px. Nút đóng và chấm chưa lưu lệch 0.
- Nút ‹ › +: mép trên và mép dưới trùng tab (lệch 0).
- Góc khung: tab đầu đang chọn thì bán kính 0, cạnh tab trùng viền khung (lệch 0); tab khác đang chọn thì 7/8/9px như các góc còn lại.
- Tràn tab (mở mới, thu cửa sổ còn 900px, chọn đầu/giữa/cuối): tab đang chọn hiện trọn cả chân; cuộn tay thì cắt gọn theo mép khung; dưới nút không còn mảng thừa; khung tới nút ‹ 4/4/5.

Đánh đổi:

- Cuộn tới cuối, tab cuối cách nút ‹ bằng một chân cộng một khe (khoảng 19-23px ở S3/SQL, 16-20px ở ERD), vì phải chừa chỗ cho chân phải.
- Tab đang chọn cách mép trái chưa đủ một chân (gồm tab đầu) có cạnh trái thẳng, không có chân.
- Nền tab đang chọn kéo dài xuống nội dung, nhưng chữ vẫn cùng dòng với tab không chọn (không căn giữa theo phần kéo dài).

Function/hook đã sửa: `TabScroller` (`scrollActiveIntoView`, callback `ResizeObserver`, thuộc tính `data-overflow`, `data-scrolled`), `TabStrip`, `TabDragPreview`, hằng `TAB_HEIGHT`.

## Test và kiểm tra

- `vitest related` (7 file): PASS, 18/18 file, 261/261 test. Không có test đỏ mới cho vòng này.
- Coverage (`TabScroller`, `TabStrip`, `TabDragPreview`, `tabConst`): 225/225 PASS; 98.05% câu lệnh, 96.84% nhánh, 97.77% hàm, 100% dòng. `TabScroller.tsx` 96.99/95.65/96/100.
- `tsc --noEmit`: 0 lỗi. `biome check --write` 7 file: đã format, sạch. `vite build`: xong.
- `s3b-check verify --only fe --skip-tests`: CÓ FAIL. tsc, oxlint, biome, knip, `console.*` PASS; i18n, Go BỎ QUA. FAIL "File FE đổi có test" cho `components/tabs/tabConst.ts` (tool chỉ kiểm có file `tabConst.test.ts` hay không; lý do ở dòng "Không test được" bên dưới, hoặc `react-tester` thêm test). CẢNH BÁO "Test cũ không bị sửa" cho `TabDragPreview.test.tsx`, `TabScroller.test.tsx`, `TabStrip.test.tsx` (thay đổi của tester từ vòng trước, mình không sửa test).
- Console khi đo: không có `pageerror`; chỉ có WebSocket `/wails/events` bị chặn do cách dựng môi trường đo.

Không test được: components/tabs/tabConst.ts (chỉ là hằng chuỗi CSS, đã được dùng qua test của SortableTab/TabDragPreview)

## Dòng chưa có test

- Thuộc tính `data-overflow`, `data-scrolled`; cuộn lại tab đang chọn khi khung nhìn đổi cỡ.
- Hành vi CSS (góc khung, ô chân, cắt khung cuộn, căn nhãn, chiều cao nút) chỉ kiểm bằng số đo trên trình duyệt.

## Đã rà lại

- 7/7 file đã đổi. Lỗi tự tìm thấy và đã sửa: góc khung bị vuông khi tab đang chọn cách mép trái từ một đến hai chân (thấy ở S3 tối cỡ nhỏ); đã đổi đầu `animation-range` của `chrome-corner`.

## Cỡ giao diện và ảnh

- Đo và chụp bằng Playwright trên bản server build, root 14/16/18px, sáng và tối. Chưa xem tay trong app desktop.
- Trong `sprints/sprint-22/verify/mongo_documents/out/`: `UI-11-{s3,sql,erd}-{light,dark}-{small,medium,large}.png`, `UI-11-foot-{light,dark}.png`, `UI-11-{erd,sql}-overflow.png`, `UI-11-corner.png`.

## Log đã đọc

- sprints/sprint-22/logs/mongo_documents/061-react-frontend.md
