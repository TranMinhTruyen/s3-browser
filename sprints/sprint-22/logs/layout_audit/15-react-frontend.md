# react-frontend — SP-22/layout_audit — F2 (SP1, ND2) — 2026-12-27

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/14-react-tester.md

## Kết quả

- SP1: đã sửa. ND2: đã sửa (còn giới hạn ở ca cuối dải, xem dưới).
- File: `frontend/src/components/tabs/TabScroller.tsx`, `frontend/src/common/utils/navbarSize.ts`, `frontend/src/pages/s3/S3Workspace.tsx`, `frontend/src/pages/sql/SqlWorkspace.tsx`. Không đổi locale, bindings, Go, CSS.
- Test viết trước: `vitest run` (tabs, S3Workspace, SqlWorkspace, navbarSize) 321/321 PASS; `vitest related` 434/434 PASS.
- Coverage: `TabScroller.tsx` 100% dòng, 94.5% nhánh. `navbarSize.ts`, `S3Workspace.tsx` phủ hết. `SqlWorkspace.tsx` thiếu 38, 52-54, 63-72 do chạy tập test hẹp (không phải dòng đổi).
- Dòng chưa có test: nhánh `!el` và `animRef.current` trong effect hẹn giờ của `TabScroller.tsx` (223-227).
- `s3b-check verify --only fe --skip-tests`: tsc, oxlint, knip, "File FE đổi có test", no console PASS; biome FAIL chỉ ở `frontend/tsconfig.json` (file của người dùng); cảnh báo "Test cũ không bị sửa" ở `TabFrame.endGap.test.tsx` (vòng tester trước).
- Đã rà lại: 4/4 file; không thấy lỗi (chỉ thêm comment cho `getNavbarSize`).

## Cần verifier đo trên app

- ND2 cuối dải (dải hẹp cuộn hết cỡ): tab còn trọn, cách mép 16-32px thì dừng ở 2 đệm + 1px, mũi tên phải khoá tại đó (chỉ khuất phần đệm cuối). Tab đã bị mép cuộn cắt (cách dưới khoảng 16px) thì giữ nguyên, không có chân trái. jsdom chưa phủ ca này.
- Cuộn chuột tới hẳn cuối có thể nảy lại khoảng 17px sau 150ms.
- SP1: đo ở 1024/1920/2560, sau khi đổi cỡ cửa sổ, lần kéo/phím mũi tên đầu, 3 cỡ giao diện.

## Cho react-tester

- Hàm đã sửa: `keepFoot`, effect hẹn giờ sau scroll, `measure` (atEnd), `onClickScrollRight`, `onClickScrollLeft` (`TabScroller`); `useNavbarSplit` (thay `useNavbarPane`).
- Test cũ cần cập nhật theo plan: `getNavbarSize` không còn được app dùng; bỏ test `frontend/src/test/common/utils/navbarSize.test.ts` cùng hàm này.
- Cỡ giao diện: chưa xem tay.

## Thiết kế

- SP1: `useNavbarSplit` (thay `useNavbarPane`) cho Splitter chế độ % có điều khiển; `ResizeObserver` đo vùng chia, sàn `max(18, 15rem theo % vùng chia)`; bề rộng đã chọn lưu theo % nên co giãn cùng cửa sổ.
- ND2: `TabScroller.keepFoot` đổi vị trí dừng khi tab đang chọn cách mép trái dưới 2 lần đệm (lùi về 2 đệm + 1px); dùng cho hai mũi tên, mốc "cuối dải" và hẹn giờ 150ms sau sự kiện scroll cuối.
- Ở cuối dải chỉ lùi khi tab còn hiện trọn (cách mép từ 1 đệm): tab đã bị cắt (dưới 1 đệm) giữ nguyên, để không cắt mất mục cuối.
