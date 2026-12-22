# react-frontend — SP-22/mongo_documents — F5 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/021-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- `settingStore`: action mới `setSqlEditorFontSize(px: number): void` (kẹp 8..32; bằng cỡ đang hiện thì không làm gì, giá trị 0 giữ là 0). `changeSqlEditorFontSize` giữ chữ ký. Cả hai dùng chung `clampFontSize` và `writeFontSize(size, action)` (set, huỷ `fontSizeTimer`, sau 300 ms gọi `SetSqlEditorFontSize`).
- `EditorFontSizeInput()` (không prop): Mantine `Autocomplete` trong `Tooltip`; state `draft: string | null`, hiện `draft ?? String(px)`. Chọn, Enter, blur thì ghi nếu toàn chữ số; Escape bỏ chữ gõ.
- `SqlTabActionBar`: thay hai `ActionIcon` tăng/giảm cỡ chữ bằng component trên.
- Vì sao: dùng lại `SQL_EDITOR_*` và `fontSizeTimer` sẵn có; khoảng +65 dòng, 1 component.
- Đổi so với bản đầu: thêm `comboboxProps={{ keepMounted: false }}` (mặc định Mantine giữ 14 option ẩn trong DOM, làm 4 test cũ của `SqlTabDetail.test.tsx` fail). `useEffect` theo plan kèm `oxlint-disable-next-line react/set-state-in-effect` (đã có tiền lệ ở `useObjectPaging.ts`, `BucketPicker.tsx`).

## Kết quả
- Task: F5 xong.
- File: `frontend/src/common/stores/settingStore.ts`, `frontend/src/pages/sql/components/EditorFontSizeInput.tsx` (mới), `frontend/src/pages/sql/components/SqlTabActionBar.tsx`, `frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/pages/sql/sqlTab.json` (thêm `tooltip.fontSize`, xoá `tooltip.fontDecrease`/`fontIncrease`).
- Test đỏ sang xanh: 6 file đỏ 83/83 PASS; `vitest related` 4299/4299 PASS (204 file), không thấy warning React.
- Coverage: dòng đổi 100%. Tính cả file thì `SqlTabActionBar.tsx` statements 93,75% (dưới ngưỡng mặc định 95%) do dòng 69 `if (!encoding) return;` có sẵn, không đổi; lines 100%, branches 96,42%. Hai file còn lại không có trong bảng thiếu.
- Đã rà lại: 10/10 file đã đổi; lỗi tự tìm và sửa: tooltip không hiện trong jsdom (thêm `openDelay={300}`), option ẩn còn trong DOM, lỗi oxlint.
- Dòng chưa có test: không có. Test cần tester xem: không có.
- Function/store action đã sửa: `setSqlEditorFontSize` (mới), `changeSqlEditorFontSize`, `SqlTabActionBar`, `EditorFontSizeInput` (mới).
- Cho verifier (VF-MGD-10): Enter khi không có option nào đang highlight thì giá trị được ghi nhưng danh sách vẫn mở (mặc định Mantine `Autocomplete`; plan không yêu cầu đóng).
- Cỡ giao diện: chưa xem tay (ô cao `2.125rem` như nút encoding bên cạnh).

| `s3b-check verify --only fe --skip-tests --base origin/SP-22/release` | Kết quả |
|---|---|
| i18n 7 ngôn ngữ, File FE đổi có test, console, tsc, oxlint, biome, knip | PASS |
| Test cũ không bị sửa | CẢNH BÁO (file test do tester sửa, gồm `SqlTabDetail.toolbar.test.tsx`; tôi không sửa file test) |
