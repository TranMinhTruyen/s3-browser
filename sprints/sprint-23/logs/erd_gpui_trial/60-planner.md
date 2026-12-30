# 60-planner: bước, test, RG cho U16, U17, U18

- Trạng thái: SẴN SÀNG.
- Đầu vào: `investigation/bs-11.md` (log 58); lựa chọn "bàn tay ngón trỏ" cho U17 do bên gọi chuyển; các đoạn liên quan của `plan/erd_gpui_trial.md`.

## Quyết định
- U16: ghép 4 icon thiếu (`ZoomIn`, `ZoomOut`, `Table2`, `Spline`) với bộ `Assets` bằng `icon_assets!`, đặt trong lib để test được. Không dùng `AllAssets` vì tài liệu crate ghi exe tăng khoảng 1 MiB. Không đổi sang `Plus`/`Minus` vì không sửa được hai icon thanh bên.
- U17: hàm thuần `hand_cursor` chọn `PointingHand` khi kit xin bàn tay mở hoặc nắm và phần đang rê hay giữ là nền hoặc bảng. Phải xét phần, không chỉ xét con trỏ của kit, vì lúc nghỉ kit xin cùng một con trỏ trên cạnh và cổng, mà người dùng muốn giữ hai chỗ đó. Đặt bằng `set_cursor_style` trên hitbox không chặn chuột, không dùng `set_window_cursor_style` vì nó đè cả nút zoom.
- U17, minimap: người dùng không nói tới, giữ như hiện tại.
- U18: kit không bỏ khung mà vẽ còn 2×2 px. Bản thử vẽ thêm khung khi khung của kit nhỏ hơn 16×10 px. 16×10 là lựa chọn của planner, chưa đo; hình ở 8 ảnh của bước 4 là chỗ kiểm.
- Test của U16–U18 chỉ viết sau khi U14, U15 xong, để test chưa biên dịch được không làm hỏng `cargo test` của lượt đang chạy.

## Chưa xác minh (plan có điều kiện dừng cho từng ý)
- U16: `AssetSource` lấy qua `gpui_kit` suy từ `pub use ::gpui::*`, chưa biên dịch.
- U17: lớp mới thắng con trỏ của canvas, kể cả lúc canvas đang giữ chuột, và không chặn cuộn, rê: suy từ source.
- U18: lớp vẽ lưới chạy trước minimap trong cùng khung hình: suy luận của `bs-11`.
- U18: độ tương phản của khung accent trên thẻ bảng của minimap.

## Ghi chú
- Planner đã đọc và grep source crate (`gpui-kit-assets`, `jellyflow`, `jellyflow-gpui-kit`, `gpui`) và vài file `src/`, `tests/` của bản thử rộng hơn dòng báo cáo chỉ ra, vượt giới hạn "không điều tra code" của vai trò.
- Không chạy build hay test. Không đổi nội dung U14, U15.
- File branch vượt trần 25 KB, được phép theo Q16.

## Thứ tự agent
1. `rust-ui`: xong U15, U14 (đang chạy).
2. `rust-tester`: test U16, U17, U18 (`tests/assets.rs` mới; thêm vào `tests/erd_pointer.rs`, `tests/erd_canvas.rs`).
3. `rust-ui`: U16 → U17 → U18.
4. `rust-ui`: U11 8b, rồi 8c.

## Cần xử lý
- Không có.
