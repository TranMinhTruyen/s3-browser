# react-frontend — SP-22/mongo_documents — F16 (UI-16), RG-F16-01 — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- F16: không thêm hàm, phần tử hay prop mới. Đổi giá trị token trong `design.css` (`--ds-radius-md` thay `--ds-radius-lg`), thêm 2 luật CSS (ô nhỏ, khối code), đổi token ở nơi tự đặt bo, thêm `className="ds-pill"` cho 4 nút; lỗi: không có (theo plan bước 1–7)
  Vì sao: đổi bo mặc định một chỗ, dùng lại `.ds-pill` có sẵn. Ước lượng: khoảng +25 dòng, 0 hàm mới

## Kết quả

### Task
F16 đã làm đủ bước 1–7. Không có task nào không làm được.

### File đã sửa (không có file mới, không đổi locale)
Đường dẫn tính từ `frontend/src/`, trừ khi ghi khác.
- `common/theme/design.css`: token `--ds-radius-md`, bỏ `--ds-radius-lg`, `--mantine-radius-md/-lg/-default`, luật ô nhỏ, `.mantine-Code-root`, `.ds-row`.
- `style.css`: bo nút trong toast.
- `components/display/mongoView/MongoTree.module.css`: `.rowButton` (sm), `.addName, .addValue` (md).
- `pages/erd/components/ErdCanvas.module.css`: bản đồ nhỏ, `.node`.
- `pages/erd/modals/CreateForeignKeyModal.tsx`: bỏ `radius="lg"`.
- `pages/sql/components/sqlEditor/sqlEditorTheme.ts`, `pages/sql/components/FindReplacePanel.tsx`: token md.
- `pages/s3/modals/connect/fields/FilePathField.tsx`, `.../AuthOidcFields.tsx`, `pages/s3/modals/upload/UploadPickerModal.tsx`: `ds-pill` cho 4 nút.
- `docs/conventions/frontend-ui.md` dòng 21 (bước 7, người dùng đã đồng ý); dòng khác không đụng.

### Test viết trước → pass
- 7 file test của F16: 235/235 PASS (gồm 18 test trước đó đỏ).
- `vitest related` 10 file đã đổi: PASS (44 file, 1106 test).
- Toàn bộ `vitest run`: PASS 274 file, 6304 test; không có `Warning:`, `act(...)`, `stderr |`.
- Coverage 6 file `.ts/.tsx` đã đổi: Lines 100%, Branches 98,8% cả file. Nhánh chưa phủ ở `UploadPickerModal.tsx:138,226` không thuộc dòng đổi.

### Function đã sửa (cho react-tester)
Không đổi logic hàm, hook hay store action nào; chỉ style và `className` ở các component liệt kê trên.

### Đã rà lại (5b)
10/10 file code đã đổi đọc lại qua `git diff`; `frontend-ui.md` thay đúng dòng 21. Không tìm thấy lỗi. `design.css` còn một hunk chưa commit có từ trước F16 (bỏ `--mantine-color-disabled*` trong `.ds-nav`), không phải của task này và không đụng.

### s3b-check verify (`--only fe --skip-tests --base origin/SP-22/release`): ĐẠT
i18n, file FE đổi có test, console, tsc, oxlint, biome, knip: PASS. "Test cũ không bị sửa": CẢNH BÁO, là thay đổi test của các task trước trong branch so với base; F16 không sửa file test nào.

### Ghi cho verifier / reviewer
- `components/tabs/chromeTab.module.css` (góc khung nội dung) và `pages/sql/navbar/DbProfiles.module.css` dùng `--mantine-radius-default` nên tự theo 0.6875rem; không sửa file.
- Cỡ giao diện nhỏ/vừa/lớn: chưa xem tay (mọi giá trị là rem). Độ bo nhìn thấy thật kiểm ở VF-MGD-18.

### Log đã đọc
`sprints/sprint-22/logs/mongo_documents/103-react-tester.md`
