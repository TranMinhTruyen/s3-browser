# Điều tra bổ sung #1 — mục 1: R1/R8 modal, màu cứng, trạng thái rỗng/lỗi — 2026-12-17

Commit gốc `31a8f362`. Đường dẫn đều dưới `frontend/src/`. Bs-2: mục 2-3; bs-3: mục 4-5; bs-4: mục 6-8; bs-5: mục 9-10.
Header chung (`position:absolute; left/top 50%`, nền `INFO_BG_COLOR`/`WARNING_BG_COLOR` ở `components/modals/modalColors.ts:3-6`) đúng như `investigation/R1.md`; ở đây chỉ bổ sung nội dung từng modal.

## 1.1 Từng modal (19 `createMantineModal`)
Footer: `Cancel` mọi nơi là `<Button color="red">` (filled), nhãn `common:button.cancel`, trừ ghi chú. "Phá huỷ" = thao tác xoá/bỏ dữ liệu.

| Modal (file) | Header: nền / icon | Footer (nhãn, variant, color) | Phá huỷ |
|---|---|---|---|
| ConfirmModal (`components/modals/confirm/ConfirmModal.tsx:24,49,71-74`) | INFO hoặc WARNING theo `isInfo`; `Info`/`TriangleAlert` | Cancel red; OK (`common:button.OK`) mặc định | tuỳ nội dung gọi |
| DateTimePickerModal (`components/modals/dateTimePicker/DateTimePickerModal.tsx:79,103-106`) | header Mantine thường, không icon | Cancel red; OK mặc định; nút "Today" `size=xs variant=light` (trong thân) | không |
| SettingModal (`components/modals/setting/SettingModal.tsx:176,258-269`) | INFO, không icon | Cancel red; Reset `tintedColor('gray','button')`; Apply `tintedColor('teal','button')`; Save mặc định (`loading`) | Reset đặt lại mặc định (chưa lưu) |
| UnsavedSettingModal (`.../UnsavedSettingModal.tsx:39-68`) | WARNING; `TriangleAlert` `WARNING_COLOR` | `unsaved.button.back` red; Discard mặc định; Save mặc định | Discard (bỏ thay đổi) |
| CreateForeignKeyModal (ERD, `pages/erd/modals/CreateForeignKeyModal.tsx:150-226`) | `ds-title`, `ds-quiet`; icon `ArrowRight` trong thân | Cancel `ds-pill variant=outline`; Create `ds-pill variant=filled` (mẫu thiết kế) | không |
| BucketPolicyModal (`pages/s3/modals/bucket/BucketPolicyModal.tsx:89-96,139-145`) | INFO; `ShieldCheck` | Cancel red; `save` mặc định | không |
| CreateBucketModal (`.../CreateBucketModal.tsx:99-106,143-150`) | INFO; `FolderPlus` | Cancel red; `create` mặc định | không |
| DeleteBucketModal (`.../DeleteBucketModal.tsx:102-106,154-159`) | WARNING; `Trash2` (không có X khi `deleting`) | Cancel red; `delete` **mặc định (xanh), không red** (`loading`) | có (xoá bucket) |
| ConnectModal (`pages/s3/modals/connect/ConnectModal.tsx:276-287,395-406`) | INFO; chỉ `Title`, không icon; không có nút Cancel | `testConnection` mặc định; `common:button.connect` / `form.button.${mode}` submit mặc định | không |
| MfaCodeModal (`.../MfaCodeModal.tsx:97-103,145-149`) | WARNING; không icon | Cancel red (`type=button`); `mfa.button.renew` submit mặc định | không |
| DeleteConfirmModal (`pages/s3/modals/delete/DeleteConfirmModal.tsx:97-102,138-143`) | WARNING; `TriangleAlert`; thân dùng `Folder`, chữ `c=var(--mantine-color-red-filled)` dòng 112 | Cancel red; `delete (n)` **red** filled | có (xoá object) |
| DeleteResultModal (`.../DeleteResultModal.tsx:47-52,64-69,113`) | INFO; `Info` `INFO_COLOR` | OK mặc định; Badge `variant=light` color `green-6`/`red-6`/`gray-6` (dòng 64-69) | không |
| HistoryModal (`pages/s3/modals/history/HistoryModal.tsx:182-185,222`) | INFO; không icon | chỉ Cancel red (nhãn `common:button.cancel`, thực chất là đóng) | không |
| ExportProfileModal (`pages/s3/modals/profile/ExportProfileModal.tsx:108-115,159-163`) | INFO; `FileDown` | Cancel red; `button.export` submit mặc định | không |
| ImportPasswordModal (`.../ImportPasswordModal.tsx:88-95,125-129`) | INFO; `FileUp` | Cancel red; `button.import` submit mặc định | không |
| UploadLimitModal (`pages/s3/modals/upload/UploadLimitModal.tsx:211-216,283-289`) | WARNING; `TriangleAlert` | Cancel red; `upload (n)` mặc định; chữ cam dòng 228 | không |
| UploadPickerModal (`.../UploadPickerModal.tsx:248-253,282-299,334-340`) | INFO; `Upload` | Cancel red; `upload (n)` mặc định; trong thân `selectFiles`, `removeSelected (n)` (icon `FileDown`/`Trash2`, dòng 282-295); gradient `UploadPickerModal.module.css:24` | `removeSelected` (bỏ khỏi danh sách) |
| DbProfileModal (`pages/sql/modals/dbProfile/DbProfileModal.tsx:176,369-390`) | INFO; chỉ `Title` (`title.connect/edit/create`), không icon | Cancel red (`type=button`); `testConnection`; `common:button.connect`; `form.button.edit/create` — tất cả mặc định; `ActionIcon variant=subtle` dòng 318,342 | không |
| SqlFileChoiceModal (`pages/sql/modals/fileChoice/SqlFileChoiceModal.tsx:46-54,71-78`) | WARNING; `TriangleAlert` | Cancel red; secondary `variant=default`; primary `primaryLabel` mặc định | tuỳ lựa chọn |

Ghi chú: không modal nào dùng `ds-pill`/`ds-quiet` ngoài ERD. Bộ "Cancel red" không phải mọi chỗ là Cancel (HistoryModal chỉ đóng; DeleteConfirm vừa Cancel vừa Delete đều red nên khó phân biệt).

## 1.2 File có màu/variant/shadow cứng (grep `tintedColor(|color="x"|variant=|shadow=|#hex|rgba(|var(--mantine-color-*|box-shadow|gradient`; chưa tính `pages/erd/**` và `/test/`)
71 file, dòng khớp (đã gộp):
- `common/utils/modalUtils.ts:85,86`; `components/buttons/CloseButton.module.css:2`, `CloseButton.tsx:13`
- `components/display/`: `ProfileCard.module.css:11`; `StatusDot.tsx:13`; `dataGrid/DataGrid.module.css:20,41,42,56-58,84,103,108,112,116,118,122,126,130,134`; `dataGrid/DataGrid.tsx:378`; `jsonList/JsonDocumentList.module.css:21`; `mongoView/MongoDocumentView.tsx:161`; `MongoGrid.tsx:363,441,485`; `MongoTree.module.css:32,112`; `MongoTree.tsx:143,146,182,283,298,299`
- `components/inputs/`: `SearchInput.tsx:58`; `combobox/ComboboxClearButton.tsx:27`; `combobox/combobox.module.css:3-5,10,15`
- `components/layouts/`: `MainLayout.module.css:9,11`; `MainLayout.tsx:150,154`; `window/WindowControls.tsx:50,54`
- `components/modals/`: `confirm/ConfirmModal.tsx:71`; `dateTimePicker/DateTimePickerModal.tsx:79,103`; `modalColors.ts:3-6,9`; `setting/SettingModal.tsx:258,262,265`; `setting/UnsavedSettingModal.tsx:63`; `setting/UpdateSection.tsx:61`
- `components/tabs/`: `SortableTab.module.css:9,26`; `TabScroller.tsx:179,204`; `TabStrip.tsx:158`
- `pages/s3/`: `bucket/BucketItem.tsx:141`; `bucket/page.module.css:3,10,15,16,20`; `components/AwsProfileCombobox.tsx:76`; `BucketDetailDrawer.tsx:116,149`; `ObjectDetailDrawer.tsx:86,117`; `PolicyBadge.tsx:18`; `TabActionBar.tsx:161`; `object/ObjectItem.tsx:116`; `object/page.module.css:3,10,15,16,20,25,27`; `navbar/ConnectionProfileItem.tsx:69-71,73,77,102`; `navbar/ConnectionProfiles.tsx:276,291`; `transfer/TransferPanel.tsx:31`; `TransferRow.tsx:43,60,64`; `transfer/uploader/UploaderItem.tsx:52`
- `pages/s3/modals/`: các modal ở bảng 1.1 (dòng đã ghi) cộng `bucket/DeleteBucketModal.tsx:22,23`; `connect/fields/AuthOidcFields.tsx:187`; `connect/fields/FilePathField.tsx:65`; `delete/DeleteKeyList.tsx:14,98`; `upload/UploadFileList.tsx:74,82,92,142,150`; `upload/UploadPickerModal.module.css:16,22,24`
- `pages/sql/`: `components/FindReplacePanel.tsx:175,203`; `components/SqlTabActionBar.tsx:145,153`; `SqlTabDetail.module.css:3-5`; `SqlTabLabel.module.css:7`; `sqlEditor/sqlEditorTheme.ts:28,33,34,48`; `sqlResult/SqlMessageList.tsx:58,72`; `tableStructure/TableDataView.tsx:175,179,191,214,224`; `navbar/DbProfileItem.tsx:88-91,95,120,127`; `navbar/DbProfiles.module.css:4,13`; `navbar/DbProfiles.tsx:403,419,442`; `navbar/DbTreeRow.module.css:13`; `navbar/DbTreeRow.tsx:18-24`
- Không khớp: `c="red|green|..."`, `bg="x.n"`, `color: red|...` (0 kết quả); màu nằm trong `App.css` (4 dòng, chết) và `style.css` chưa quét.
- `DataGrid.module.css` `.rowNew/.rowEdited/.rowDeleted/.indexNew/.indexEdited/.indexDeleted` (107-129) được dùng động: `DataGrid.tsx:333` dựng `state` = `'New'|'Deleted'|'Edited'`; không phải class chết.

## 1.3 Trạng thái rỗng / lỗi của danh sách
| Danh sách | Rỗng | Lỗi / đang tải |
|---|---|---|
| BucketListView (`pages/s3/bucket/BucketListView.tsx:342-347,377-379`) | `<Text c="dimmed">` `search.empty` / `empty`, điều kiện `showEmpty` | `showLoadMore` khi có lỗi tải thêm (`loadMoreError`) |
| ObjectListView (`pages/s3/object/ObjectListView.tsx:273-279,309-311`) | `<Text c="dimmed">` `search.empty` / `emptyFolder` | như trên |
| ConnectionProfiles (`pages/s3/navbar/ConnectionProfiles.tsx:241`), DbProfiles (`pages/sql/navbar/DbProfiles.tsx:317`) | `t('profile.empty')` | `status` row trong danh sách phẳng |
| HistoryModal (`.../HistoryModal.tsx:69`) | `<Text>{t('label.emptyLbl')}</Text>` | không thấy nhánh lỗi riêng |
| SqlResultPanel (`pages/sql/components/sqlResult/SqlResultPanel.tsx:176`) | nhánh `statements.length === 0 && !cancelled` | lỗi theo câu ở `SqlMessageList.tsx:73` (`ipcMessage:db.${code}`) |
| DataGrid / JsonDocumentList / MongoGrid / MongoTree / DeleteKeyList / UploadFileList | **không thấy** nhánh rỗng trong file (grep `empty|length === 0`) — chưa xác minh trong `TableDataView` | `useTableRows.ts:46-55`: lỗi mở bảng => `page` null => `columns/rows` rỗng, không hiện nhánh lỗi riêng (toast do `callIPC`) |
| Tab Redis/ERD | ngoài phạm vi mục 1 | |
