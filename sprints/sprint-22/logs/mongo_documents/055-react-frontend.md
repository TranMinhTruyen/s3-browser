# react-frontend — SP-22/mongo_documents — UI-11 — vòng 1 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/053-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- Không có lỗi phải giao lại.
- `react-tester` (tuỳ chọn): `TabDragPreview.tsx` chưa có test (chỉ đổi style).
- Người điều phối nên biết các đánh đổi ở "Đánh đổi" bên dưới.

## Thiết kế
- `components/tabs/chromeTab.module.css` (thêm): hình tab đang chọn dùng chung. Vào: `--chrome-bg`, `--chrome-line`, `--chrome-join` do nơi dùng đặt; ra: thân tab liền nội dung và hai chân cong nằm trong hộp tab. Vì sao: hai dải tab (S3/SQL, ERD) dùng chung một hình; vẽ bằng `::before`/`::after` nên không đổi kích thước, khe tab của UI-10; không thêm phần tử hay prop. Khoảng +85 dòng CSS, khoảng 15 dòng TSX.
- Chân cong nằm trong hộp tab (không loe ra ngoài hộp): khung cuộn không cắt được, tab đầu/cuối không cần ca đặc biệt. Đổi lại thân tab đang chọn hẹp hơn viên xám nên lề trái tab tăng lên 0.875rem.
- Viền focus của tab đang chọn là `outline` thu vào trong thân (không chạy dọc qua chân cong).

## Kết quả
### File (trong `frontend/src/`)
- Mới: `components/tabs/chromeTab.module.css`.
- Sửa: `components/tabs/SortableTab.module.css`, `SortableTab.tsx`, `TabStrip.tsx`, `TabDragPreview.tsx`, `pages/erd/ErdApp.module.css`, `pages/erd/components/ErdTabs.tsx`.
- Không đổi locale, test, bindings, Go. Đã build lại `frontend/dist` để đo.

### Giao diện
- Tab đang chọn: nền trùng nội dung (S3/SQL: nền panel; ERD: `--ds-chrome` của thanh công cụ), góc trên bo, chân cong, không viền đáy, chữ và nút đóng màu `--ds-accent`.
- Tab không chọn: ERD `--ds-nav-active` (#333336) trên nền đen; S3/SQL `--ds-fill` + viền `--ds-hairline` (sáng #f0f0f0, tối #333336). Có hover và focus bàn phím.

### Số đo (server build, 3 cỡ x sáng/tối x S3/SQL/ERD, không page error)
- Tương phản chữ: tab chọn 4.94–5.57, tab không chọn 12.59–14.77.
- Đáy chân cong trùng đáy thân và đáy vùng cần phủ (S3/SQL: đè đúng viền trên 1px của panel; ERD: đúng đáy thanh tiêu đề).
- Khe tab 4/4/5px; tâm nút `‹ › +` lệch tâm tab 0; chữ tab chọn và không chọn cùng hàng; khung cuộn không cuộn dọc; mép trái khung cuộn không đổi khi thêm, chọn, cuộn.
- Tab tràn: chọn tab cuối, `Home`, mũi tên thì tab active hiện trọn; nút `‹ ›` cuộn tới hai đầu được; kéo thả tab SQL đổi vị trí được (ERD vốn không kéo thả).

### Đánh đổi
- Khe nhìn thấy quanh tab đang chọn rộng hơn khe giữa hai viên xám (chân cong chiếm 4/5/6px mỗi bên); khe giữa các hộp tab vẫn đều.
- Lề trái tab tăng (S3/SQL 0.5rem thành 0.875rem, ERD 0.75rem thành 0.875rem) nên chỗ cho tên tab S3/SQL hẹp đi 0.375rem; lề phải giữ như trước.
- ERD giao diện tối: viên chưa chọn (#333336) sáng hơn tab đang chọn (#252527), theo màu đã chốt; tab chọn phân biệt bằng hình liền khối và chữ xanh.
- ERD: vài px ngay dưới viên chưa chọn thuộc khung cuộn nên không còn kéo cửa sổ được ở đó.
- Đóng tab đang chọn: trong 150ms hiệu ứng thoát, chân cong bị cắt.

### Kiểu tab khác trong app (không đổi)
- `pages/sql/components/sqlResult/SqlResultPanel.tsx:186` (tab kết quả/thông báo).
- `pages/sql/components/tableStructure/TableStructureDetail.tsx:126` (tab dữ liệu/cột/... của bảng).

### Test và kiểm tra
- `vitest related` 182/182 PASS; `vitest run src/test/components/tabs src/test/pages/erd` 551/551 PASS; chạy kèm `pages/sql`, `pages/s3` 4222/4222 PASS.
- Coverage: `TabStrip.tsx`, `ErdTabs.tsx` đạt ngưỡng; `SortableTab.tsx` 100% dòng, nhánh 86.95% (dòng 67–76, 95 là nhánh cũ, không đổi); `TabDragPreview.tsx` 0% (chưa có test từ trước). Lệnh coverage gộp báo FAIL ngưỡng nhánh 90.9% vì hai file này.
- `tsc`: 0 lỗi; `biome check`: sạch; `s3b-check verify --only fe --skip-tests`: ĐẠT (tsc, oxlint, biome, knip, console, file đổi có test). Ghi chú của tool "TabScroller.test.tsx sửa/xoá 11 dòng cũ" là của vòng tester trước, vòng này không đụng test.

### Đã rà lại
- 7/7 file đổi (đọc `git diff`, đọc lại file mới). Tự tìm và sửa: chữ tab đang chọn sát mép thân (tăng lề trái, giảm bán kính chân); viền focus vẽ dạng `inset` tạo vạch ngang đáy (đổi sang `outline` thu vào).

### Cỡ giao diện
- Nhỏ, vừa, lớn đã đo và xem ảnh trên server build (root 14/16/18px). Chưa xem tay trong app desktop.

### Ảnh
- `sprints/sprint-22/verify/mongo_documents/out/UI-11-{s3,sql,erd}-{light,dark}-{small,medium,large}.png` (18 ảnh, rộng 1280px, DPR 2).

### Log đã đọc
- sprints/sprint-22/logs/mongo_documents/053-react-frontend.md
