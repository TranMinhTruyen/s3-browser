# 130 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi log: 129 (Việc 2, Q1), và người dùng báo kéo tab đầu tiên là lỗi

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | RG-U7-02 trong `gallery_tabs.rs`: thêm case, không sửa case cũ; phải pass trên code hiện tại |
| 2 | rust-ui | Một lượt: U7 6a–6d (script và bảng mốc "đỏ" trên exe chưa sửa) trước tiên, rồi U7 6e–6f cùng U9 bước 7, build một lần, đo U7 6g và U9 7g |
| 3 | người dùng | Đóng cửa sổ gallery đang mở trước việc 2, nếu không thì không build đè được exe. Sau việc 2 thử lại theo U7 6h |
| 4 | verifier, rồi reviewer | §Thứ tự chạy mục 6 |

## Quyết định
- Nguyên nhân: `tab_drag_preview.rs:11` chỉ vẽ chân trái khi `x >= foot`. Tab đầu đứng ở x = 0 nên vừa vào trạng thái kéo là mất chân. Tab đứng yên dùng `has_left_foot`, có tính tab cố định đứng trước (`tab_frame.rs:449`).
- Sửa: `tab_row` tính chân của hình đang kéo bằng chính `has_left_foot` rồi truyền vào `tab_drag_preview` qua tham số `left_foot`. Khác React ở điểm này, ghi vào `COMPONENTS.md`.
- Không poll: người dùng đã coi là lỗi, chỉ còn một cách đáp ứng.
- Không thêm `preview_left_foot` như log 129 đề xuất: hàm đó chỉ bọc lại `has_left_foot`, test xanh vẫn không bắt được chỗ vẽ quên gọi. Bằng chứng đỏ rồi xanh là số đo điểm ảnh trước và sau khi sửa.
- Chụp trạng thái đang kéo: gửi chuột giả tới cửa sổ bằng `PostMessage`, không dời con trỏ thật; không thêm móc thử vào component.

## Chưa xác minh
- `PostMessage` đã dùng được trong `measure-ram.ps1`, nhưng chưa thử kéo tab trên gallery. Không vào được trạng thái kéo → script báo lỗi, `rust-ui` dừng và trả lại planner.
- Planner không build, không chạy test hay gallery.

## File đã sửa
- `plan/erd_gpui_trial.md`: §Thứ tự chạy mục 5d, chữ ký `tab_drag_preview`, U7 (bước 5, bước 6 mới, hành vi cũ, test, tiêu chí xong), RG-U7-02 (mới), checklist verifier.
- `plan.md`: rút gọn ô RG của branch.
- `plan/history.md`: một dòng.
