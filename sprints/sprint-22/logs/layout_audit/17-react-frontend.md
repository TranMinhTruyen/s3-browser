# react-frontend — SP-22/layout_audit — F2 việc dọn (C1, C3) — 2026-12-27

- Trạng thái: XONG (C1 đã sửa, C3 không sửa)
- Phản hồi log: sprints/sprint-22/logs/layout_audit/16-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý

- C3 không sửa, test cũ chặn: đổi `minGap` thành `inset + 1` (`TabScroller.keepFoot`) làm FAIL `TabScroller.test.tsx` "keeps the foot, the last tab and locks the right arrow after the wheel (selected tab 16 px in)" (`expected 16 to be greater than or equal to 32`). Đã hoàn lại, mục cuối vẫn khuất 1px đúng ở mốc này.
- C2 (người dùng): `s3b-check verify` còn FAIL biome duy nhất ở `frontend/tsconfig.json`.
- Dòng chưa có test: không có dòng mới.

## Thiết kế

- C1: xoá `getNavbarSize` và comment của nó, giữ `getRootPx`. Vì sao: code chết. Ước lượng: -5 dòng.
- C3: thử `minGap = inset + 1` như đề xuất của tester; bị chặn nên bỏ. Cách khác chưa làm: kẹp vị trí lùi ở cuối dải không quá `max - inset`, nhưng khi đó tab cách mép đúng 2 đệm (mất 1px dư), CSS `view-timeline` có thể ẩn chân trái ở đúng biên (chưa đo trên trình duyệt).

## Kết quả

- File đã sửa: `frontend/src/common/utils/navbarSize.ts`. `TabScroller.tsx` không đổi so với trước vòng này.
- `vitest related --run` (navbarSize, TabScroller): 442/442 PASS, 24 file.
- Coverage `navbarSize.ts` (cả file, chạy `navbarSize.test.tsx`): dòng 100% (17/17), nhánh 100% (2/2).
- `tsc --noEmit`, `oxlint`, `knip` PASS.
- `s3b-check verify --only fe --skip-tests`: File FE đổi có test, no console, tsc, oxlint, knip PASS; biome FAIL (C2); cảnh báo "Test cũ không bị sửa" ở `TabFrame.endGap.test.tsx` (vòng tester trước).
- Đã rà lại: 1/1 file, không có lỗi.
- Cỡ giao diện: không đổi UI ở vòng này, chưa xem tay.
