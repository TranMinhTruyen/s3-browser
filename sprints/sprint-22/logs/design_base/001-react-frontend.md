# 001 react-frontend: design_base F1-F6 (R1, R8)

Trạng thái: ĐANG CHẠY. Tiếp tục từ task đầu tiên chưa có dấu XONG.

## F1 XONG
- `main.tsx` import `design.css` (cuối); `ErdApp.tsx` bỏ import.
- `design.css`: token `--ds-nav*`, `--ds-window-border`, `--ds-nav-height` ở `:root`, `:root[data-window-maximised]`; `.ds-nav` đen, rule `.ds-quiet` trong nav.
- `style.css`: không có màu/bóng/bo góc trùng token, không đổi.

## F2 XONG
- `MainLayout` (nav, `SEGMENT_CLASSES`, nút lịch sử chỉ khi S3), `MainLayout.module.css`, `WindowControls` (+ `.module.css` mới, `data-window-maximised` trên html), `CloseButton` (ds-quiet, xoá `CloseButton.module.css`), `ErdApp.module.css`.

## F3 XONG
- `components/modals/header/ModalHeader.tsx` + `.module.css`.

## F4 XONG (mã); xem tay ở F6
- 19 modal dùng `ModalHeader`, footer ds-pill; `modalColors.ts` bỏ 2 hằng nền; `UploadPickerModal.module.css`; OIDC cancel (`AuthOidcFields`) outline.

## F5 XONG
- `SearchInput` (radius xl, nút xoá ds-quiet), `ComboboxClearButton`, `combobox.module.css`, `SortableTab.module.css`, `TabScroller` (ds-quiet), `AppToaster` (bo góc, viền, không bóng), `UpdateSection` (outline). `appTheme.ts`, `badge.module.css`, `button.module.css`, `ActionIcon.module.css`, `TabStrip.tsx`, `Button.tsx`, `tintedColor.ts`: không có màu cần sửa, giữ.

## F6 ĐANG LÀM
- Build server: vite build + go build -tags server,production,portable (bỏ tsc vì test cũ lệch, đã báo). Server e2e cổng 8311 (exe PID 31768), vite harness tạm cổng 5199 (PID 3168).
- File TẠM trong repo phải xoá khi xong: `frontend/vite.harness-tmp.config.ts`, `frontend/harness-tmp.html`, `frontend/harness-tmp.tsx`.
- Script/ảnh ở scratchpad `design_base/` (`main.mjs`, `modals.mjs`, `shots/`).
- Cửa sổ chính 2 theme x 3 cỡ: xong, nav đen, cao 39/45/51px, console sạch.

## F6 tiến độ (cập nhật)
- Ảnh modal EN: 22 modal x 2 theme x 3 cỡ, 0 chồng nút X, 0 cuộn ngang, console sạch. Header 2.75rem (38.5/44/49.5px), `MODAL_CHROME_HEIGHT` 6.5rem vẫn đủ nên không đổi.
- Quét tương phản (script `contrast.mjs`): đã sửa token trong `design.css` (`--ds-danger`, `--ds-warning`, `red-filled` sáng, `--ds-muted` sáng, `green-light-color` sáng, chữ nút light ở theme tối, cuối tuần lịch); chữ đỏ/cam trong 6 modal dùng token mới; `DeleteResultModal` badge dùng màu tên; `DeleteKeyList` viền và chữ lỗi dùng token. Còn 0 chỗ < 4,5:1 ở cỡ medium en.
- Đang chạy: 6 ngôn ngữ x 3 cỡ (light) cho modal.
