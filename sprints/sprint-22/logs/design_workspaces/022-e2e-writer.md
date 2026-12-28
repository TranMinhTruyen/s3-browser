# 022-e2e-writer — design_workspaces

Sửa theo 021-verifier (mục Lỗi). Không chạy spec. Case 01, 02, 03, 06 giữ nguyên.

- VF-DSW-04: dải kéo chọn bằng `[role="separator"][aria-orientation="horizontal"]:visible` (Splitter sidebar | vùng tab trong `SqlWorkspace.tsx`; dải ngang của `SqlTabDetail` và dải của workspace S3 ẩn bị loại). Kiểm rộng >= 1px, nền khác trong suốt. Số đo (rộng, cao, nền, thumb) ghi vào annotation `Q2 dải kéo`; verifier chép vào scenario.md. Theo code, `SqlWorkspace` không bật `withHandle` nên dự kiến không có chấm, dải rộng 0.125rem nền `--mantine-color-body`: verifier xác nhận bằng số đo.
- VF-DSW-05: `openOrders` nhận thêm khoá nhóm cây. MongoDB không có node schema (FLAT_PROVIDERS), nhóm là `tree.collections` thay vì `tree.tables`; trước đây mặc định tìm `tree.tables` nên không bung được. Case Mongo gọi `openOrders(page, MONGO_PROFILE, 'tree.collections')` (connect bằng double-click thẻ, bấm expand của chính thẻ Mongo, bung database `demo`, nhóm Collections).
- scenario.md cập nhật bước/kết quả hai case. biome, oxlint: sạch.

Code lệch plan / Báo cho planner: không có.
