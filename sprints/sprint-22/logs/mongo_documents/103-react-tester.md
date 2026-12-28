# react-tester — SP-22/mongo_documents — F16, RG-F16-01 — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả

Chế độ viết trước. Chạy hẹp 7 file test của F16: 18 test mới FAIL, 217 test PASS. `tsc --noEmit`, `oxlint`, `biome check` trên test mới/đổi: sạch (biome chỉ báo sẵn có về phiên bản schema của `biome.json`). Không chạy `s3b-check verify`, không đo coverage (đúng chế độ).

### Test viết trước
Đường dẫn tính từ `frontend/src/test/`.

| File / tên test | Mã task / RG | Trên code hiện tại |
|---|---|---|
| `common/theme/radiusTokens.test.tsx` / takes the tab corner as the Mantine md, lg and default radius | F16 bước 1 | FAIL mới |
| như trên / declares --ds-radius-lg nowhere | F16 bước 1 | FAIL mới |
| như trên / rounds a list row like the tab | F16 bước 1 | FAIL mới |
| như trên / lowers the default radius on the small boxes only | F16 bước 2 | FAIL mới |
| như trên / reaches the elements that Mantine really renders | F16 bước 2 | FAIL mới |
| như trên / keeps the small buttons of a Tree row at 0.5rem | F16 bước 2 | FAIL mới |
| như trên / rounds a code block like the tab although the Mantine rule comes later | F16 bước 3 | FAIL mới |
| như trên / rounds the toast button like the tab and keeps its height | F16 bước 5 | FAIL mới |
| như trên / rounds %s like the tab (4 case: node ERD, bản đồ nhỏ ERD, ô tên field mới, ô giá trị field mới) | F16 bước 4 | FAIL mới |
| `pages/sql/components/sqlEditor/sqlEditorTheme.test.ts` / rounds the autocomplete popup like the tab | F16 | FAIL mới |
| `pages/sql/components/FindReplacePanel.test.tsx` / rounds the floating panel like the tab | F16 | FAIL mới |
| `pages/erd/modals/CreateForeignKeyModal.test.tsx` / leaves the dialog corner to the default radius | F16 | FAIL mới |
| `pages/s3/modals/connect/fields/FilePathField.test.tsx` / draws the choose-file button as a pill that still opens the file dialog | F16 | FAIL mới |
| `pages/s3/modals/connect/fields/AuthOidcFields.test.tsx` / draws Sign in as a pill that still starts the sign-in | F16 | FAIL mới |
| `pages/s3/modals/upload/UploadPickerModal.test.tsx` / draws Select files and Remove selected as pills that still work | F16 | FAIL mới |
| `common/theme/radiusTokens.test.tsx` / keeps the pill, floating bar and search radius tokens | RG-F16-01 | PASS |
| như trên / keeps a pill button a pill even when it is a small box | RG-F16-01 | PASS |
| `FilePathField.test.tsx` / keeps choose-file an enabled gray button that asks for the file once per click | RG-F16-01 | PASS |
| `AuthOidcFields.test.tsx` / keeps Sign in locked without settings, blue and working once enabled | RG-F16-01 | PASS |
| `UploadPickerModal.test.tsx` / keeps Select files and Remove selected inert while locked or loading | RG-F16-01 | PASS |

- Console: SẠCH (không có `act(...)`, warning, stderr).
- F16 sửa `docs/conventions/frontend-ui.md`: tài liệu, không viết test; reviewer đối chiếu.
- Độ bo nhìn thấy thật không kiểm được trong jsdom (test chỉ xét luật CSS áp lên phần tử): kiểm ở VF-MGD-18.

### Kịch bản hồi quy của plan
| Mã RG | File test / tên test | Kết quả |
|---|---|---|
| RG-F16-01 | 5 test RG mới ở bảng trên; test khoá sẵn có: `App`, `AppToaster`, `TabDragPreview`, `SortableTab`, `TabStrip`, `ErdApp`, `UpdateSection`, `DbTreeRow`, `buttonTokens` (9 file, 182/182); test sẵn có của `FilePathField`, `AuthOidcFields`, `UploadPickerModal` | PASS |

### File test sửa / tạo mới
- Mới: `frontend/src/test/common/theme/radiusTokens.test.tsx`
- Thêm case, không đổi assert cũ: `frontend/src/test/pages/s3/modals/connect/fields/FilePathField.test.tsx`, `.../fields/AuthOidcFields.test.tsx`, `frontend/src/test/pages/s3/modals/upload/UploadPickerModal.test.tsx`, `frontend/src/test/pages/sql/components/sqlEditor/sqlEditorTheme.test.ts`, `frontend/src/test/pages/sql/components/FindReplacePanel.test.tsx`, `frontend/src/test/pages/erd/modals/CreateForeignKeyModal.test.tsx`
