# react-tester — SP-22/mongo_documents — UI-10 (bổ sung) — vòng 1 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/052-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
### File test đã sửa
- `frontend/src/test/components/tabs/TabScroller.consumers.test.tsx:68`: bỏ spread thừa (`for (const cb of observers)`), hết `unicorn(no-useless-spread)`.
- `frontend/src/test/components/tabs/TabScroller.test.tsx`: thêm 2 test cho "Dòng chưa có test" của log 052:
  - `does not shrink a disabled arrow when it is pressed, and shrinks it again once enabled` (`whileTap` khi `disabled`).
  - `clicking again half way keeps moving on the very next frame instead of stalling` (mốc `start` khi bấm giữa lúc cuộn).
- CSS (`design.css`, `SortableTab.module.css`): không viết test, jsdom không đo layout.

### Đã chạy
- `vitest run src/test/components/tabs`: 6 file, 112/112 PASS, không có cảnh báo console.
- Coverage `TabScroller.tsx` (chỉ test thư mục tabs, tính cả file): Branches 96.61%, Lines 100%.
- oxlint trên 4 file `.ts`/`.tsx` đã đổi (2 production, 2 test): PASS. `tsc --noEmit`: PASS. `biome check --write` 2 file test: không có gì phải sửa.
- Không chạy `s3b-check verify` đầy đủ và `vitest` toàn bộ: bên gọi chỉ yêu cầu oxlint và test thư mục tabs, trong khi CSS của TabScroller đang được sửa song song.
- oxlint không tham số trong `frontend/` còn báo lỗi ở `e2e/desktop.fixtures.ts` (ngoài phạm vi UI-10, file không đổi so với HEAD; `s3b-check verify` chỉ lint file đã đổi).
