# Plan SP-22/design_workspaces (R1 phần S3, SQL, lưới dữ liệu)

- Câu trả lời liên quan: Q1=A, Q2=A, Q3=A; Q17=A (đo cuộn F4 trên WebView2, dự phòng Chromium); Q18=A (làm rõ dải chia sidebar/vùng tab ngay trong branch này)
- Hợp đồng dùng chung cần đọc thêm: `plan.md` mục 4 (quy tắc kiểu nút, class `ds-*`)

## Thứ tự chạy
- Tuần tự: F1 → F2 → F3 → F4 → F5 → react-tester. Không song song: F2–F5 đều dùng component của F1.
- F6 (thêm sau, F1–F5 đã xong): react-tester viết case F6 và RG-F6-01 trước (đỏ) → react-frontend F6 → e2e-writer (VF-DSW-04, 05, 07) → verifier.

## Hiện trạng và bảng tác động
Căn cứ: `investigation/R1.md`, `investigation/bs-1.md` §1.2 (danh sách `file:dòng` có màu cứng), §1.3 (trạng thái rỗng). `design.css` đã nạp cho mọi cửa sổ và modal đã theo design từ trước branch này.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `ConnectionProfileItem`, `DbProfileItem`, `ProfileCard.module.css` | `pages/s3/navbar/ConnectionProfileItem.tsx:17-102`, `pages/sql/navbar/DbProfileItem.tsx:75-127` | giao diện | medium | RG-F2-01 | R1.md |
| `S3HeaderButtonGroup`, `SqlHeaderButtonGroup`, `ConnectionProfiles`, `DbProfiles`, `DbTreeRow` | `pages/*/navbar/` | giao diện | medium | RG-F2-01, RG-F2-02 | R1.md |
| Trang bucket, object, transfer, drawer S3 | bs-1 §1.2 nhóm `pages/s3/` | giao diện | medium | RG-F3-01, RG-F3-02 | R1.md |
| `DataGrid`, `JsonDocumentList`, Mongo Grid/Tree (CSS) | `components/display/**` | giao diện, đường nóng cuộn | high | RG-F4-01 | R1.md |
| Trang SQL (editor, kết quả, TableStructure, tìm/thay) | bs-1 §1.2 nhóm `pages/sql/` | giao diện | medium | RG-F5-01 | R1.md |
| `SqlWorkspace`, `S3Workspace` (props `Splitter`) | `pages/sql/SqlWorkspace.tsx:78`, `pages/s3/S3Workspace.tsx:8` | giao diện | low | RG-F6-01 | `logs/design_workspaces/029-investigator.md` §2, §3 |

Splitter (029 §1–§2): `SqlWorkspace.tsx:78`, `S3Workspace.tsx:8` dùng mặc định Mantine (`lineSize` 2, thumb, nền `--mantine-color-body`) → dải 2px trắng (027); `ErdWorkspace.tsx:56-58` đã dùng hairline 1px, không thumb.

## Quyết định kỹ thuật
- Thẻ profile (Q2): nền `--ds-surface`, viền `--ds-hairline`, vạch trái rộng `0.25rem` màu profile, chữ `--ds-ink`. Profile chưa chọn màu dùng `DEFAULT_PROFILE_COLOR`. Vì chữ không còn nằm trên màu người dùng chọn nên bỏ hàm tính màu chữ bị lặp ở hai file.
- Ô trạng thái kết nối giữ xanh/đỏ, thêm nhãn cho trình đọc màn hình như hiện có — màu mang nghĩa trạng thái.
- Trạng thái rỗng và lỗi dùng một component chung `EmptyState`; không đổi điều kiện hiện.
- Không đổi chiều cao hàng của danh sách ảo: 88, 68, 32, 28 và `TAB_HEIGHT`. Mọi thay đổi padding phải nằm gọn trong chiều cao đang có — căn cứ: tiêu chí "chiều cao dòng khớp".
- Nút icon trong hàng và ô nhập (review 010 C1): `.ds-quiet.ds-quiet` ép `color: var(--ds-ink)` (`design.css:292-295`) nên không ghép được với `color="red"` của Mantine. Nút huỷ transfer (F3.4) dùng `ds-quiet` trung tính; nút bỏ file (F3.5) dùng `ds-quiet` cộng thuộc tính `data-danger` (màu `--ds-danger`, đã có ở cả hai theme, `design.css:57,74`). Không dùng `variant="subtle" color="red"`. Căn cứ: `plan.md` §4 dòng "Nút icon ở chỗ khác", F3.4–F3.5 đã duyệt; tiền lệ biến thể đỏ trên `ds-quiet` ở `WindowControls.module.css:2-5`.
- Dải chia sidebar/vùng tab (Q18): `SqlWorkspace`, `S3Workspace` dùng đúng ba props của `ErdWorkspace.tsx:56-58`, không thêm CSS. Không tô `--ds-accent` khi rê/kéo: ERD không có, thêm riêng hai nơi làm ba workspace lệch nhau, sửa ERD ngoài phạm vi Q18. Vùng nắm còn 1px như ERD; con trỏ `col-resize` vẫn báo vị trí. Dải editor/kết quả `SqlTabDetail` giữ nguyên, chỉ đo ở VF-DSW-04.
- Màu hàng mới, sửa, xoá của lưới: nền nhạt bằng `color-mix(in srgb, var(--mantine-color-<green|yellow|red>-filled) 14%, transparent)`, bỏ bóng trong và gradient; cột số hàng có thanh dọc `0.1875rem` cùng màu làm dấu thứ hai ngoài màu nền.

## Hợp đồng giữa các lớp
Không đổi Rust, Go, binding, message code, key i18n.

```ts
// components/display/EmptyState.tsx
type EmptyStateProps = {
  text: string;
  /** 'error' dùng màu lỗi và icon cảnh báo. Mặc định 'empty'. */
  kind?: 'empty' | 'error';
};
```

## Task frontend (react-frontend)
### F1: `EmptyState` và áp dụng (R1)
- Mục tiêu: mọi danh sách có cùng kiểu trạng thái rỗng, lỗi.
- File: `frontend/src/components/display/EmptyState.tsx` (tạo); `frontend/src/pages/s3/bucket/BucketListView.tsx`, `frontend/src/pages/s3/object/ObjectListView.tsx`, `frontend/src/pages/s3/navbar/ConnectionProfiles.tsx`, `frontend/src/pages/sql/navbar/DbProfiles.tsx`, `frontend/src/pages/sql/components/tableStructure/TableStructureDetail.tsx` (sửa)
- Bước thực hiện:
  1. `EmptyState`: `Stack align="center" gap="xs" p="md"`, `Text size="sm" c="var(--ds-muted)" ta="center" maw="30rem"`; `kind="error"` thêm icon `TriangleAlert` và chữ `var(--mantine-color-error)`.
  2. Thay các `Text c="dimmed"` ở vị trí bs-1 §1.3 bằng `EmptyState` với đúng chữ và điều kiện cũ. Không áp `EmptyState` (không phải trạng thái rỗng của danh sách, `logs/design_workspaces/003-investigator.md` §2): `SqlMessageList` (danh sách message); `HistoryModal.tsx:67-69` `label.emptyLbl` (giá trị rỗng của ô `destPath`); `pages/sql/components/sqlResult/SqlResultPanel.tsx:176-181` (nhánh rỗng trả `Loader` hoặc `null`, không có chữ).
  3. `TableStructureDetail`: chỗ hiện `loadError` dùng `kind="error"`.
- Tiêu chí xong: các màn trên hiện cùng cỡ chữ, màu, khoảng cách.

### F2: Navbar S3 và SQL (R1, Q2)
- Mục tiêu: hai navbar khớp nhau về thẻ, nhóm nút, khoảng cách.
- File (sửa): `frontend/src/components/display/{ProfileCard.module.css,StatusDot.tsx}`, `frontend/src/pages/s3/navbar/{ConnectionProfileItem,ConnectionProfiles,S3HeaderButtonGroup,S3Navbar}.tsx`, `frontend/src/pages/sql/navbar/{DbProfileItem,DbProfiles,DbTreeRow,SqlHeaderButtonGroup,SqlNavbar}.tsx`, `frontend/src/pages/sql/navbar/{DbProfiles,DbTreeRow}.module.css`
- Bước thực hiện:
  1. `ProfileCard.module.css`: thêm `.stripe` (phần tử `position: absolute; inset: 0 auto 0 0; width: 0.25rem; background-color: var(--profile-color)`), thẻ nền `--ds-surface`, viền `--ds-hairline`, hover nền `--ds-fill`, không bóng.
  2. Hai item: xoá `getProfileTextColor`, `getProfileBackground`; đặt `style={{ '--profile-color': profile.color || DEFAULT_PROFILE_COLOR }}`; chữ và icon theo token. Chữ phụ `--ds-muted`. Giữ `data-profile-key`, `role`, double click, menu chuột phải.
  3. Nút trong thẻ: `ActionIcon className="ds-quiet"`.
  4. Nhóm nút đầu navbar hai bên: cùng thứ tự Thêm, Import, các nút riêng; `ActionIcon` mặc định, `Group gap="xs"`, cùng padding `0.5rem`.
  5. `DbTreeRow.tsx:17-25`: mọi icon `--ds-muted`; database chưa mở thêm `opacity: 0.5`. Hàng dùng kiểu `.ds-row` (hover, `data-selected`), chiều cao giữ 28.
  6. Menu chuột phải: mục xoá giữ `color="red"`, bỏ chỉ số màu `red-6` cứng ở `DbProfiles.tsx:403,419,442` và `ConnectionProfiles.tsx:276,291`.
- Hành vi cũ phải giữ: RG-F2-01, RG-F2-02.
- Hiệu năng: `--profile-color` đặt bằng biến CSS inline, item vẫn `memo`; không thêm listener theo hàng.
- 3 cỡ giao diện: vạch màu và padding bằng rem; tên profile cắt bằng `TruncatedText`.
- Tiêu chí xong: đặt hai navbar cạnh nhau thấy cùng kích thước thẻ, nút, khoảng cách; màu profile chỉ ở vạch trái.

### F3: Trang S3 (R1)
- Mục tiêu: bucket, object, drawer, upload/download theo design.
- File (sửa): `frontend/src/common/theme/design.css`, `frontend/src/pages/s3/bucket/{BucketItem.tsx,page.module.css}`, `frontend/src/pages/s3/object/{ObjectItem.tsx,page.module.css}`, `frontend/src/pages/s3/components/{AwsProfileCombobox,BucketDetailDrawer,ObjectDetailDrawer,PolicyBadge,TabActionBar}.tsx`, `frontend/src/pages/s3/transfer/{TransferPanel,TransferRow}.tsx`, `frontend/src/pages/s3/transfer/uploader/UploaderItem.tsx`, `frontend/src/pages/s3/modals/connect/fields/{AuthOidcFields,FilePathField}.tsx`, `frontend/src/pages/s3/modals/delete/DeleteKeyList.tsx`, `frontend/src/pages/s3/modals/upload/{UploadFileList,UploadPickerModal}.tsx`; xoá `frontend/src/common/theme/tintedColor.ts`, `frontend/src/test/common/theme/tintedColor.test.ts`
- Còn phải làm (log 002 đã xong bước 1–3, 6): phần nút của bước 4 và bước 5 (review 010 C1). react-tester viết case F3 (bảng Case mới) trước.
- Bước thực hiện:
  1. Hai `page.module.css`: màu cứng → token; hàng đang chọn nền `color-mix(in srgb, var(--ds-accent) 12%, transparent)` và viền `--ds-accent`, hover `--ds-fill`. Giữ `LIST_ROW_HEIGHT`.
  2. `TabActionBar.tsx`: nút theo quy tắc thanh công cụ; nút xoá `color="red"`, bỏ `tintedColor`.
  3. Drawer: tiêu đề `ds-title` một dòng có tooltip, nút đóng `CloseButton`, nhãn trường `ds-label`.
  4. `TransferPanel`, `TransferRow`, `UploaderItem`: thanh tiến độ màu nhấn; xong thì xanh lá, lỗi thì đỏ (trạng thái). Nút icon trong hàng `ds-quiet` trung tính: nút `cancelAll` (`TransferPanel.tsx:30`) và nút huỷ của hàng (`TransferRow.tsx:63`) bỏ `variant="subtle" color="red"`, thêm `className="ds-quiet"`, giữ `size`, `tooltip`, `onClick`, `disabled` (khai báo như `SearchInput.tsx:59`).
  5. Nút bỏ file: nút `remove` (`UploadFileList.tsx:149`) và nút `clear` (`FilePathField.tsx:65-66`) bỏ `variant="subtle" color="red"`, thêm `className="ds-quiet"` và `data-danger`; giữ `size`, `tooltip`, `onClick`. `design.css`: ngay sau khối `.ds-quiet.ds-quiet` (dòng 292-295), **trước** rule disabled dòng 297 (để disabled vẫn thắng nhờ đứng sau), thêm:
     ```css
     /* Nút bỏ/xoá trong hàng hoặc ô nhập. */
     .ds-quiet.ds-quiet[data-danger] {
       color: var(--ds-danger);
     }
     ```
     và sau rule hover dòng 301-303 thêm `.ds-quiet.ds-quiet[data-danger]:hover:not(:disabled, [data-disabled]) { background-color: color-mix(in srgb, var(--ds-danger) 10%, transparent); }`. `AuthOidcFields.tsx` không có nút xoá trường; nút `oidcCancel` (`:187`) là nút Huỷ, giữ `ds-pill` `variant="outline"` theo `plan.md` §4, không thuộc bước này.
  6. `UploadPickerModal.tsx:278-285` nút `removeSelected`: bỏ `{...tintedColor('red', 'button')}` và import dòng 9; dùng `variant="light" color="red"` (theo `plan.md` §4 hàng "Thanh công cụ": nút xoá đỏ trên kiểu light; chỉ bỏ file khỏi danh sách chọn nên không phải kiểu xác nhận phá huỷ `filled`). Giữ `leftSection`, `onClick`, `disabled`, chữ. Sau đó xoá `tintedColor.ts` và `tintedColor.test.ts` (nơi dùng duy nhất, 003 §1).
- Hành vi cũ phải giữ: RG-F3-01, RG-F3-02.
- Tiêu chí xong: các file trên không còn mã màu, gradient, bóng.

### F4: Lưới dữ liệu và Mongo (R1)
- Mục tiêu: lưới theo design mà không chậm đi.
- File (sửa): `frontend/src/components/display/dataGrid/{DataGrid.tsx,DataGrid.module.css}`, `frontend/src/components/display/jsonList/JsonDocumentList.module.css`, `frontend/src/components/display/mongoView/{MongoDocumentView.tsx,MongoGrid.tsx,MongoGrid.module.css,MongoTree.tsx,MongoTree.module.css}`
- Bước thực hiện:
  1. `DataGrid.module.css:20-134`: màu cứng → token; tiêu đề cột nền `--ds-chrome`; bỏ gradient `:103` và bóng `:122,126,130` theo mục Quyết định.
  2. Vùng chọn ô: `color-mix` của `--ds-accent` 12%, viền ô đang chọn `--ds-accent`. Hàng/ô vừa có trạng thái (`.rowNew`, `.rowEdited`, `.rowDeleted`, `.cellEdited`) vừa được chọn phải hiện màu khác khi chỉ có trạng thái: selector ghép `.<trạng thái>.selected` đặt sau các rule trạng thái, trộn accent 12% lên màu trạng thái (review 010 B1).
  3. `MongoTree`, `MongoGrid`: chữ khoá `--ds-ink`, kiểu dữ liệu `--ds-muted`; màu giá trị theo kiểu dùng biến Mantine đang có. Nút xoá field giữ đỏ.
  4. Không dùng `backdrop-filter`, `filter`, `box-shadow` trong ô và hàng.
- Hành vi cũ phải giữ: RG-F4-01.
- Hiệu năng (verifier đo, không phải react-frontend): 10.000 dòng × ≥ 20 cột. Phần cố định:
  - Môi trường (Q17=A): đo trên exe portable WebView2 qua fixture desktop (`frontend/e2e/desktop.fixtures.ts:3-5,43-58`, `playwright.desktop.config.ts`, cần `s3b_db.dll`, màn hình Windows mở khoá). Fixture không chạy được (exe không lên, không nối được CDP) → đo cả hai bản trên Chromium web (`playwright.config.ts` + `server.mjs`), ghi lỗi của fixture và dòng "số đo Chromium, không phải WebView2" trong bảng. Bản trước và bản sau luôn đo cùng một môi trường, không trộn.
  - Dữ liệu: profile SQLite seed bằng `node:sqlite` như `e2e/sql.spec.ts:15,57-70`, bảng ≥ 20 cột × ≥ 10.000 hàng, `SELECT *` lấy trang 10.000 hàng.
  - Cách đo: trong `page.evaluate`, tăng `scrollTop` của phần tử cuộn (cha `[class*="_canvas_"]`, `sql.spec.ts:100-103`) mỗi `requestAnimationFrame` trong 5 giây, ghi hiệu `performance.now()` giữa các khung → FPS trung bình và khung dài nhất.
  - Lặp 3 lần mỗi bản, lấy trung vị; cỡ giao diện mặc định, theme sáng; ghi môi trường đo trong bảng.
  - Bản "trước": commit gốc của branch (`ef5dfa70`), xuất ra thư mục tạm ngoài repo bằng `git archive ef5dfa70 | tar -x -C <thư mục tạm>` rồi build ở đó giống cách build bản sau (cài `frontend/node_modules` trong thư mục tạm; dùng lại `s3b_db.dll` hiện có vì branch không đổi `rust/`). Không dùng lệnh git đổi branch, index hay cây làm việc (`checkout`, `switch`, `stash`, `worktree`).
  - Ngưỡng: FPS trung vị sau ≥ 95% trước; khung dài nhất sau ≤ 105% trước.
- 3 cỡ giao diện: chiều cao hàng 32 nhân `useUiScale` như hiện nay, không đổi.
- Tiêu chí xong (react-frontend): đã xong theo log 002. Bảng số đo là việc của verifier.

### F5: Trang SQL (R1)
- Mục tiêu: tab SQL, kết quả, TableStructure theo design.
- File (sửa): `frontend/src/pages/sql/components/{FindReplacePanel.tsx,SqlTabActionBar.tsx,SqlTabDetail.module.css,SqlTabLabel.module.css}`, `frontend/src/pages/sql/components/sqlEditor/sqlEditorTheme.ts`, `frontend/src/pages/sql/components/sqlResult/SqlMessageList.tsx`, `frontend/src/pages/sql/components/tableStructure/TableDataView.tsx`
- Bước thực hiện:
  1. `FindReplacePanel`: `className="ds-float"`, bỏ `shadow="md"`, nút icon `ds-quiet`, bo góc `--ds-radius-lg` (panel hai dòng không hợp dạng viên).
  2. `sqlEditorTheme.ts:28-50`: nền `--ds-surface`, cột số dòng `--ds-chrome`, vùng chọn `color-mix` của `--ds-accent`; popup gợi ý viền `--ds-hairline`, bỏ `boxShadow`.
  3. `SqlTabActionBar`: nút theo quy tắc thanh công cụ; nút Huỷ truy vấn giữ đỏ.
  4. `TableDataView`: màu cứng ở bs-1 §1.2 → token. Không đổi loại nút (branch `mongo_documents`).
  5. Khung vùng tab của `S3Workspace` và `SqlWorkspace`: cùng padding `0.25rem`, cùng props Splitter (đổi ở F6, giữ hai nơi giống nhau).
- Hành vi cũ phải giữ: RG-F5-01.
- Tiêu chí xong: grep `#[0-9a-f]{3,6}`, `rgba(`, `gradient`, `box-shadow`, `shadow=` trong `frontend/src` (trừ `design.css`, `test/`, hằng màu profile) ra 0.

### F6: Dải chia sidebar/vùng tab của SQL và S3 (R1, Q18)
- File (sửa): `frontend/src/pages/sql/SqlWorkspace.tsx`, `frontend/src/pages/s3/S3Workspace.tsx`
- Bước thực hiện:
  1. `SqlWorkspace.tsx:78`: `<Splitter h="100%">` → `<Splitter h="100%" lineSize={1} withHandle={false} handleColor="var(--ds-hairline)">`. Giữ nguyên hai `Splitter.Pane` (`defaultSize`, `min`, `p`) và nội dung.
  2. `S3Workspace.tsx:8`: đổi y hệt bước 1. Hai file phải có cùng bộ props (F5 bước 5).
- Không làm: không sửa `ErdWorkspace`, `SqlTabDetail`, `design.css`; không thêm `classNames`, `styles`, rule `:hover`/`[data-active]`.
- Hành vi cũ phải giữ: RG-F6-01 (kéo đổi độ rộng sidebar, double click đặt lại, `min`).
- Tiêu chí xong: ở cỡ mặc định dải rộng 1px, nền màu `--ds-hairline`, không thumb, ở SQL và S3, 2 theme.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| F1 | react-tester | `EmptyState` | `empty`, `error` |
| F2 | react-tester | hai item profile | có màu → `--profile-color` đúng; không màu → `DEFAULT_PROFILE_COLOR` |
| F3 | react-tester | nút `cancelAll` (`TransferPanel`), nút huỷ (`TransferRow`) | render item đang chạy → nút có class `ds-quiet`, không có `data-danger`; bấm → callback huỷ như cũ |
| F3 | react-tester | nút `remove` (`UploadFileList`), nút `clear` (`FilePathField`) | render có file/đường dẫn → nút có class `ds-quiet` và thuộc tính `data-danger`; bấm → bỏ file/xoá giá trị như cũ |
| F6 bước 1 | react-tester | `SqlWorkspace` (thêm vào file test sẵn có, chưa có thì tạo `frontend/src/test/pages/sql/SqlWorkspace.test.tsx`; mock `SqlNavbar`, `SqlTabPage` như các test trang khác) | render với Mantine thật → biến CSS Mantine của Splitter có `--splitter-handle-color: var(--ds-hairline)` và `--splitter-line-size` là giá trị `rem(1)` (không phải `rem(2)`); không có phần tử `.mantine-Splitter-thumb` |
| F6 bước 2 | react-tester | `S3Workspace` (`test/pages/s3/S3Workspace.test.tsx`) | như dòng trên |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-F2-01 | react-tester | `ConnectionProfiles`, `DbProfiles` | 3 profile, 1 đã kết nối | click, double click, chuột phải | chọn, kết nối, menu đủ mục cũ |
| RG-F2-02 | react-tester | `DbTreeRow` | node mỗi loại | click, double click | `onSelect`, `onOpenTable`, `onOpenDatabase` như cũ |
| RG-F3-01 | react-tester | `ObjectListView`, `BucketListView` | 200 mục, 2 trang | chọn, Ctrl, Shift, cuộn cuối | vùng chọn và tải trang kế như cũ |
| RG-F3-02 | react-tester | `TransferPanel` | item chạy, xong, lỗi | render, huỷ | nhãn và nút như cũ |
| RG-F3-03 | react-tester | `UploadPickerModal` nút `removeSelected` | 3 file, chọn 2 | lúc chưa chọn; chọn 2 rồi bấm | chưa chọn → disabled; bấm → bỏ đúng 2 file, chữ `(n)` cập nhật; nút có `color="red"` kiểu light |
| RG-F4-01 | react-tester | `DataGrid`, `MongoGrid`, `MongoTree` | 1.000 hàng | chọn ô, sửa, hàng mới/xoá | `data-*`, class `row*`, callback như cũ |
| RG-F5-01 | react-tester | `SqlTabDetail`, `SqlResultPanel`, `FindReplacePanel` | như test sẵn có | chạy, tìm, thay | như cũ |
| RG-F6-01 | react-tester | `SqlWorkspace`, `S3Workspace` | như case F6 | render | đúng 2 pane (`.mantine-Splitter-pane`), sidebar ở pane 1, trang tab ở pane 2 (như `S3Workspace.test.tsx:15-18`); đúng một `role="separator"`; với `SqlWorkspace` trước khi `tabsReady` vẫn hiện `Loader` ở pane 2 |

- Kéo dải đổi độ rộng sidebar (jsdom không có layout) kiểm ở VF-DSW-07.
- Test cũ phải pass nguyên trạng: `test/pages/s3/**`, `test/pages/sql/**`, `test/components/display/**`, `test/pages/erd/components/ErdWorkspace.test.tsx`, trừ case dưới.
- Test cũ được phép sửa theo plan (15 case đỏ ở log 002 §Test cũ cần cập nhật); chỉ đổi giá trị mong đợi, giữ thao tác và các assertion khác:
  - `DbTreeRow.test.tsx`, 3 case icon (màu theo loại, `dimmed`/violet) → `stroke` `var(--ds-muted)`; database chưa mở có `opacity: 0.5` (R1).
  - `ConnectionProfileItem.test.tsx` (display), 4 case "matching text color", "profile color as background" → chữ `var(--ds-ink)`, nền trung tính, `--profile-color` trên thẻ (Q2).
  - `ConnectionProfiles.test.tsx`, 3 case "text color" → như trên (Q2).
  - `DbProfileItem.test.tsx`: các case kiểm màu chữ/nền thẻ còn lại trong 15 case → như trên (Q2).
  - `sqlEditorTheme.test.ts` "uses only theme variables": chấp nhận `color-mix(...)` chỉ chứa `var(--ds-*)` cho vùng chọn.
  - `UploadPickerModal` (test sẵn có, nếu có case kiểm style của `tintedColor`) → `color="red"` kiểu light (F3 bước 6).
  - `tintedColor.test.ts`: xoá cùng hàm.

## Checklist verifier
- [ ] coverage include: mọi file `.tsx`/`.ts` đã sửa.
- [ ] Bảng đo cuộn của F4: cột môi trường (WebView2, hoặc Chromium kèm lỗi fixture và ghi "không phải WebView2"), commit/bản, 3 lần trước, 3 lần sau, trung vị FPS và khung dài nhất, kết luận đạt ngưỡng ở F4. Không đo được ở cả hai môi trường → BLOCKED kèm lỗi.
- [ ] Không còn `tintedColor` trong `frontend/src`.
- [ ] Lệnh grep ở tiêu chí xong của F5 ra 0.
- [ ] Annotation VF-DSW-04 (Q2) có số đo dải editor/kết quả của tab query; VF-DSW-07 có số đo dải sidebar của SQL và S3 ở 2 theme.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-DSW-01 | R1 | Profile S3 và SQL cùng màu đỏ, đặt ảnh cạnh nhau → thẻ trung tính, vạch trái đỏ, kích thước thẻ và nhóm nút bằng nhau | auto-ui | `s3`, `db` |
| VF-DSW-02 | R1 | Duyệt bucket, object, chọn nhiều, mở hai drawer → đúng kiểu, không tràn ở 3 cỡ, 2 theme | auto-ui | `s3` |
| VF-DSW-03 | R1 | Upload một file, mở tiến độ → thanh tiến độ và trạng thái đúng màu nghĩa | auto-ui | `s3` |
| VF-DSW-04 | R1 | Mở bảng PostgreSQL, thêm, sửa, đánh dấu xoá hàng → ba trạng thái phân biệt được ở 2 theme. B1: chọn hàng mới; kéo hoặc Shift+click chọn vùng ≥ 2 ô chứa ô đã sửa (click đơn chỉ đặt `.focused`, không `.selected`: `DataGrid.tsx:390-402`) → nền khác lúc chưa chọn, ở 2 theme. Q2 (review 010): ở tab query có editor, đo dải editor/kết quả của `SqlTabDetail` (`role="separator"` nằm trong vùng tab, không lấy Divider của sidebar) → ghi annotation kích thước, màu viền trên/dưới, kèm ảnh; đạt khi viền có màu `--ds-hairline` khác nền editor, ở 2 theme | auto-ui | `db` |
| VF-DSW-05 | R1 | Mở collection MongoDB dạng Grid, Tree, JSON → chữ dữ liệu cùng màu với ô dữ liệu lưới SQL, viền giống lưới SQL. Mẫu Grid: ô dữ liệu (không phải cột số hàng); mẫu Tree, JSON: chữ tên field nằm trong vùng dữ liệu của view đó (không lấy chữ đầu tiên trong `main`, không so giá trị vì giá trị tô màu theo kiểu, F4 bước 3) | auto-ui | `db` |
| VF-DSW-06 | R1 | Danh sách rỗng: không profile, bucket rỗng, ô tìm không khớp → cùng một kiểu | auto-ui | `s3` |
| VF-DSW-07 | R1, Q18 | Vào SQL, rồi S3, ở 2 theme, cỡ mặc định: dải giữa sidebar và vùng tab (`role="separator"` `aria-orientation="horizontal"`, 027) → rộng 1px, nền màu `--ds-hairline` khác nền body, không thumb; kéo dải sang phải 100px → sidebar rộng thêm, thả ra giữ độ rộng mới | auto-ui | `db`, `s3` |

Ghi chú cho e2e-writer (029 §4): tab query cho Q2 luôn tạo bằng nút "Add tab" (`TabStrip.tsx:205`), không dựa vào tab đầu (state khôi phục từ `tabs.json` chưa xác minh). `aria-orientation` của dải `SqlTabDetail` chưa xác minh: tự đọc `use-splitter.mjs` quanh dòng 519 trước khi lọc theo nó, hoặc chọn separator nằm bên phải dải sidebar.

## Checklist review
- [ ] bất biến: chiều cao hàng khai báo và chiều cao thật bằng nhau ở 3 cỡ; hàng ảo vẫn `memo`.
- [ ] không `backdrop-filter`, bóng trong hàng hay ô.
- [ ] nút icon trong hàng và ô nhập của F3 không còn `variant="subtle" color="red"`; chỉ nút bỏ file có `data-danger`; `[data-danger]` không đè màu disabled.
- [ ] không được đổi: hook, store, luồng IPC, hằng chiều cao, nội dung chữ.
- [ ] F6: hai workspace cùng ba props với `ErdWorkspace.tsx:56-58`; không đổi pane, ERD, `SqlTabDetail`, CSS.

## Tiêu chí xong của branch
- [ ] S3, SQL, ERD cùng màu, bo góc, cỡ chữ, viền; không bóng, không gradient.
- [ ] Cuộn danh sách lớn không chậm hơn trước quá 5%.
- [ ] Dải chia sidebar/vùng tab của S3, SQL giống ERD: 1px `--ds-hairline`, không thumb, kéo được.
