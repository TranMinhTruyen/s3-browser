# planner — SP-22/mongo_documents — UI-16 — vòng 1 — 2026-12-24
- Trạng thái: CẦN ĐIỀU TRA (kèm poll Q41, Q42)
- Phản hồi log: không có (yêu cầu mới của người dùng)
- Tiếp tục từ: không có

## Cần xử lý
- orchestrator: hỏi người dùng Q41, Q42 và giao investigator Đ5–Đ9 (chỉ đọc mã, chạy song song được), rồi gọi lại planner kèm câu trả lời và báo cáo.
- Chưa sửa `plan.md`, `plan/mongo_documents.md`, `plan/history.md`: chưa có báo cáo nào liệt kê góc bo nên chưa viết được task F16. Bảng VF giữ nguyên cho verifier đang chạy.

## Cần điều tra bổ sung
Phạm vi: `frontend/src/`, gồm cửa sổ chính, Settings, ERD. Cần cho F16 trở đi, `RG`, "Test cũ được phép sửa".
- Đ5: nơi định nghĩa bo góc. Giá trị mọi `--ds-radius-*`, `--mantine-radius-*` ở `common/theme/design.css`, `defaultRadius` và `defaultProps` ở `appTheme.ts`; với từng token, ai đang dùng. Ghi rõ góc trên của tab đang chọn lấy từ token nào.
- Đ6: mọi chỗ đặt bo góc: `border-radius` (cả dạng từng góc) trong CSS module và `style.css`; prop `radius`, `borderRadius` inline; `rx`/`ry`, `roundRect` ở sơ đồ ERD. Mỗi dòng: `file:line`, phần tử người dùng thấy, giá trị, kích thước hộp, nhóm (chữ nhật / tròn / viên thuốc / cố ý vuông, kèm lý do vuông).
- Đ7: component Mantine và thư viện ngoài dùng bo góc mặc định, không đặt gì trong app: nút, ô nhập, checkbox, badge, menu, dropdown, tooltip, popover, modal, drawer, bảng, `Paper`, thanh tiến độ, lịch, `SegmentedControl`, toast, khung gợi ý và tìm kiếm của CodeMirror. Ghi token mà mỗi loại lấy và chiều cao thật ở cỡ nhỏ/vừa/lớn.
- Đ8: chỗ dễ hỏng khi bo lớn hơn: hộp có `overflow: hidden`, hộp lồng nhau, nhóm nút hay ô ghép liền cạnh, hàng ảo của danh sách và lưới, vạch màu của thẻ profile (`.card::before`), khung nội dung nối với tab (`chromeTab.module.css`), viền cửa sổ app.
- Đ9: test đang khoá bo góc (vitest và spec trong `sprints/sprint-22/verify/`): `file:line`, mong đợi hiện tại.

## Cần hỏi người dùng
### Poll 1
1. Q41 — header: `Nút viên thuốc`
   - Câu hỏi: Các nút Huỷ, Lưu, Xoá trong hộp thoại và trong Settings đang có dạng viên thuốc (hai đầu tròn hẳn), ô tìm kiếm cũng được làm theo dạng này. Bạn đã chọn đổi mọi nút và ô nhập theo góc tab, nhưng giữ hình viên thuốc. Vậy các nút và ô tìm kiếm này nên thế nào?
   - Đổi theo góc tab (Recommended): mọi nút và ô nhập trong app cùng một góc bo; chỉ nhãn nhỏ, chấm trạng thái, công tắc còn tròn hẳn.
   - Giữ viên thuốc: nút trong hộp thoại, Settings và ô tìm kiếm như hiện nay; nút trên thanh công cụ và ô nhập khác theo góc tab, nên app vẫn có hai kiểu nút.
2. Q42 — header: `Ô nhỏ`
   - Câu hỏi: Góc bo của tab là 11px ở cỡ giao diện vừa. Với ô rất nhỏ (cao khoảng 22px trở xuống, ví dụ ô đánh dấu), góc này làm ô thành hình tròn, ô đánh dấu trông như nút chọn một. Bạn muốn các ô nhỏ đó thế nào?
   - Bo nhỏ theo tỉ lệ (Recommended): góc bằng khoảng 1/3 chiều cao ô, đúng tỉ lệ góc của tab (11px trên 34px), nên vẫn nhận ra là hình vuông.
   - Giữ như hiện nay: không đụng tới các ô nhỏ.
   - Đúng 11px như tab: cùng một con số, nhưng ô nhỏ thành hình tròn.

## Kết quả
- Góc chuẩn đã biết (đo ở log 063): 9.625 / 11 / 12.375 px ở cỡ nhỏ / vừa / lớn, tức 0.6875rem; tab dùng `--mantine-radius-md`. Tab cao 30 / 34 / 38 px.
- Mâu thuẫn dẫn tới Q41: `.ds-pill` (`design.css:332-334`) là kiểu chốt cho nút trong modal và Settings (`plan.md` §4, `frontend-ui.md:24`); `SearchInput` đặt `radius="xl"` (`plan/design_base.md:111`). Chọn "Đổi theo góc tab" thì hai chỗ quy ước này cần người dùng cho sửa (đưa vào `plan.md` §8).
- Trùng với branch `layout_audit`: branch đó chỉ đo tràn, cắt và chồng chữ, không đo góc bo. Nó sẽ rà lại mọi màn sau khi UI-16 xong, nên không cần chuyển việc nào sang; chữ sát góc bo mới là điểm cần thêm vào phần đo của nó.
- Dung lượng: `plan.md` 11.590 byte, `plan/mongo_documents.md` 25.371 byte. Lần sau, khi verifier 094 xong, chuyển F14, F15 đã đạt sang `plan/history.md` rồi mới thêm F16.
