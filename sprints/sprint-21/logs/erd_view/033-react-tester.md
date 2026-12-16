# react-tester — SP-21/erd_view — hiệu năng ERD 1000 bảng — 2026-12-16
- Trạng thái: XONG

## Test sửa / thêm
- `utils/erdGraph.test.ts`: toEdges(tables, fks, rootPx): type fk, data offset, không sourceHandle/targetHandle, scale theo rootPx, bảng thiếu -> offset hàng 0; bỏ test erdHandleId.
- `components/ErdFkEdge.test.tsx` (mới): cộng offset vào sourceY/targetY; data undefined cộng 0.
- `components/ErdCanvas.test.tsx`: node có measured và đúng 2 handle (y -0.5); edgeTypes.fk, edge mang offset.
- `components/ErdTableNode.test.tsx`: 2 Handle không id; zoom >= 0.3 vẽ cột, < 0.3 chỉ header + data-compact; tooltip ô bị cắt (name/type, "id *"), ô không bị cắt không hiện, ẩn khi rời chuột.
- `_helpers/xyflowMock.tsx`: thêm SmoothStepEdge giả.

## Assert cũ đổi (hành vi đổi có chủ ý)
- handle theo từng cột (`id:t`, `id:s`...) -> 2 handle không id; ErdCanvas handles 4 -> 2; toEdges sourceHandle/targetHandle/'smoothstep' -> offset/'fk'; toEdges(fks) -> toEdges(tables, fks, 16).

## Kết quả
- vitest src/test/pages/erd: 19 file, 408 test PASS, console sạch. Coverage 4 file: Branches 100%, Lines 100%.
- tsc, biome, oxlint sạch. Không có lỗi production.

## Vòng bổ sung (sau review)
- ErdCanvas: thông báo `erd.fk.zoomIn` khi active và zoom < 0.3 (có/không có nguồn), zoom 0.3 giữ pickSource, không active thì không có, disconnected vẫn ưu tiên.
- ErdTableNode: tooltip đang mở mà zoom < 0.3 thì mất.
- erdGraph: cột không có trong bảng -> offset `erdRowCenter(-1, rootPx)`.
- ErdObjectList: assert `setCenter` thêm `interpolate: 'linear'` (2 assert cũ đổi theo plan: duration 300 và reduced motion).
- Mock erdLayout trong erdStore*.test không cần sửa (không import DETAIL_MIN_ZOOM).
- vitest erd + locales: 20 file, 620 test PASS; tsc, biome, oxlint sạch.
