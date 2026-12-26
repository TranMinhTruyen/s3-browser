# react-frontend — SP-22/mongo_documents — UI-12 — vòng 1 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/064-react-tester.md, 065-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- react-tester: `verify` báo FAIL "File FE đổi có test": thiếu `src/test/components/tabs/SortableTabRow.test.tsx` (file mới, đang được phủ 100% qua test TabStrip + ERD) và `src/test/components/tabs/tabConst.test.tsx|ts` (FAIL có từ trước).
- orchestrator: `go.mod`, `go.sum`, `rust/Cargo.lock`, `frontend/package.json` bị nâng phiên bản dependency lúc 23:32 trong khi task đang chạy. Không phải react-frontend làm; cần xác nhận trước khi commit. Hệ quả: biome báo `$schema` của `biome.json` (2.6.11) lệch CLI (2.6.12), mức info.
- Người dùng duyệt ảnh (mục Kết quả), gồm 2 điểm ở "Quan sát".

## Thiết kế
- Mục tiêu: cửa sổ ERD có header riêng ("S3Browser ERD", nút cửa sổ); hàng tab nằm dưới, nối khung nội dung như S3/SQL; kéo thả và Ctrl+Shift+Left/Right.
- Cách làm: tách TabScroller, dnd-kit, `SortableTab` của `TabStrip` thành `components/tabs/SortableTabRow` dùng chung (`renderRow` để mỗi nơi giữ tablist của mình); biến chrome của dải ở `tabConst.STRIP_STYLE`.
- State: `erdStore.moveTab(activeId, overId)` chỉ đổi `order`. ERD: `Paper > ErdTabs(dải + children) > main.panel > Paper` nội dung.
- Chỗ dễ sai: tab bị xoá hoặc đổi id khi còn đang vẽ (selector `?.`); tab đang chọn của ERD cần `--chrome-bg: var(--ds-chrome)`.
- Không làm: không lưu thứ tự tab, không đổi DOM hay hành vi của `TabStrip`.

## Kết quả
- Task: UI-12 xong.
- File: mới `frontend/src/components/tabs/SortableTabRow.tsx`; sửa `components/tabs/TabStrip.tsx`, `components/tabs/tabConst.ts`, `pages/erd/ErdApp.tsx`, `pages/erd/ErdApp.module.css`, `pages/erd/components/ErdTabs.tsx`, `pages/erd/stores/erdStore.ts`. Không đổi locale.
- Function/hook/store action: `erdStore.moveTab` (mới); `ErdTabs`, `ErdTabLabel`; `ErdApp` (`ErdLayout`, `onDoubleClickNav`); `TabStrip` (`getTabIds`, `renderRow`); `SortableTabRow` (mới).
- Test: vitest ERD + `src/test/components/tabs` 183/183 PASS (30 test đỏ đã xanh); `vitest related` 29 file, 559/559 PASS.
- Coverage file đổi: statements 335/335, lines 277/277, functions 89/89, branches 166/167 (dòng chưa phủ ở `erdStore.ts:319` có từ trước). `SortableTabRow`, `TabStrip` 100%.
- Đã rà lại: 7/7 file. Đã tự sửa: nhãn tab thiếu namespace `erd`; 1 nhánh chưa phủ ở `onChangeTab`.
- `s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: i18n, console, tsc, oxlint, biome, knip PASS; "File FE đổi có test" FAIL (2 dòng ở "Cần xử lý"); "Test cũ không bị sửa" CẢNH BÁO (file test do tester sửa và file Rust, không phải task này).
- Build frontend và build server: PASS.
- Cỡ giao diện: xem nhỏ/vừa/lớn, sáng/tối trên bản server bằng Edge; tab ERD, S3, SQL cùng kích thước ở cả 3 cỡ; header cao bằng cửa sổ chính; console sạch. Kéo thả, Ctrl+Shift+Left, đóng hết tab, tràn tab đã thử.
- Chưa xem tay: app desktop (kéo cửa sổ, nhấp đúp phóng to) và sơ đồ có dữ liệu thật (cần DB).
- Quan sát (chưa đổi):
  - Tab ERD đang chọn dùng màu `--ds-chrome` để nối liền toolbar bên dưới, nên ở theme sáng hơi xám, khác thân trắng của S3/SQL.
  - Khi đang kéo tab, tooltip của nhãn hiện phía trên bóng kéo (tab SQL mở từ file cũng vậy).
  - Khi tab trống chọn schema (đổi id), tab cũ thu lại 150 ms với nhãn rỗng do hiệu ứng đóng tab dùng chung.
- Ảnh (`sprints/sprint-22/verify/mongo_documents/out/`):
  - `UI-12-erd-light-small.png`, `UI-12-erd-light-medium.png`, `UI-12-erd-light-large.png`
  - `UI-12-erd-dark-small.png`, `UI-12-erd-dark-medium.png`, `UI-12-erd-dark-large.png`
  - `UI-12-erd-empty-light.png`, `UI-12-erd-empty-dark.png`
  - `UI-12-foot-left-light.png`, `UI-12-foot-left-dark.png` (cột S3, SQL, ERD; hàng nhỏ, vừa, lớn)
  - `UI-12-erd-dragging.png`, `UI-12-erd-overflow.png`
