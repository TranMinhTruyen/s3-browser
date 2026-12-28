# react-frontend — SP-22/user_bugs — F1, F2
- Trạng thái: XONG

## Thiết kế
- Chỉ thêm điều kiện/tham số: không abstraction mới. `loadSchemaNames(id, showMessage = true)`; `addTab` chặn ở `MAX_S3_TABS`; `formatFileSize` chọn bậc sau làm tròn; `isSecureIssuerUrl` kiểm `\` trong authority (cả `scheme:` không `//`) trước nhánh giao thức.

## Đã làm
- F1: `connectProfile.ts` (thêm `!config.noPassword`), `dbProfileStore.ts` (`connectDbProfile` lỗi → `config.noPassword=false`).
- F2: `tabListStore.ts`, `stringUtils.ts`, `erdStore.ts`, `ErdPickers.tsx`, `connectSchema.ts`, 7 locale `pages/s3/tabLayout.json` (`toast.tabLimit`).

## Kết quả
- `s3b-check verify --only fe --skip-tests`: ĐẠT. vitest các file đỏ: PASS; `vitest related`: 3637/3637 PASS. Không sửa test.
