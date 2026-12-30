# 56-planner: lỗi (c)–(g) người dùng báo ở ERD Rust

- Trạng thái: CẦN ĐIỀU TRA (U16, U17, U18). U14, U15 đã đủ để giao.
- Đầu vào: `investigation/bs-10.md`, log 53–55, các đoạn của `plan/erd_gpui_trial.md`, lựa chọn "Thành khối" của người dùng do bên gọi chuyển.

## Quyết định
- (c) → U14: `rounded_t(radius)` cho header, vì `overflow_hidden` của `gpui` chỉ cắt theo hình chữ nhật. Không có test tự động (phần vẽ); kiểm bằng 4 ảnh.
- (d) → U15: chạy engine riêng cho từng nhóm bảng nối nhau, bẻ tầng cao hơn trần, xếp các nhóm và lưới bảng rời thành khối. Hàm xếp là hàm thuần nên test được. Trần 2400 px và tỉ lệ 1,6 là lựa chọn của planner, chưa đo; nhóm nhỏ hơn trần giữ bố cục cũ (RG-U15-01).
- (e) → U16, (f) → U17, (g) → U18: giữ mã, ghi điều đã biết và câu hỏi, không viết bước.
- Báo lỗi lăn chuột/chuột giữa chưa có mô tả nên chưa vào plan.

## Chưa xác minh
- (e): ba nút đều được dựng trong code; nút còn thấy dùng `IconName`, hai nút mất dùng `FullIcon`. Nghi thiếu file icon, chưa kiểm.
- (f): engine đã xin `Grab`/`Grabbing` khi kéo nền nhưng người dùng không thấy bàn tay. Nghi do cách `gpui` ánh xạ con trỏ trên Windows, chưa kiểm. Kéo bảng thì engine trả `Move`, nên chắc chắn chưa đúng yêu cầu.
- (g): chưa rõ khung bị bỏ vẽ hay quá nhỏ.
- Viền răng cưa ở góc sau khi bo header (U14 bước 2 có cách xử lý).

## Ghi chú
- Planner đã đọc vài đoạn source crate (`minimap.rs`, `interaction/mod.rs`), `screen.rs` và `tests/erd_layout.rs` rộng hơn dòng báo cáo chỉ ra; các suy luận từ đó ghi ở "Chưa xác minh" và thành câu hỏi cho investigator.
- Không chạy build hay test.

## Thứ tự agent
1. `rust-tester`: test U15, ghi mốc RG-U15-01 trước khi có code.
2. `rust-ui`: U15 rồi U14.
3. `investigator` (chạy song song với 1): câu hỏi của U16, U17, U18.
4. `planner`: bổ sung bước, test, RG cho U16–U18; rồi `rust-tester`, `rust-ui`.
5. `rust-ui`: U11 8b, rồi 8c.

## Cần xử lý
- Cho `investigator`: bảng "U16, U17, U18 — CẦN ĐIỀU TRA" trong `plan/erd_gpui_trial.md`.
