# e2e-writer — SP-22/mongo_documents — VF-MGD-15, 16, 18 (UI-17, UI-18) — vòng 9 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/106-verifier.md
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/105-e2e-writer.md

## Cần xử lý
1. Báo cho planner: `plan/history.md` (RG-F13, dòng VF-MGD-15) vẫn ghi tab cuối "cạnh phải thẳng", "còn một tab → thẳng hai bên"; chưa có UI-17, UI-18. Spec theo yêu cầu mới của người dùng (checkpoint.md, lời giao việc).
2. react-frontend (code chưa đổi, VF-MGD-15, 16 sẽ fail tới khi sửa): `SortableTab.module.css` `.wrapper:last-child .tab[data-active]::after` vẫn cắt chân phải (UI-17); khoảng từ tab cuối tới nút + / "<" chưa nằm trong [chân − 1, chân] (UI-18).
3. Cần hỏi người dùng: ảnh kéo khi dừng ở cuối dải có chân cong bên phải không? (a) Có, giống tab cuối đang chọn (Recommended, spec đang kiểm theo lựa chọn này); (b) Không, giữ cạnh phải thẳng. Chọn (b) thì sửa kỳ vọng ở đoạn "quá cuối" của `checkDragStrip` và dòng VF-MGD-16.

## Kết quả
- VF-MGD-18: ô kiểu đăng nhập dùng `combobox`; chia mỗi theme × cỡ thành 4 test (`trang S3`, `hộp thoại, toast`, `trang SQL`, `cửa sổ ERD`), tổng 24, mỗi test tối đa 180 s, selector sai hỏng sau 30 s. Tên ảnh không đổi. Bo góc so với `RADII[size]`; nhóm `trang S3` vẫn kiểm tab đang chọn đúng giá trị này.
- Dọn dữ liệu: `afterAll` có hạn giờ riêng 120 s (xoá bucket trước); `beforeAll` xoá hồ sơ sót của lượt bị ngắt. `--global-timeout` cắt cả teardown, spec không chống được: verifier đừng đặt ngắn hơn thời gian chạy. Bucket và database thử được tạo lại ở đầu lượt.
- UI-17: tab cuối đang chọn đủ hai chân; một tab: trái thẳng, phải cong; tràn cuộn hết phải và ảnh kéo quá cuối: đủ hai chân. Tab đầu giữ thẳng trái.
- UI-18 (VF-MGD-15, cả không tràn và tràn, ở S3, SQL, ERD): khoảng từ tab cuối tới nút đứng sau trong [chân − 1,5; chân + 0,5] px, mũi chân không vượt mép khung cuộn, nút + không xê dịch khi đổi tab chọn. Việc chân không bị `clip-path` cắt thì người kiểm xem thêm ảnh zoom.
- `scenario.md`: cập nhật VF-MGD-15, 16, "Cách chạy", danh sách ảnh (`-zoom2.png` của VF-MGD-15), thêm dòng VF-MGD-18 vào bảng kết quả.
- Không đổi ngưỡng VF-MGD-07. biome, oxlint sạch (biome chỉ báo info lệch phiên bản schema có sẵn). Chưa chạy Playwright.
- Chạy lại: `--grep "VF-MGD-15 "`, `"VF-MGD-16 "`, `"VF-MGD-18 "` (spec serial, chạy chung thì một case lỗi làm bỏ qua phần sau).
