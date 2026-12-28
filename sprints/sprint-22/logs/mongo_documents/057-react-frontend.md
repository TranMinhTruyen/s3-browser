# react-frontend — SP-22/mongo_documents — UI-11 — vòng 2 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/055-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- Không có lỗi phải giao lại.

## Thiết kế
- `components/tabs/chromeTab.module.css` (sửa): bỏ `::before` và hai chân cong; tab đang chọn giữ nguyên hộp của nó (nền, viền trên/trái/phải, góc dưới vuông), một `::after` nối xuống `--chrome-join`. Vào: `--chrome-bg`, `--chrome-line`, `--chrome-join` như cũ. Vì sao: người dùng muốn tab chọn chỉ khác ở phần đáy nối liền. CSS giảm khoảng 40 dòng, không thêm prop hay phần tử.
- `SortableTab.tsx`, `TabDragPreview.tsx`: padding về `p="0.5rem"` như trước UI-11.
- `pages/erd/ErdApp.module.css`: viền trong suốt 1px, padding trừ bù 1px nên chữ đúng chỗ trước UI-11.

## Kết quả
### File (trong `frontend/src/`)
- Sửa: `components/tabs/chromeTab.module.css`, `components/tabs/SortableTab.tsx`, `components/tabs/TabDragPreview.tsx`, `pages/erd/ErdApp.module.css`.
- Không đổi locale, test, bindings, Go. Đã build lại `frontend/dist` để đo.

### Số đo (server build, 3 cỡ x sáng/tối x S3/SQL/ERD, không page error)
- Tab chọn và tab xám trùng nhau: rộng, cao, mép trên, padding, vị trí chữ, vị trí nút đóng, bo góc trên. Góc dưới tab chọn là 0.
- Khe hai bên tab chọn bằng khe giữa hai tab xám: 4/4/5px (nhỏ/vừa/lớn), kể cả khi tab đầu đang chọn.
- Phần nối rộng đúng bằng tab (không loe), đáy trùng đáy vùng cần phủ (ERD: đáy thanh tiêu đề; S3/SQL: viền trên 1px của panel).
- Rộng x cao tab: S3/SQL 175x29.75, 200x34, 225x38.25; ERD 154x28, rộng 176 và 198 ở cỡ vừa, lớn.

### Đánh đổi
- Góc trên trái của nội dung S3/SQL vẫn vuông (kể cả khi tab đầu không được chọn) để cạnh trái tab đầu nối thẳng.
- Ảnh kéo thả vẫn là viên rời (nền nội dung, chữ xanh, viền mảnh, bo đủ 4 góc) vì lúc kéo không có gì để nối.
- ERD giao diện tối: tab xám (#333336) sáng hơn tab chọn (#252527), theo màu đã chốt.
- Đóng tab đang chọn: trong lúc chạy hiệu ứng thoát, phần nối bị cắt (đã thấy ở vòng 1, vòng này không đo lại).

### Test và kiểm tra
- `vitest run src/test/components/tabs src/test/pages/erd`: 568/568 PASS. `vitest related`: 199/199 PASS.
- Lần chạy đầu có 3 test đỏ mong đợi thiết kế vòng 1 (`SortableTab`, `ErdTabs`: nền tab chọn `transparent`; `TabDragPreview`: lề 0.875rem); `react-tester` đã cập nhật song song, không còn test đỏ.
- Coverage `SortableTab.tsx`, `TabDragPreview.tsx`: dòng 100%, nhánh 100%.
- `tsc`: 0 lỗi; `biome check`: sạch; `s3b-check verify --only fe --skip-tests`: ĐẠT. Cảnh báo "Test cũ không bị sửa" (`TabDragPreview`, `TabScroller`, `TabStrip`) là phần sửa của tester, tôi không đụng file test.

### Đã rà lại
- 4/4 file đổi (đọc `git diff`, đọc lại file CSS mới). Tự tìm và sửa: `chromeTab.module.css` dùng `background` đổi sang `background-color` (cùng kết quả trên trình duyệt, helper test đọc được).

### Cỡ giao diện
- Nhỏ, vừa, lớn đã đo trên server build (root 14/16/18px) và xem ảnh đại diện. Chưa xem tay trong app desktop.

### Ảnh
- `sprints/sprint-22/verify/mongo_documents/out/UI-11-{s3,sql,erd}-{light,dark}-{small,medium,large}.png` (18 ảnh, chụp lại).

### Log đã đọc
- sprints/sprint-22/logs/mongo_documents/055-react-frontend.md
- sprints/sprint-22/logs/mongo_documents/053-react-frontend.md
