# 001 react-tester (đỏ) — design_workspaces
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Đã làm
- Tạo `frontend/src/test/components/display/EmptyState.test.tsx` (F1: empty mặc định, error có icon `TriangleAlert` + màu lỗi, `kind="empty"`). Đỏ: chưa có component.
- Sửa `test/pages/s3/navbar/ConnectionProfileItem.test.tsx` và `test/pages/sql/navbar/DbProfileItem.test.tsx` (được phép theo plan): thay case màu tô cả thẻ bằng case `--profile-color` (có màu / rỗng / thiếu → `DEFAULT_PROFILE_COLOR`) và thẻ trung tính, chữ theo token (F2). Đỏ: 9 case.
- RG-F2-01, RG-F2-02, RG-F3-01, RG-F3-02, RG-F4-01, RG-F5-01: dùng test sẵn có (ConnectionProfiles, DbProfiles, DbTreeRow, Bucket/ObjectListView, TransferPanel, DataGrid, MongoGrid, MongoTree, SqlTabDetail, SqlResultPanel, FindReplacePanel). Chạy hẹp: PASS (1651 pass).
- Chưa sửa `DbTreeRow.test.tsx` (KIND_ICON), `sqlEditorTheme.test.ts`, `tintedColor.test.ts`: plan cho phép sửa nhưng không có hành vi mới để đỏ; để react-frontend/bổ sung xử lý.

## Kết quả
- 9 test mới FAIL + file EmptyState FAIL (import chưa có); phần còn lại PASS. biome sạch.

## Lỗi cho react-frontend
- Giả định vị trí: `--profile-color` đặt inline trên Card root (phần tử `.mantine-Card-root`, có `data-profile-key`).

RT-1 XONG
