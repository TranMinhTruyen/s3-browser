# 002 react-frontend — design_workspaces (F1–F5)
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Thiết kế
- F1: `EmptyState({text, kind})` (thêm) — theo hợp đồng plan; Vì sao: một component, áp tại 5 chỗ Text dimmed. +25 dòng.
- F2: bỏ 2 hàm tính màu chữ/nền, thêm `--profile-color` + `.stripe`; icon cây một màu `--ds-muted`; hàng cây dùng `ds-row`. Giảm dòng.
- F3–F5: thay màu cứng bằng token `--ds-*`; không đổi hook/store/chiều cao.

## Đã làm
- F1: tạo `components/display/EmptyState.tsx`; áp ở BucketListView, ObjectListView, ConnectionProfiles, DbProfiles, TableStructureDetail (`kind="error"`).
- F2: thẻ profile trung tính + vạch trái (`ProfileCard.module.css`, 2 item); ActionIcon chevron `ds-quiet`; DbTreeRow icon `--ds-muted`, DB chưa mở opacity 0.5, `ds-row`; menu xoá `color="red"`; DbProfiles.module.css theo `--ds-hairline`. Nhóm nút S3/SQL và Navbar đã giống nhau (không đổi).
- F3: 2 `page.module.css`, drawer (tiêu đề `ds-title` + `TruncatedText`, viền, màu lỗi), TabActionBar/TransferPanel/TransferRow/UploadFileList bỏ `tintedColor`, thanh tiến độ `--ds-accent`, UploaderItem, AwsProfileCombobox, PolicyBadge, FilePathField, AuthOidcFields, ObjectItem.
- F4: DataGrid.module.css (token, bỏ gradient + bóng, `border-left 0.1875rem` ở cột số hàng, `.index.selected` đặc), JsonDocumentList, Mongo*.css/tsx màu cứng → token. Chưa đo cuộn (cần WebView2/verifier).
- F5: FindReplacePanel (`ds-float`, nút `ds-quiet`), sqlEditorTheme, SqlTabDetail/SqlTabLabel css, SqlTabActionBar, SqlMessageList, TableDataView. Khung workspace đã cùng padding, không đổi.

## Kết quả
- `s3b-check verify --only fe --skip-tests`: tsc, oxlint, biome, knip PASS; cảnh báo "test cũ sửa" chỉ do test của tester.
- EmptyState test PASS; vitest related: 1909 pass / 15 fail, đều là test cũ mâu thuẫn plan (dưới).
- Grep màu cứng/gradient/shadow ở tiêu chí F5: 0 (trừ `MainLayout.module.css:15 box-shadow: none`).

## Test cũ cần cập nhật theo plan (tester)
- `DbTreeRow.test.tsx`: 3 case icon (dimmed/violet) → `stroke var(--ds-muted)`, DB chưa mở `opacity 0.5`.
- `ConnectionProfileItem.test.tsx` (display: 4 case "matching text color", "profile color as background") và `ConnectionProfiles.test.tsx` ("text color" 3 case): chữ nay `var(--ds-ink)`, nền trung tính — còn là hành vi cũ tô cả thẻ.
- `sqlEditorTheme.test.ts` "uses only theme variables": vùng chọn dùng `color-mix(... var(--ds-accent) ...)` theo plan.
- `tintedColor.test.ts`: KHÔNG xoá vì `UploadPickerModal.tsx:279` còn dùng `tintedColor('red','button')` (ngoài danh sách file F3).

## Dòng chưa có test
- CSS (module + `.stripe`, ds-*) không test được bằng jsdom.

## Báo cho planner
- HistoryModal `label.emptyLbl` là giá trị rỗng của trường "đường dẫn đích" chứ không phải trạng thái rỗng danh sách → không áp EmptyState. SqlResultPanel nhánh `statements.length === 0` không có chữ rỗng (trả null/loader) → không áp.
- `tintedColor.ts` còn dùng ở UploadPickerModal: cần thêm file đó vào task để xoá hàm.
- F4 bảng đo cuộn trước/sau chưa làm (cần verifier/Playwright WebView2).

XONG
