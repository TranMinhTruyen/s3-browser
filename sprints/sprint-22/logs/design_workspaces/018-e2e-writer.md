# 018 e2e-writer — design_workspaces (sửa theo 016-verifier)
Trạng thái: XONG (biome, oxlint sạch; chưa chạy spec)

- 01: vạch trái là phần tử con `.stripe` (span, nền `--profile-color`), không phải border: đo backgroundColor của `[class*="stripe"]` trong thẻ.
- 02: nút Close khớp banner và tabpanel; giới hạn vào tổ tiên gần nhất của tiêu đề drawer (drawer là Box, không role dialog).
- 03: UploadPickerModal chỉ có nút chọn file gọi `PickFiles` (hộp thoại hệ thống), không có input[type=file]. Spec ghi file thật vào `out/`, lấy `data-tab-id` từ `[data-drop-kind="picker"]` rồi phát `uploader:picker-files-dropped` qua `_wails.dispatchWailsEvent` (cách VF-DSB-08 đã dùng). Giả định: Playwright và ứng dụng cùng host.
- 04, 05: `openOrders` thêm bước bung `[data-schema="public"]`; chỉ bung node chưa mở (kiểm `chevronOpen`) để không đóng lại node đã mở.
- 06: ô tìm là input type=search (role searchbox, nên `getByRole('textbox')` không khớp): dùng placeholder `search.placeholderBucket`, rồi bấm nút `tooltip.search`.
- scenario.md: sửa bước VF-DSW-03.

Code lệch plan: không có. Báo cho planner: không có.
