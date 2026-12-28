# e2e-writer — SP-22/design_base — sửa VF-DSB-05, thêm VF-DSB-08 auto — 2026-12-21
- Trạng thái: XONG (chưa chạy Playwright)

## verify.spec.mts
- VF-DSB-05 bước 02 (createDbProfile và case): `[data-row="0"] [data-col="3"]` (2 chỗ).
- Bước 04: `button(current, COMMON, 'button.close')`; bỏ closeWith, `cancel.click()` rồi kiểm heading `unsaved.title` hidden.
- Bước 08: nút connect lấy trong div sâu nhất chứa cả nút createProfile lẫn connect (thanh profile S3, S3HeaderButtonGroup), không `.first()`.
- Bước 11: `closeHistory = button(current, COMMON, 'button.close').last()` (nút chân modal).
- Thêm `VF-DSB-08` cuối file: chờ banner, phát một lần `bucket:credential-expiring` qua `window._wails.dispatchWailsEvent` (authType assumeRole, dữ liệu giả); kiểm heading `mfa.title`, ô mã MFA, inspectModal (không cuộn ngang, Huỷ bên trái, có viền, không đỏ), ảnh `VF-DSB-08-01`, Huỷ đóng modal. Namespace `pages/s3/modals/credentialExpiring`.
- Kiểu `let cancel: Locator | undefined` để tsc sạch.
- Định dạng: chạy `biome format --write` đúng file spec (file là của e2e-writer; dọn các dòng lệch cũ và CRLF thành LF).

## scenario.md
- Mục VF-DSB-08 thành auto-ui giả lập, nêu giới hạn; "Cách chạy" nêu 08 không cần Docker, serial và `-g`. Bảng kết quả giữ nguyên (08 vẫn ghi BLOCKED cũ, verifier chấm lại).

## Kiểm
- biome check, oxlint, tsc (--ignoreConfig, strict): sạch. `playwright test --list`: 6 test nạp được.

## Chưa kiểm được
- Dispatch trước khi listener gắn sẽ bị bỏ; spec chờ banner (App đã mount, effect chạy cùng lúc). Nếu verifier thấy trượt thì thêm chờ.
- `dispatchWailsEvent` có cả bước `Create[name]` nếu có; chưa chạy thật.
- Locator bước 08 (div sâu nhất) và heading unsaved chưa chạy thật.
