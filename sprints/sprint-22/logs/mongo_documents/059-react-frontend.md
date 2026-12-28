# react-frontend — SP-22/mongo_documents — UI-11 — vòng 4 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/058-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- Không có lỗi phải giao lại.

## Thiết kế
- `chromeTab.module.css`: `--chrome-foot` = `var(--ds-tab-gap)` (trước 0.5rem), phần loe còn 3/3/4px, nằm gọn trong khe. Bỏ `--chrome-spill-start` ở `TabStrip`. Giữ phần nới khung cuộn vì bỏ thì tab đầu và cuối bị cắt chân. Không thêm phần tử hay prop.
- Khác dự kiến:
  - ERD `--chrome-join` thêm 1px: viền cùng màu nền nên đầu đường cong để lại bậc 1px.
  - `clip-path` chừa thêm 1px phía trên (`--chrome-clip`): viền bên của tab chọn ở vị trí lẻ px bị cắt mất nửa (có từ `clip-path` của 058).
  - Mép ngoài của phần nới lùi 1px: tab khuất nửa đè đứt viền trái S3/SQL. Thay cho `--chrome-spill-start` vừa bỏ.
  - Chỉnh điểm dừng gradient để nét cong dày bằng viền thẳng 1px.

## Kết quả
- UI-11: đã sửa. Nguyên nhân ô bầu: chân cong 7/8/9px loe 6-8px, rộng hơn khe 4/4/5px nên cắt góc bo của tab bên cạnh.

### File
- Sửa: `frontend/src/components/tabs/chromeTab.module.css`, `frontend/src/components/tabs/TabStrip.tsx`, `frontend/src/pages/erd/ErdApp.module.css`.
- Không đổi locale, test, bindings, Go. Không sửa hàm hay store action; `TabStrip` chỉ đổi style inline. Đã build lại `frontend/dist`.

### Số đo (server build, 3 cỡ x sáng/tối x S3/SQL/ERD, không page error)
- Bán kính chân 4/4/5px, loe ngoài hộp 3/3/4px, khe giữa các hộp 4/4/5px.
- Tab chọn và tab xám trùng rộng, cao, mép trên, padding, vị trí chữ, vị trí nút đóng. Margin giữ như trước.
- Đáy chân trùng mép nội dung (ERD quá 1px, chủ ý), `pointer-events: none`.
- Ảnh phóng to (tab giữa, đầu, cuối): một nét cong mảnh nằm dưới góc bo của tab bên cạnh, không chồng, không phình.
- Đã xem tab cuối, sát mép trái sau khi cuộn, khuất nửa (cỡ nhỏ và lớn, SQL và ERD); viền trái S3/SQL liền.
- Hành vi cỡ nhỏ (SQL, ERD): tràn tab, Home, mũi tên bàn phím, kéo thả, nút cuộn tới hai đầu, không cuộn dọc. Chạy trước lần lùi 1px mép ngoài.

### Đánh đổi
- Tab đầu S3/SQL chỉ có chân phải: cạnh trái nối thẳng xuống viền trái nội dung (như 058).
- S3/SQL, tab không phải tab đầu nằm sát mép trái sau khi cuộn: chân trái ngắn (3-4px), dừng ở viền ngoài.
- Tab chọn bị cuộn khuất nửa: phần nối thò tối đa 3/3/4px quá mép cắt thân tab, chỉ ở dải dưới tab.
- Ở tỉ lệ màn hình 125/150/175% còn có thể thấy vệt rất mờ của viền trên nội dung dưới tab chọn (1 điểm ảnh thiết bị, có từ các vòng trước). Muốn hết phải đổi margin/padding mà test đang assert, chưa sửa.

### Test và kiểm tra
- `vitest run`: 6152/6152 PASS, không dòng Warning. `vitest run src/test/components/tabs src/test/pages/erd`: 568/568 PASS. `vitest related` (3 file đổi): 199/199 PASS.
- Coverage: `TabScroller.tsx` dòng 100%, nhánh 96.82%; `TabStrip.tsx` dòng 100%, nhánh 95.83%.
- `biome check`: sạch. `s3b-check verify --only fe --skip-tests`: ĐẠT (tsc, oxlint, biome, knip PASS). Cảnh báo "Test cũ không bị sửa" (`TabDragPreview`, `TabScroller`, `TabStrip`) là phần của tester ở các vòng trước.

### Dòng chưa có test
- CSS chân cong, `clip-path`, `--chrome-clip`, `--chrome-join` của ERD.
- `TabScroller` khi đệm hàng khác 0 (jsdom trả 0).

### Đã rà lại
- 3/3 file đổi. Tự tìm và sửa: bậc 1px ở ERD, viền tab chọn bị cắt nửa, viền trái S3/SQL bị đứt khi tab khuất nửa.

### Cỡ giao diện
- Nhỏ, vừa, lớn đã đo trên server build (root 14/16/18px) và xem ảnh. Chưa xem tay trong app desktop.

### Ảnh (`sprints/sprint-22/verify/mongo_documents/out/`)
- `UI-11-{s3,sql,erd}-{light,dark}-{small,medium,large}.png` (18 ảnh, chụp lại).
- `UI-11-foot-{light,dark}.png`: phóng to chân tab; cột là giữa-trái, giữa-phải, đầu-trái, cuối-phải; hàng là S3/SQL/ERD theo 3 cỡ.

### Log đã đọc
- sprints/sprint-22/logs/mongo_documents/057-react-frontend.md
- sprints/sprint-22/logs/mongo_documents/058-react-frontend.md
