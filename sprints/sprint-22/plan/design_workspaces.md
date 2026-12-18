# Plan SP-22/design_workspaces (R1 phần S3, SQL, lưới dữ liệu)

- Câu trả lời liên quan: Q1=A, Q2=A, Q3=A
- Hợp đồng dùng chung cần đọc thêm: `plan.md` mục 4 (quy tắc kiểu nút, class `ds-*`)

## Thứ tự chạy
- Tuần tự: F1 → F2 → F3 → F4 → F5 → react-tester. Không song song: F2–F5 đều dùng component của F1.

## Hiện trạng và bảng tác động
Căn cứ: `investigation/R1.md`, `investigation/bs-1.md` §1.2 (danh sách `file:dòng` có màu cứng), §1.3 (trạng thái rỗng). `design.css` đã nạp cho mọi cửa sổ và modal đã theo design từ trước branch này.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `ConnectionProfileItem`, `DbProfileItem`, `ProfileCard.module.css` | `pages/s3/navbar/ConnectionProfileItem.tsx:17-102`, `pages/sql/navbar/DbProfileItem.tsx:75-127` | giao diện | medium | RG-F2-01 | R1.md |
| `S3HeaderButtonGroup`, `SqlHeaderButtonGroup`, `ConnectionProfiles`, `DbProfiles`, `DbTreeRow` | `pages/*/navbar/` | giao diện | medium | RG-F2-01, RG-F2-02 | R1.md |
| Trang bucket, object, transfer, drawer S3 | bs-1 §1.2 nhóm `pages/s3/` | giao diện | medium | RG-F3-01, RG-F3-02 | R1.md |
| `DataGrid`, `JsonDocumentList`, Mongo Grid/Tree (CSS) | `components/display/**` | giao diện, đường nóng cuộn | high | RG-F4-01 | R1.md |
| Trang SQL (editor, kết quả, TableStructure, tìm/thay) | bs-1 §1.2 nhóm `pages/sql/` | giao diện | medium | RG-F5-01 | R1.md |

## Quyết định kỹ thuật
- Thẻ profile (Q2): nền `--ds-surface`, viền `--ds-hairline`, vạch trái rộng `0.25rem` màu profile, chữ `--ds-ink`. Profile chưa chọn màu dùng `DEFAULT_PROFILE_COLOR`. Vì chữ không còn nằm trên màu người dùng chọn nên bỏ hàm tính màu chữ bị lặp ở hai file.
- Ô trạng thái kết nối giữ xanh/đỏ, thêm nhãn cho trình đọc màn hình như hiện có — màu mang nghĩa trạng thái.
- Trạng thái rỗng và lỗi dùng một component chung `EmptyState`; không đổi điều kiện hiện.
- Không đổi chiều cao hàng của danh sách ảo: 88, 68, 32, 28 và `TAB_HEIGHT`. Mọi thay đổi padding phải nằm gọn trong chiều cao đang có — căn cứ: tiêu chí "chiều cao dòng khớp".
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
- File: `frontend/src/components/display/EmptyState.tsx` (tạo); `frontend/src/pages/s3/bucket/BucketListView.tsx`, `frontend/src/pages/s3/object/ObjectListView.tsx`, `frontend/src/pages/s3/navbar/ConnectionProfiles.tsx`, `frontend/src/pages/sql/navbar/DbProfiles.tsx`, `frontend/src/pages/s3/modals/history/HistoryModal.tsx`, `frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx`, `frontend/src/pages/sql/components/tableStructure/TableStructureDetail.tsx` (sửa)
- Bước thực hiện:
  1. `EmptyState`: `Stack align="center" gap="xs" p="md"`, `Text size="sm" c="var(--ds-muted)" ta="center" maw="30rem"`; `kind="error"` thêm icon `TriangleAlert` và chữ `var(--mantine-color-error)`.
  2. Thay các `Text c="dimmed"` ở vị trí bs-1 §1.3 bằng `EmptyState` với đúng chữ và điều kiện cũ. `SqlMessageList` không đổi (danh sách message, không phải trạng thái rỗng).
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
- File (sửa): `frontend/src/pages/s3/bucket/{BucketItem.tsx,page.module.css}`, `frontend/src/pages/s3/object/{ObjectItem.tsx,page.module.css}`, `frontend/src/pages/s3/components/{AwsProfileCombobox,BucketDetailDrawer,ObjectDetailDrawer,PolicyBadge,TabActionBar}.tsx`, `frontend/src/pages/s3/transfer/{TransferPanel,TransferRow}.tsx`, `frontend/src/pages/s3/transfer/uploader/UploaderItem.tsx`, `frontend/src/pages/s3/modals/connect/fields/{AuthOidcFields,FilePathField}.tsx`, `frontend/src/pages/s3/modals/delete/DeleteKeyList.tsx`, `frontend/src/pages/s3/modals/upload/UploadFileList.tsx`, `frontend/src/common/theme/tintedColor.ts`
- Bước thực hiện:
  1. Hai `page.module.css`: màu cứng → token; hàng đang chọn nền `color-mix(in srgb, var(--ds-accent) 12%, transparent)` và viền `--ds-accent`, hover `--ds-fill`. Giữ `LIST_ROW_HEIGHT`.
  2. `TabActionBar.tsx`: nút theo quy tắc thanh công cụ; nút xoá `color="red"`, bỏ `tintedColor`.
  3. Drawer: tiêu đề `ds-title` một dòng có tooltip, nút đóng `CloseButton`, nhãn trường `ds-label`.
  4. `TransferPanel`, `TransferRow`, `UploaderItem`: thanh tiến độ màu nhấn; xong thì xanh lá, lỗi thì đỏ (trạng thái). Nút icon trong hàng `ds-quiet`.
  5. Nút xoá trường ở `AuthOidcFields.tsx:187`, `FilePathField.tsx:65`, nút xoá ở `UploadFileList`: `ds-quiet`, màu đỏ khi là thao tác bỏ file.
  6. `tintedColor.ts`: khi không còn nơi dùng thì xoá cùng test của nó.
- Hành vi cũ phải giữ: RG-F3-01, RG-F3-02.
- Tiêu chí xong: các file trên không còn mã màu, gradient, bóng.

### F4: Lưới dữ liệu và Mongo (R1)
- Mục tiêu: lưới theo design mà không chậm đi.
- File (sửa): `frontend/src/components/display/dataGrid/{DataGrid.tsx,DataGrid.module.css}`, `frontend/src/components/display/jsonList/JsonDocumentList.module.css`, `frontend/src/components/display/mongoView/{MongoDocumentView.tsx,MongoGrid.tsx,MongoGrid.module.css,MongoTree.tsx,MongoTree.module.css}`
- Bước thực hiện:
  1. `DataGrid.module.css:20-134`: màu cứng → token; tiêu đề cột nền `--ds-chrome`; bỏ gradient `:103` và bóng `:122,126,130` theo mục Quyết định.
  2. Vùng chọn ô: `color-mix` của `--ds-accent` 12%, viền ô đang chọn `--ds-accent`.
  3. `MongoTree`, `MongoGrid`: chữ khoá `--ds-ink`, kiểu dữ liệu `--ds-muted`; màu giá trị theo kiểu dùng biến Mantine đang có. Nút xoá field giữ đỏ.
  4. Không dùng `backdrop-filter`, `filter`, `box-shadow` trong ô và hàng.
- Hành vi cũ phải giữ: RG-F4-01.
- Hiệu năng: 10.000 dòng × 20 cột. Đo bằng Performance của WebView2: cuộn liên tục 5 giây, ghi số khung hình trung bình và thời gian khung dài nhất, trước (commit gốc của branch) và sau. Sau không kém trước quá 5%.
- 3 cỡ giao diện: chiều cao hàng 32 nhân `useUiScale` như hiện nay, không đổi.
- Tiêu chí xong: bảng số đo trước/sau trong log đạt ngưỡng.

### F5: Trang SQL (R1)
- Mục tiêu: tab SQL, kết quả, TableStructure theo design.
- File (sửa): `frontend/src/pages/sql/components/{FindReplacePanel.tsx,SqlTabActionBar.tsx,SqlTabDetail.module.css,SqlTabLabel.module.css}`, `frontend/src/pages/sql/components/sqlEditor/sqlEditorTheme.ts`, `frontend/src/pages/sql/components/sqlResult/SqlMessageList.tsx`, `frontend/src/pages/sql/components/tableStructure/TableDataView.tsx`
- Bước thực hiện:
  1. `FindReplacePanel`: `className="ds-float"`, bỏ `shadow="md"`, nút icon `ds-quiet`, bo góc `--ds-radius-lg` (panel hai dòng không hợp dạng viên).
  2. `sqlEditorTheme.ts:28-50`: nền `--ds-surface`, cột số dòng `--ds-chrome`, vùng chọn `color-mix` của `--ds-accent`; popup gợi ý viền `--ds-hairline`, bỏ `boxShadow`.
  3. `SqlTabActionBar`: nút theo quy tắc thanh công cụ; nút Huỷ truy vấn giữ đỏ.
  4. `TableDataView`: màu cứng ở bs-1 §1.2 → token. Không đổi loại nút (branch `mongo_documents`).
  5. Khung vùng tab của `S3Workspace` và `SqlWorkspace`: cùng padding `0.25rem`, cùng độ rộng Splitter như hiện có.
- Hành vi cũ phải giữ: RG-F5-01.
- Tiêu chí xong: grep `#[0-9a-f]{3,6}`, `rgba(`, `gradient`, `box-shadow`, `shadow=` trong `frontend/src` (trừ `design.css`, `test/`, hằng màu profile) ra 0.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| F1 | react-tester | `EmptyState` | `empty`, `error` |
| F2 | react-tester | hai item profile | có màu → `--profile-color` đúng; không màu → `DEFAULT_PROFILE_COLOR` |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-F2-01 | react-tester | `ConnectionProfiles`, `DbProfiles` | 3 profile, 1 đã kết nối | click, double click, chuột phải | chọn, kết nối, menu đủ mục cũ |
| RG-F2-02 | react-tester | `DbTreeRow` | node mỗi loại | click, double click | `onSelect`, `onOpenTable`, `onOpenDatabase` như cũ |
| RG-F3-01 | react-tester | `ObjectListView`, `BucketListView` | 200 mục, 2 trang | chọn, Ctrl, Shift, cuộn cuối | vùng chọn và tải trang kế như cũ |
| RG-F3-02 | react-tester | `TransferPanel` | item chạy, xong, lỗi | render, huỷ | nhãn và nút như cũ |
| RG-F4-01 | react-tester | `DataGrid`, `MongoGrid`, `MongoTree` | 1.000 hàng | chọn ô, sửa, hàng mới/xoá | `data-*`, class `row*`, callback như cũ |
| RG-F5-01 | react-tester | `SqlTabDetail`, `SqlResultPanel`, `FindReplacePanel` | như test sẵn có | chạy, tìm, thay | như cũ |

- Test cũ phải pass nguyên trạng: `test/pages/s3/**`, `test/pages/sql/**`, `test/components/display/**`, trừ case dưới.
- Test cũ được phép sửa theo plan: case kiểm màu nền/chữ của thẻ profile (`ConnectionProfileItem.test.tsx`, `DbProfileItem.test.tsx`): tô cả thẻ → vạch trái (Q2); case kiểm `KIND_ICON` trong `DbTreeRow.test.tsx`: màu theo loại → một màu (R1); `sqlEditorTheme.test.ts`: giá trị màu; `tintedColor.test.ts`: xoá cùng hàm.

## Checklist verifier
- [ ] coverage include: mọi file `.tsx`/`.ts` đã sửa.
- [ ] Bảng đo cuộn của F4 có số trước và sau.
- [ ] Lệnh grep ở tiêu chí xong của F5 ra 0.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-DSW-01 | R1 | Profile S3 và SQL cùng màu đỏ, đặt ảnh cạnh nhau → thẻ trung tính, vạch trái đỏ, kích thước thẻ và nhóm nút bằng nhau | auto-ui | `s3`, `db` |
| VF-DSW-02 | R1 | Duyệt bucket, object, chọn nhiều, mở hai drawer → đúng kiểu, không tràn ở 3 cỡ, 2 theme | auto-ui | `s3` |
| VF-DSW-03 | R1 | Upload một file, mở tiến độ → thanh tiến độ và trạng thái đúng màu nghĩa | auto-ui | `s3` |
| VF-DSW-04 | R1 | Mở bảng PostgreSQL, thêm, sửa, đánh dấu xoá hàng → ba trạng thái phân biệt được ở 2 theme | auto-ui | `db` |
| VF-DSW-05 | R1 | Mở collection MongoDB dạng Grid, Tree, JSON → cùng màu chữ, viền với lưới SQL | auto-ui | `db` |
| VF-DSW-06 | R1 | Danh sách rỗng: không profile, bucket rỗng, ô tìm không khớp → cùng một kiểu | auto-ui | `s3` |

## Checklist review
- [ ] bất biến: chiều cao hàng khai báo và chiều cao thật bằng nhau ở 3 cỡ; hàng ảo vẫn `memo`.
- [ ] không `backdrop-filter`, bóng trong hàng hay ô.
- [ ] không được đổi: hook, store, luồng IPC, hằng chiều cao, nội dung chữ.

## Tiêu chí xong của branch
- [ ] S3, SQL, ERD cùng màu, bo góc, cỡ chữ, viền; không bóng, không gradient.
- [ ] Cuộn danh sách lớn không chậm hơn trước quá 5%.
