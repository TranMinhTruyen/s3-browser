# react-frontend — SP-22/mongo_documents — F7 — vòng 1 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/027-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- F7: `Button`/`ActionIcon` đổi mặc định sang `variant="filled"`, `color="gray"`, đứng trước `{...restProps}`; `design.css` thêm 1 rule 4 biến cho hai selector. `ConfirmModal` thêm `danger?: boolean` (không có: Huỷ đỏ, OK xanh lá; có: Huỷ xám, OK đỏ); `SqlFileChoiceModal` thêm `secondaryColor?: 'gray' | 'green'`, mặc định `gray`; không có nhánh lỗi. Nơi gọi thay `variant` bằng `color`.
  - Vì sao: dùng lại wrapper và prop `color` của Mantine, không thêm component hay helper.

## Kết quả
- F7 xong, không làm F8 trở đi. Không sửa file test, bindings, Go, locale.
- File đã sửa (31, dưới `frontend/src/`): `common/theme/design.css`; `components/buttons/{Button,ActionIcon}.tsx`; `components/modals/confirm/ConfirmModal.tsx`; `components/modals/dateTimePicker/DateTimePickerModal.tsx`; `components/modals/profileFile/{ExportProfileModal,ImportPasswordModal}.tsx`; `components/modals/setting/{SettingModal,UnsavedSettingModal,UpdateSection}.tsx`; `pages/erd/modals/CreateForeignKeyModal.tsx`; `pages/s3/components/BucketPicker.tsx`; `pages/s3/modals/bucket/{BucketPolicyModal,CreateBucketModal,DeleteBucketModal}.tsx`; `pages/s3/modals/connect/{ConnectModal,MfaCodeModal}.tsx`; `pages/s3/modals/connect/fields/{AuthOidcFields,FilePathField}.tsx`; `pages/s3/modals/delete/{DeleteConfirmModal,DeleteResultModal}.tsx`; `pages/s3/modals/history/HistoryModal.tsx`; `pages/s3/modals/upload/{UploadFileList,UploadLimitModal,UploadPickerModal}.tsx`; `pages/s3/navbar/ConnectionProfiles.tsx`; `pages/s3/object/ObjectListView.tsx`; `pages/sql/modals/dbProfile/DbProfileModal.tsx`; `pages/sql/modals/fileChoice/SqlFileChoiceModal.tsx`; `pages/sql/navbar/DbProfiles.tsx`; `pages/sql/stores/sqlTabStore.ts`.
- Test đỏ sang xanh: 54 file test của phạm vi F7, 1595/1595 PASS. Toàn bộ `vitest run` (bao gồm related): 264 file, 6012/6012 PASS; không có `Warning:`, `act(...)`, `stderr |`.
- Coverage (30 file TS đã đổi): dòng 99.93%, nhánh 98.94%; không dòng đã đổi nào nằm trong danh sách chưa phủ.
- `s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT (i18n, tsc, oxlint, biome, knip, console, file FE có test: PASS). CẢNH BÁO "Test cũ không bị sửa": liệt kê test đổi của cả sprint; phần F7 (`UpdateSection`, `UploadFileList`, `UploadPickerModal`, `ConnectionProfiles`, `DbProfiles`, `sqlTabStore.file`) do tester sửa theo plan.
- Đã rà lại: diff của 31/31 file, không có file mới. Tự sửa 1 chỗ: comment tắt stylelint trong `design.css` chỉ che dòng đầu của selector, đổi sang cặp disable/enable.
- Function/hook/store action đã sửa: `Button`, `ActionIcon` (mặc định), `ConfirmModal` (prop `danger`), `SqlFileChoiceModal` (prop `secondaryColor`), `sqlTabStore` (nhánh lưu truyền `secondaryColor: 'green'`), ba nơi xoá truyền `danger: true`.
- Lưu ý cho F8: nút ngoài modal đặt `variant` mà không đặt `color` (`ErdToolbar`, `SqlTabActionBar`, `DataGrid`, `MongoGrid`, `MongoTree`, `TabStrip`, `ComboboxClearButton`) hiện đã sang xám; F8 bước 1-7 gán màu theo plan.
- Cỡ giao diện: chưa xem tay (chỉ đổi màu nền, không đổi size, thứ tự hay bố cục).
