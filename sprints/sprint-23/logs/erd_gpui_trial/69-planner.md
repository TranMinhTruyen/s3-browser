# 69 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi log: `68-rust-ui.md` (câu "`assets.rs` không đổi" ở U5)

## Cần xử lý
Không có.

## Quyết định
- U5: plan sai. `Cable`, `Unplug` không có trong `default-icons.txt` của `gpui-kit-assets` 1.2.0, và đã nằm trong `icon_assets!` ở `gt/src/assets.rs`. Đã sửa danh sách file của U5; code không phải làm lại.
- U6–U9: không có câu tương tự; cả bốn task đã ghi `gt/src/assets.rs` ở phần (sửa). U10 không thêm component.
- Dòng icon ở §Quy tắc chung U5–U9: thêm bước đối chiếu icon của file React với `default-icons.txt` trước khi vẽ.

## Chưa xác minh
- Tên icon cụ thể mà U6–U9 thiếu: `bs-3`, `bs-4` không liệt kê icon của các component này và planner không dò code React, nên plan không ghi tên. `rust-ui` tự xác định theo dòng icon ở §Quy tắc chung.

## File đã sửa
- `plan/erd_gpui_trial.md` (U5, §Quy tắc chung U5–U9), `plan/history.md`. Không đổi tên, chữ ký, test, RG hay phạm vi. File branch vượt trần 25 KB theo Q16 = B.
