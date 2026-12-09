# 009 react-frontend — sql_connect_modal (modal cuộn cả khung)

Trạng thái: XONG

## Tiến độ
- DbProfileModal.tsx: Modal.Body thêm `overflow: auto` và `maxHeight: calc(100dvh - 2 * var(--modal-y-offset) - MODAL_CHROME_HEIGHT)` cho mọi mode; import MODAL_CHROME_HEIGHT. Không đặt trần px (chiều cao đổi theo provider/mode).
- Footer (Group) nằm ngoài Modal.Body, header/divider cùng cấu trúc ConnectModal (p 0.5rem, CloseButton, nút 36px) nên MODAL_CHROME_HEIGHT 6.5rem khớp; không sửa modalLayout.ts.
- biome check --write, s3b-check verify --only fe --skip-tests: ĐẠT; graphify update . xong.

## Cần xử lý
Không.

## Kết quả
File sửa: frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx. Chưa xem tay ở 3 cỡ.
