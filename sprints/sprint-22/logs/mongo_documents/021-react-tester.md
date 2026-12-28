# react-tester — SP-22/mongo_documents — F5, RG-F5-01 (đỏ) — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- vitest hẹp (10 file): 57 PASS, 31 FAIL, cộng 1 file không import được (`EditorFontSizeInput.test.tsx`, component chưa có). Không có warning/`stderr`. `biome check` sạch.
- `tsc`: chỉ lỗi do tên chưa có: TS2307 `@/pages/sql/components/EditorFontSizeInput`, TS2551 `setSqlEditorFontSize` (TS2339 kèm gợi ý tên gần giống).
- `EditorFontSizeInput.test.tsx` đã chạy thử với một component tham chiếu tạm trong `src/test/_tmp/` (đã xoá): 29/29 PASS, console sạch. Harness dùng được.

### Test đỏ
| File (`frontend/src/test/...`) / nhóm test | Mã | Code hiện tại |
|---|---|---|
| `common/stores/settingStoreSetFontSize.test.ts`: lưu sau 300 ms, kẹp 8..32, giữ 0 khi bằng cỡ đang hiện, không ghi khi không đổi, giữ timer đang chờ, dùng chung timer với phím tắt | F5 b1 | FAIL mới |
| cùng file / PERF-F5-01 | PERF-F5-01 | FAIL mới |
| `pages/sql/components/EditorFontSizeInput.test.tsx` (29 case): số hiện theo cỡ giao diện, tooltip, 14 mục, chọn mục, phím mũi tên + Enter, Enter, blur, đầu vào sai, Escape, theo phím tắt | F5 b2, b3 | FAIL mới (không import được) |
| `pages/sql/components/SqlTabActionBar.test.tsx` / editor font size (F5) | F5 b4 | FAIL mới (2) |
| `pages/sql/components/SqlTabDetail.toolbar.test.tsx` / thứ tự thanh, gõ khi chưa nối, 8/20/32 không khoá | F5 b4, Tiêu chí xong | FAIL mới (6) |
| `locales/sqlTabFontSize.test.ts`: 7 ngôn ngữ có `tooltip.fontSize`, bỏ hai key cũ | F5 i18n | FAIL mới (8) |
| `pages/sql/components/sqlEditor/SqlEditor.fontSizeSave.test.tsx` (5 case) | RG-F5-01 | PASS cũ |

### RG
| Mã | Test | Kết quả |
|---|---|---|
| RG-F5-01 | `SqlEditor.fontSizeSave.test.tsx`: từ 14 px, Ctrl+=, Ctrl+-, Ctrl+0, Ctrl+lăn lên/xuống ra 15, 13, 0, 15, 13; đúng 1 IPC sau 300 ms. Cộng `SqlEditor.fontSize.test.tsx`, `settingStoreFontSize*.test.ts` giữ nguyên | PASS |

### Cho react-frontend
- `EditorFontSizeInput` là default export, không prop. Tên truy cập của input là câu `en` "Editor font size (8–32 px)" (dấu gạch `–`).
- Toolbar: ô cỡ chữ là control cuối, ngay sau nút encoding.

### Không test được
- Bước 2: rộng `4.5rem`, cao `2.125rem`, `flexShrink: 0` (jsdom không có layout; VF-MGD-08, VF-MGD-10).

### File test
- Mới: `common/stores/settingStoreSetFontSize.test.ts`, `pages/sql/components/EditorFontSizeInput.test.tsx`, `pages/sql/components/sqlEditor/SqlEditor.fontSizeSave.test.tsx`, `locales/sqlTabFontSize.test.ts`.
- Thêm case: `pages/sql/components/SqlTabActionBar.test.tsx`.
- Sửa test cũ theo "được phép sửa" (UI-2): `pages/sql/components/SqlTabDetail.toolbar.test.tsx` (hai nút A thành ô cỡ chữ; thay case khoá nút ở 8/32 bằng case ô hiện số và không khoá).
