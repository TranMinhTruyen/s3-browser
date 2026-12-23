# react-frontend — SP-22/mongo_documents — UI-11 — vòng 8 — 2026-12-23

- Trạng thái: ĐANG LÀM
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/062-react-frontend.md

## Cần xử lý

- Không.

## Thiết kế

- (1) Nguyên nhân chấm: tab đang chọn đã khuất hẳn ngoài mép khung cuộn nhưng chân cong (loe ra ngoài hộp tab) vẫn thò vào: chân trái ở mép phải (dưới nút ‹), chân phải ở mép trái. Sửa chỉ bằng CSS trong `chromeTab.module.css` (chung S3, SQL, ERD): chân nào bị mép khung cắt thì ẩn, đo bằng timeline `--chrome-edge` sẵn có (2 biến `--chrome-cut-left/right` cho `clip-path` của `::after`). Chuyển `foot-at-edge` từ `SortableTab.module.css` sang đó.
- (2) Một nguồn kích thước: ERD dùng cùng `p`, `TAB_HEIGHT`, `TAB_WIDTH`, góc bo `--mantine-radius-md`, cỡ chữ md, nút ActionIcon mặc định; cỡ nút đóng và căn chữ nhãn chuyển vào `chromeTab.module.css`. Bỏ `--chrome-radius`, `--erd-tab-height`. Dải tab ERD canh đáy thanh tiêu đề (khe dưới = khe bên, phần dư ở trên). Màu giữ nguyên.
- Không thêm component, prop, hook hay JS.
