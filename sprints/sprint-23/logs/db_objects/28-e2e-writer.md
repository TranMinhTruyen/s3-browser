# e2e-writer — SP-23/db_objects — V3-2, V3-3 (VF-DBO-03, 04, 05, 07) — vòng 3 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/25-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
không có (V3-1 là lỗi app, mong đợi `0` ở VF-DBO-05 giữ nguyên)

## Kết quả
- V3-2: `verify/db_objects/objects.spec.mts` thêm hằng `SIZE = /\d (bytes|KiB|MiB|GiB)/`, dùng cho ô dung lượng của VF-DBO-04 và VF-DBO-07. `objects.scenario.md` VF-DBO-04, VF-DBO-07 ghi đơn vị tương ứng.
- V3-3: `objects.scenario.md` sửa tên ảnh thành `VF-DBO-03-01-zoom5.png`, `VF-DBO-04-01-zoom4.png`, `VF-DBO-04-04-zoom3.png`.
- Rà phần chưa chạy (chỉ đọc code): VF-DBO-05 bước 3 (`ObjectRow.tsx`: số đã đếm bọc `Tooltip` nhãn `objects.exact`) và phần Redis của VF-DBO-07 (`ObjectsView.tsx` `unavailable`, `databaseLabel` = `db0`, `scopeOfNode`): locator và chữ khớp app, không sửa.
- Không đổi case, mã case, `helpers.mts`, `tree_filter.*`, bảng kết quả trong `scenario.md`.
- `bunx biome check`, `bunx oxlint` trên `objects.spec.mts`: exit 0.
- Chưa chạy Playwright (việc của verifier).
