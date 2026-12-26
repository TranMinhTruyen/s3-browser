# react-frontend — SP-22/mongo_documents — UI-11 — vòng 5 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/059-react-frontend.md
- Tiếp tục từ: lượt 060 trước đã sửa token, chiều cao tab và bán kính chân nhưng hết lượt trước khi ghi log.

## Cần xử lý
- Không có lỗi phải giao lại.

## Thiết kế
- Bán kính chân `--chrome-foot` = góc trên của tab (làm tròn px): S3/SQL 10/11/12px, ERD 7/8/9px. Thay cho chân bằng khe của 059.
- Token `--ds-tab-gap`, `--ds-tab-raise` (3px): nâng đáy nền tab không chọn để đường cong chạy bên dưới; lề đáy bù nên dải tab giữ chiều cao.
- Khung cuộn lấn thêm 1px xuống dưới và phần nối phủ thêm 1px nền: chặn viền nội dung lọt dưới tab chọn ở DPR 1.25/1.5/1.75.
- Khác dự kiến: tab S3/SQL cách mép trái chưa đủ một chân (sau khi cuộn) bị khung cắt dở chân, hở một đoạn viền. Bỏ chân trái bằng `animation-timeline: view()` trong `@supports`, không thêm JS. `--chrome-spill-start` = 1px để viền tab ở vị trí lẻ px không mất nửa; chân trái cắt dư 1px.

## Kết quả
- UI-11: đã sửa. Cạnh bên và chân là một đường cong liền, bán kính bằng góc trên, nối vào viền trên nội dung.

### File (trong `frontend/src`)
- `common/theme/design.css`, `components/tabs/{chromeTab.module.css,SortableTab.module.css,SortableTab.tsx,TabDragPreview.tsx,TabStrip.tsx,tabConst.ts}`, `pages/erd/ErdApp.module.css`.
- Không đổi locale, test, bindings, Go. Không sửa hàm, hook hay store action (chỉ CSS, hằng chuỗi, prop `pb`, style inline). Đã build lại `frontend/dist`.

### Số đo (server build, 3 cỡ x sáng/tối x S3/SQL/ERD, không page error)
- Hộp tab S3/SQL cao 26.75/31/35.25px (thấp đi 3px), dải tab giữ 34/38/43.25px; ERD dải 30/34/38px.
- Viền nội dung không lọt dưới tab chọn ở DPR 1/1.25/1.5/1.75/2.
- Ảnh phóng to: đường cong không chạm, không cắt nền tab bên cạnh.
- Hành vi cỡ nhỏ và lớn (tràn tab, bàn phím, kéo thả, nút cuộn) giống trước, trừ `box-shadow` mới của phần nối.

### Đánh đổi
- Tab đầu S3/SQL vẫn không có chân trái (muốn có phải đổi lề): cạnh trái nối thẳng vào viền trái nội dung. Tab sát mép trái sau khi cuộn cũng vậy.
- ERD chân quá viền toolbar 1px (chủ ý).

## Test và kiểm tra
- `s3b-check verify --only fe`: tsc, oxlint, biome, knip, `console.*`, console sạch PASS; vitest 268 file, 6152 test PASS; coverage dòng đổi (8 file) đạt ≥ 95%.
- CẢNH BÁO "Test cũ không bị sửa": `TabDragPreview.test.tsx`, `TabScroller.test.tsx`, `TabStrip.test.tsx` (tester sửa ở vòng trước, không phải lần này).
- FAIL "File FE đổi có test": chỉ `components/tabs/tabConst.ts` thiếu file test riêng (xem "Dòng chưa có test"); không được thêm test.
- Sau sửa CSS cuối: `vitest related` 15 file, 163 test PASS; biome và build sạch.

## Dòng chưa có test
- Không test được: `components/tabs/tabConst.ts` (chỉ là hằng chuỗi CSS, đã được dùng qua test của `SortableTab`/`TabDragPreview`).
- CSS chân cong, `clip-path`, `box-shadow`, `view()`: jsdom không dựng được, chỉ kiểm bằng ảnh.

## Đã rà lại
- 8/8 file. Tự tìm và sửa: sợi viền lọt ở DPR lẻ, mẩu cong thừa và đoạn viền hở ở tab sát mép trái, thiếu `@supports` (engine cũ sẽ mất chân trái mọi tab).

## Cỡ giao diện và ảnh
- Nhỏ/vừa/lớn: xem bằng Playwright trên server build (root 14/16/18px); chưa xem tay trong app desktop.
- `sprints/sprint-22/verify/mongo_documents/out/UI-11-{s3,sql,erd}-{light,dark}-{small,medium,large}.png`, `UI-11-foot-{light,dark}.png`.

## Log đã đọc
- 059-react-frontend.md.
