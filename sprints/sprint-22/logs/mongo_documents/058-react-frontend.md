# react-frontend — SP-22/mongo_documents — UI-11 — vòng 3 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/057-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- Không có lỗi phải giao lại.

## Thiết kế
- `components/tabs/chromeTab.module.css` (sửa): `::before` là phần nối, `::after` là hai chân cong nằm ngoài hộp tab. Khung cuộn nới mỗi bên đúng bán kính chân (đệm hàng + margin âm) nên không tab nào đổi chỗ; `clip-path` chỉ mở phần nới ở dải dưới tab. Vào: thêm `--chrome-spill-start` (chân trái được lấn bao xa, mặc định đủ cả chân). Vì sao: giữ chân cong mà hộp, lề, khe và chữ như vòng 2. CSS thêm khoảng 50 dòng, không thêm prop hay phần tử.
- `components/tabs/TabScroller.tsx`: `getInset` trừ đệm hàng khi tính vị trí cuộn của hai mũi tên.
- `components/tabs/TabStrip.tsx`: đặt `--chrome-spill-start` bằng `p` của Paper (trừ 0.5px làm tròn) để chân trái không xoá viền ngoài của S3/SQL. ERD không đặt.
- `components/tabs/SortableTab.module.css`: tab đầu S3/SQL bỏ chân trái, cạnh trái nối thẳng xuống viền trái của nội dung.

## Kết quả
- UI-11: đã sửa.

### File (trong `frontend/src/components/tabs/`)
- Sửa: `chromeTab.module.css`, `SortableTab.module.css`, `TabScroller.tsx`, `TabStrip.tsx`.
- Không đổi locale, test, bindings, Go. Đã build lại `frontend/dist` để đo.
- Hàm sửa: `TabScroller` `getInset` (mới), `getItemLefts`, `onClickScrollLeft`, `onClickScrollRight`.

### Số đo (server build, 3 cỡ x sáng/tối x S3/SQL/ERD, không page error)
- Khe giữa các hộp tab 4/4/5px (nhỏ/vừa/lớn), kể cả hai bên tab chọn.
- Tab chọn và tab xám trùng nhau: rộng, cao, mép trên, padding, vị trí chữ, vị trí nút đóng.
- Chân cong bán kính 7/8/9px, loe ra ngoài hộp 6/7/8px mỗi bên, đáy trùng mép nội dung, `pointer-events: none`.
- Bấm sát mép tab bên cạnh không trúng tab chọn. Điểm thử cách đáy 3px có lúc không trúng tab nào, do góc bo của tab bên cạnh (suy từ hình học).
- Đã chụp phóng to: tab đầu, giữa, cuối, sát mép trái/phải khi đã cuộn, khuất nửa lúc cuộn.
- Viền ngoài S3/SQL còn nguyên khi tab chọn sát mép trái hoặc khuất nửa (kiểm theo điểm ảnh, cỡ nhỏ và lớn).
- Hành vi cỡ nhỏ và lớn (SQL, ERD): tràn tab, Home, mũi tên bàn phím, kéo thả, nút cuộn tới hai đầu, không cuộn dọc. Chạy trước lần thêm `--chrome-spill-start`.

### Đánh đổi
- Tab đầu S3/SQL chỉ có chân phải: viền trái nội dung nằm đúng mép trái tab. Muốn đủ hai chân thì phải thụt cả dải tab khoảng 8px (đổi vị trí tab). ERD đủ hai chân.
- S3/SQL, tab chọn nằm sát mép trái sau khi cuộn: chân trái ngắn hơn, dừng ở viền ngoài.
- Tab chọn bị cuộn khuất nửa: phần nối thò thêm tối đa một bán kính (7-9px, cao 5-6px) quá mép cắt thân tab.
- Đóng tab đang chọn: trong lúc chạy hiệu ứng thoát, phần nối và chân có thể bị cắt (không đo lại vòng này).

### Test và kiểm tra
- `vitest run src/test/components/tabs src/test/pages/erd`: 568/568 PASS. `vitest related` (4 file đổi): 225/225 PASS.
- Coverage: `TabScroller.tsx` dòng 100%, nhánh 96.82%; `TabStrip.tsx` dòng 100%, nhánh 95.83% (nhánh hụt là guard có từ trước).
- `tsc`: 0 lỗi; `biome check`: sạch; `s3b-check verify --only fe --skip-tests`: ĐẠT. Cảnh báo "Test cũ không bị sửa" (`TabDragPreview`, `TabScroller`, `TabStrip`) là phần sửa của tester ở các vòng trước, tôi không đụng file test.

### Dòng chưa có test
- `TabScroller` khi đệm hàng khác 0 (jsdom trả 0).
- CSS chân cong, `clip-path`, `--chrome-spill-start`, luật bỏ chân trái ở tab đầu.

### Đã rà lại
- 4/4 file đổi. Tự tìm và sửa: chân trái và phần nối đè viền ngoài của S3/SQL khi tab chọn sát mép hoặc khuất nửa (thêm `--chrome-spill-start`).

### Cỡ giao diện
- Nhỏ, vừa, lớn đã đo trên server build (root 14/16/18px) và xem ảnh đại diện. Chưa xem tay trong app desktop.

### Ảnh
- `sprints/sprint-22/verify/mongo_documents/out/UI-11-{s3,sql,erd}-{light,dark}-{small,medium,large}.png` (18 ảnh, chụp lại).

### Log đã đọc
- sprints/sprint-22/logs/mongo_documents/055-react-frontend.md
- sprints/sprint-22/logs/mongo_documents/057-react-frontend.md
