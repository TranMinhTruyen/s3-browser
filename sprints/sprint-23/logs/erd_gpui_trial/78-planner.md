# 78 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi log: `77-rust-tester.md` (U7: nghĩa của cặp số trong `pick_slot`)

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U7 | rust-ui | Viết code U7 theo plan. Hợp đồng `pick_slot`, `clamp_drag`, `TabAction` ở §Dữ liệu và chữ ký của U5–U9, mục U7. `gt/tests/gallery_u7.rs` giữ nguyên, không cần rust-tester sửa |

## Quyết định
1. Cặp số trong `pick_slot` là (mép trái, mép phải), cho cả `drag` và `rects`. Không hỏi người dùng: plan đòi đúng thuật toán `SortableTabRow.tsx:63-91`, và hàm đó đọc `left`, `right` của cả hai loại khung; người dùng không thấy khác biệt nào giữa hai cách ghi.
2. Ghi thêm vào hợp đồng những điều React ngầm định mà `rust-ui` dễ làm khác:
   - `drag` lấy sau khi kẹp, vì React kẹp ở `DndContext` để đích thả khớp vị trí đang thấy (dòng 128-134).
   - `rects` là chỗ gốc lúc bắt đầu kéo; React chỉ gọi `moveTab` khi thả (`onDragEndTab`).
   - `current` là kết quả lần gọi trước, lần đầu bằng `active` (`overIdRef`).
   - `clamp_drag` trả mép trái; tab rộng hơn dải thì giữ nguyên (dòng 131).
3. Các test `pick_slot`, `clamp_drag` trong `gallery_u7.rs` khớp hợp đồng này (đọc từng test, không chạy).

## File đã sửa
- `plan/erd_gpui_trial.md` (§Dữ liệu và chữ ký của U5–U9 mục U7, U7 bước 1), `plan/history.md`. RG và phạm vi không đổi. File branch vượt trần 25 KB theo Q16 = B.
