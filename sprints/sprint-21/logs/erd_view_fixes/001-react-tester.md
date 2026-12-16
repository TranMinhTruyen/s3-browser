# 001 react-tester: erd_view_fixes
- vitest src/test/pages/erd: PASS 419/419, console sạch.
- Coverage: ErdObjectList.tsx Branches 100%, Lines 97.9%; ErdCanvas.tsx Branches 100%.
- Sửa test cũ 'selects a foreign key and centers...' -> fitView cả 2 bảng (theo plan). Thêm: FK tự tham chiếu, giảm chuyển động, bảng nguồn không có trong sơ đồ, viền MiniMap.
- Helper xyflowMock: MiniMap thêm data-mask-stroke-color/width.
- biome, oxlint, tsc sạch. Không chạy s3b-check verify.
