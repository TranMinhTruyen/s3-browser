# 128 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi log: 127, và người dùng báo "vẫn chưa nằm giữa" kèm ảnh

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | Case U9 b7 (sửa ba case `u9_b7_*` trong `gallery_u9.rs`), U9 b7m (hai dòng `OPENS` trong `gallery_u5.rs`), RG-U9-01, RG-U9-02 |
| 2 | rust-ui | U9 bước 7 (a–h). XONG chỉ khi có bảng 36 số đo khoảng hở đạt điều kiện 7g |
| 3 | người dùng | Xem lại dòng thêm trường và khung sửa trên exe build ở việc 2. Trước việc 2 cần đóng cửa sổ gallery đang mở, nếu không thì không build đè được exe |
| 4 | verifier, rồi reviewer | §Thứ tự chạy mục 6 |

## Quyết định
- Đo điểm ảnh trên ảnh người dùng gửi (medium, 100%); khoảng giữa hai đường kẻ là 31 px:

  | Phần tử | Cao | Hở trên | Hở dưới |
  |---|---|---|---|
  | ô chọn kiểu | 30 | 1 | 0 |
  | ô tên, ô giá trị | 28 | 2 | 1 |
  | nút ✓, ✗ | 18 | 7 | 6 |

- Nguyên nhân: hàng 32 px chỉ có viền dưới, đường kẻ trên là viền của hàng trước. Phần trong hàng là 31 px, số lẻ, nên phần tử cao chẵn không chia đều được; `padding_top` 1 px (chép từ React) đẩy thêm xuống dưới. Bước 7 bản đầu do tôi viết theo số của React nên sai yêu cầu này.
- Sửa: hàng 33 px (32 + viền), bỏ `padding_top`, mọi chiều cao là số chẵn, ô chọn cao bằng ô nhập (28). Hở mong đợi ở medium: ô 2/2, khung sửa 4/4, nút 7/7.
- Không hỏi lại người dùng: yêu cầu đã rõ. Cái giá là hàng của cây cao hơn React 1 px, ghi vào `REPORT.md`.
- Gallery chưa mở sẵn được form thêm và khung sửa nên thêm `--open mongo_add`, `mongo_edit` và `gallery.ps1 -MongoRow`.

## Chưa xác minh
- React dùng cùng công thức CSS nên nhiều khả năng cũng lệch 1 px; chưa đo, ngoài phạm vi branch này.
- Khoảng hở mong đợi là số tính ra; tôi chưa build hay chạy gallery.

## File đã sửa
- `plan/erd_gpui_trial.md`: §Thứ tự chạy mục 5d, §Dòng lệnh, §Dữ liệu và chữ ký của U9, U9 bước 7, test, tiêu chí, case U9 b7, U9 b7m, RG-U9-01, RG-U9-02, test được phép sửa, checklist verifier.
- `plan/history.md`: một dòng. `plan.md` không đổi.
