# react-frontend — SP-22/mongo_documents — F11, RG-F11-01, F1 (log 068) — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/068-go-backend.md, 069-react-tester.md
- Tiếp tục từ: lần gọi trước bị ngắt do hết lượt, chưa có log (làm tiếp từ git diff)

## Cần xử lý
- Cho orchestrator: `CLAUDE.md` đang có thay đổi chưa commit (`Wails v3.1.0` -> `v3.2.0`, thêm dòng trống sau các heading). Log 068 đã ghi nhận, go-backend và lần chạy này không sửa. Cần người dùng quyết giữ hay bỏ trước khi ship (checklist review B1 giới hạn diff dependency ở bốn file).

## Thiết kế
- F11: CSS tab chọn lấy theo `SortableTab.module.css`, thêm `.toolbar.toolbar` cho `ErdToolbar`; `DRAG_SHIELD_STYLE` + `div[data-tab-drag-shield]` trong portal của `SortableTabRow`; `pointerEvents: 'none'` cho nhãn ở `TabDragPreview`; `ErdTabLabel` giữ `request` cuối bằng `useState`.
  Vì sao: đúng các bước 1–5 của plan; không component, prop hay store mới. Ước lượng: +30 dòng, 0 hàm mới
- F1: không sửa mã hay `package.json`; khử bản lồng `@codemirror/view` 6.44.3 trong `bun.lock`/`node_modules`.
  Vì sao: lỗi do cây cài đặt cũ, range trong `package.json` đã đúng.

## Kết quả
- F11: XONG (bước 1–5). F1: XONG. `node_modules` chỉ còn `@codemirror/view` 6.44.4, `tsc --noEmit` PASS. Lần gọi trước đã gộp (`bun.lock` sửa lúc 10:14) nhưng không để lại lệnh đã dùng.
- Máy khác còn `bun.lock` cũ (file bị gitignore) có thể vẫn gặp F1: cần gộp lại hoặc cài mới.

### File đã sửa
- `frontend/src/pages/erd/ErdApp.module.css`
- `frontend/src/pages/erd/components/ErdTabs.tsx`
- `frontend/src/pages/erd/components/ErdToolbar.tsx`
- `frontend/src/components/tabs/SortableTabRow.tsx`
- `frontend/src/components/tabs/TabDragPreview.tsx`
- Không đổi locale, test, `package.json`.

### Function/component đã sửa
`ErdTabLabel`, `ErdTabs`, `ErdToolbar`, `SortableTabRow`, `TabDragPreview`.

### Kiểm
- Test đỏ -> xanh: `src/test/components/tabs`, `pages/erd`, `pages/sql/components/sqlEditor` 717/717 PASS, console sạch.
- `vitest related` cho 5 file: 249/249 PASS; coverage 4 file TSX 100% (statements, branches, functions, lines).
- Toàn bộ `vitest run`: 271 file, 6217/6217 PASS, không thấy warning/error trong output.
- `biome check` 5 file: không lỗi (một mục info: schema 2.6.11, CLI 2.6.12).
- `s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT (tsc, oxlint, knip, i18n 7 ngôn ngữ, console.* PASS). CẢNH BÁO "Test cũ không bị sửa": gồm file của cả branch; phần F11 đối chiếu plan "Test cũ được phép sửa" và log 069.
- Đã rà lại: 5/5 file production đã đổi (git diff); không có lỗi mới.
- Cỡ giao diện: xem ảnh `verify/mongo_documents/out/UI-12-erd-{light-small,light-medium,dark-large,dragging}.png` (chụp 10:35–10:36, sau lần sửa mã cuối 10:15, nên không chụp lại): tab chọn cùng nền và liền thanh công cụ, cạnh trái tab đầu thẳng, không tooltip khi kéo. Chưa xem trong app desktop.
- Dòng chưa có test, Test cần tester xem, Test cũ cần cập nhật, Báo cho planner: không có.
