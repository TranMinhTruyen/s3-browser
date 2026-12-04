# react-frontend — SP-21/known_issues_low — F1, F2 — vòng 1 — 2026-12-03
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có. (Ghi chú: `flattenTreeCached` tự cài lại logic `flattenTreeData` vì cần so sánh `linesPath`; cache so sánh level, parent, hasChildren, expanded, linesPath.)
## Kết quả
- Tạo: frontend/src/pages/sql/utils/flattenTree.ts
- Sửa: DbProfiles.tsx (dùng flattenTreeCached), dbTreeStore.ts (openProfile retryOnError, toggleProfile truyền true), 6 file F2 (Math.round estimateSize; đã có useRemeasureOnScale cả 6).
- Hàm đã sửa: DbProfiles rows useMemo, dbTreeStore.openProfile/toggleProfile, estimateSize 6 list (DataGrid 2).
- Test cũ cần cập nhật: dbTreeStore.test.ts case openProfile tải lại cây lỗi -> không tải lại khi không có retryOnError.
- tsc 0 lỗi, oxlint sạch, biome fix 1 file (cảnh báo schema 2.6.6 vs CLI 2.6.9 ở biome.json, có sẵn).
- Cỡ giao diện: chưa xem tay.
## Tiến độ
- F1, F2 xong.
<!-- end -->
