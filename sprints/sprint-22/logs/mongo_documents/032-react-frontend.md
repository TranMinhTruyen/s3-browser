# react-frontend — SP-22/mongo_documents — F8 — vòng 1 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/031-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- `docs/conventions/frontend-ui.md` dòng 23-24 (một màu nhấn, Huỷ `outline` không đỏ, nút thanh công cụ variant `light`, nút icon khác `ds-quiet`, bật/tắt `variant="filled"`) trái với bảng màu mới của F7/F8. Chưa sửa: cần người dùng đồng ý.

## Thiết kế
- F8: đổi màu bằng prop `color` ở nơi gọi theo plan F8 bước 1–7, bỏ `variant`/`ds-quiet` trên nút được tô; nút bật/tắt `color={on ? 'blue' : 'gray'}`; wrapper `SegmentedControl` mặc định `color="blue"` và 1 rule CSS chữ trắng; bỏ CSS indicator riêng ở `MainLayout`; bỏ 2 rule `aria-pressed` của `.ds-quiet` vì thành code chết. Không có nhánh lỗi.
  - Vì sao: dùng prop sẵn có của Mantine, không thêm component, helper hay hàm.

## Kết quả
- F8 xong, không làm F9, F10. Không sửa file test, bindings, Go, locale.
- File đã sửa (26, dưới `frontend/src/`): `common/theme/design.css`; `components/display/dataGrid/DataGrid.tsx`; `components/display/mongoView/{MongoDocumentView,MongoGrid,MongoTree}.tsx`; `components/inputs/{SegmentedControl.tsx,segmentedControl.module.css}`; `components/layouts/{MainLayout.tsx,MainLayout.module.css}`; `components/tabs/{TabScroller,TabStrip}.tsx`; `pages/erd/components/{ErdCanvas,ErdTabs,ErdToolbar}.tsx`; `pages/s3/bucket/BucketListView.tsx`; `pages/s3/components/{BucketDetailDrawer,ObjectDetailDrawer,TabActionBar}.tsx`; `pages/s3/navbar/S3HeaderButtonGroup.tsx`; `pages/s3/object/ObjectListView.tsx`; `pages/s3/transfer/{TransferPanel,TransferRow}.tsx`; `pages/sql/components/{FindReplacePanel,SqlTabActionBar}.tsx`; `pages/sql/components/tableStructure/TableDataView.tsx`; `pages/sql/navbar/SqlHeaderButtonGroup.tsx`.
- Test đỏ sang xanh: các thư mục test của F8, 95 file, 2269/2269 PASS. Toàn bộ `vitest run` (gồm related): 267 file, 6083/6083 PASS; không có `Warning:`, `act(...)`, `stderr |`.
- Coverage (file TS đã đổi): tổng dòng 100%, nhánh 97.62%; thấp nhất theo file: nhánh 95.28% (`MongoGrid.tsx`).
- `s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT (i18n, file FE có test, console, tsc, oxlint, biome, knip: PASS). CẢNH BÁO "Test cũ không bị sửa": liệt kê file test đổi của cả sprint, phần code không sửa file test.
- Đã rà lại: diff của 26/26 file, không có file production mới; không tìm thấy lỗi.
- Function/component đã sửa: chỉ đổi prop màu trong JSX; `SegmentedControl` (mặc định `color="blue"`), `MainLayout` (`SEGMENT_CLASSES` bỏ `indicator`). Không đổi hook hay store action.
- Cỡ giao diện: chưa xem tay (chỉ đổi màu, không đổi size, thứ tự hay DOM của hàng danh sách).
