# Plan SP-22/design_base (R1 phần nền và modal, R8 mục tiêu đề modal và nút lịch sử)

- Câu trả lời liên quan: Q1=A, Q3=A
- Hợp đồng dùng chung cần đọc thêm: `plan.md` mục 4 (quy tắc kiểu nút, class `ds-*`)
- Điều kiện trước khi code: người dùng đã dán đoạn ở `sprints/sprint-22/logs/frontend-md-thay-the.md` vào `docs/conventions/frontend.md`. Chưa dán thì dừng và báo orchestrator.

## Thứ tự chạy
- Tuần tự: F1 → F2 → F3 → F4 → F5 → F6 → react-tester. Không song song.

## Hiện trạng và bảng tác động
Căn cứ: `investigation/R1.md`; `investigation/bs-1.md` §1.1 (footer từng modal), §1.2 (file có màu cứng); `investigation.md` §8.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `design.css` (`--ds-nav*`, `.ds-nav`), `main.tsx` | `common/theme/design.css:26-45`, `main.tsx` | giao diện toàn app | medium | RG-F1-01 | R1.md |
| `MainLayout` | `components/layouts/MainLayout.tsx:120-160` | giao diện, ẩn nút lịch sử ở SQL | medium | RG-F2-01, RG-F2-02 | R1.md "Test sẵn có" |
| `WindowControls`, `CloseButton` | `components/layouts/window/WindowControls.tsx`, `components/buttons/CloseButton.tsx` | giao diện | low | RG-F2-03 | R1.md |
| `ErdApp` (nav) | `pages/erd/ErdApp.tsx:1,28`, `ErdApp.module.css:22-30` | giao diện | low | RG-F2-04 | R1.md |
| 19 modal (header, footer) | bs-1 §1.1 | bố cục, kiểu nút | high | RG-F3-01, RG-F4-01..04 | bs-1 §1.1 |
| `modalColors.ts`, `modalLayout.ts` | `components/modals/` | bỏ hằng không dùng | low | RG-F4-04 | R1.md |
| Tab, ô nhập, toast dùng chung | bs-1 §1.2 nhóm `components/inputs`, `components/tabs`, `AppToaster.tsx` | giao diện | low | RG-F5-01 | R1.md |
| `AppToaster`, `GroupRow` (bộ đếm upload) | `components/layouts/AppToaster.tsx:6-12`, `pages/s3/modals/upload/UploadFileList.tsx:79-93` | giao diện | low | RG-F5-02, RG-F5-03 | bs-6, bảng assertion |
| `DeleteResultModal` (badge kết quả) | `pages/s3/modals/delete/DeleteResultModal.tsx:51-60` | giao diện | low | RG-F4-05 | bs-6, bảng assertion |

## Quyết định kỹ thuật
- `design.css` import **một lần** trong `frontend/src/main.tsx`, là dòng import CSS cuối cùng; bỏ import ở `ErdApp.tsx:1`.
- Chiều cao thanh tiêu đề là biến dùng chung `--ds-nav-height` ở `:root`, để `AppShell` và `.ds-nav` luôn bằng nhau. Trạng thái phóng to đặt trên `<html>` bằng thuộc tính, không dùng `:root:has(...)` vì trình duyệt phải tính lại kiểu mỗi lần lưới ảo đổi DOM.
- Header modal là một component dùng chung 3 cột: cột trái và phải cùng `minmax(2.25rem, 1fr)`, cột giữa `minmax(0, auto)`. Tiêu đề ngắn thì ở chính giữa; dài thì cắt, không thể đè nút đóng.
- Footer mọi modal dùng `<Group p="0.5rem" justify="space-between" wrap="nowrap">` theo `frontend.md`, kể cả `CreateForeignKeyModal`.
- `HistoryModal`: nút duy nhất đang ghi "Cancel" nhưng chỉ đóng → nhãn `common:button.close`, kiểu `ds-pill outline`.
- `AppToaster` giữ `richColors` để phân biệt trạng thái, dùng viền `--ds-hairline`, đổi bo góc và bỏ bóng.

## Hợp đồng giữa các lớp
Không đổi Rust, Go, binding, message code, key i18n.

Chữ ký component mới:
```ts
// components/modals/header/ModalHeader.tsx
type ModalHeaderProps = {
  title: string;
  icon?: ReactNode;
  onClose: () => void;
  /** Vô hiệu nút X (đang gửi). */
  closeDisabled?: boolean;
  /** Ẩn nút X; cột phải vẫn giữ chỗ để tiêu đề không lệch. */
  hideClose?: boolean;
};
```

## Task frontend (react-frontend)
### F1: Nạp design.css cho cửa sổ chính và chốt token thanh tiêu đề (R1)
- Mục tiêu: cửa sổ chính dùng cùng token với ERD; nav đen ở cả hai theme.
- File: `frontend/src/main.tsx` (sửa), `frontend/src/common/theme/design.css` (sửa), `frontend/src/pages/erd/ErdApp.tsx` (sửa), `frontend/src/style.css` (sửa)
- Bước thực hiện:
  1. `main.tsx`: thêm `import '@/common/theme/design.css'` sau mọi import CSS khác. `ErdApp.tsx`: bỏ dòng 1.
  2. `design.css` mục 1, khối `:root`: thêm `--ds-nav: #000`, `--ds-nav-ink: #fff`, `--ds-nav-muted: #a1a1a6`, `--ds-nav-active: #333336`, `--ds-nav-hover: #1d1d1f`, `--ds-window-border: 1px`, `--ds-nav-height: calc(round(nearest, 2.75rem, 2px) + var(--ds-window-border))`. Xoá `--ds-nav`, `--ds-nav-active` và comment "Tạm giống" ở hai khối theme.
  3. Thêm `:root[data-window-maximised] { --ds-window-border: 0px }`; bỏ khai báo biến này trong `.ds-nav` và rule `.ds-nav:has([data-maximised])`.
  4. `.ds-nav`: `height: var(--ds-nav-height)`, `color: var(--ds-nav-ink)`. Thêm trong `.ds-nav`: `.ds-quiet.ds-quiet` màu `--ds-nav-ink`, hover nền `--ds-nav-hover`, bị khoá màu `--ds-nav-muted`, `aria-pressed="true"` nền `--ds-nav-active`. Viền focus trong nav dùng `--mantine-color-blue-4` để thấy rõ trên nền đen.
  5. `style.css`: bỏ khai báo màu, bóng, bo góc trùng với token. Giữ khai báo font và cỡ chữ.
- Không được làm: thêm mã màu ở file khác `design.css`.
- Tiêu chí xong: cả hai cửa sổ có `getComputedStyle(document.documentElement).getPropertyValue('--ds-nav')` là `#000` ở hai theme; không còn chữ "Tạm" trong `design.css`.

### F2: Thanh tiêu đề (R1, R8 nút lịch sử)
- Mục tiêu: thanh tiêu đề cửa sổ chính giống ERD; chế độ SQL không có nút lịch sử.
- File: `frontend/src/components/layouts/MainLayout.tsx`, `MainLayout.module.css`, `frontend/src/components/layouts/window/WindowControls.tsx`, `frontend/src/components/buttons/CloseButton.tsx`, `CloseButton.module.css`, `frontend/src/pages/erd/ErdApp.module.css` (sửa); `frontend/src/components/layouts/window/WindowControls.module.css` (tạo)
- Bước thực hiện:
  1. `MainLayout`: `header={{ height: 'var(--ds-nav-height)' }}`; `AppShell.Header withBorder={false}`; `Group` ngoài thành `className="ds-nav" wrap="nowrap"`, bỏ `h`, `px`, `backgroundColor: INFO_BG_COLOR`, giữ `--wails-draggable` và `onDoubleClick`. Logo dùng kích thước `round(nearest, 1.25rem, 2px)` như `.logo` của ERD.
  2. Nút Settings, lịch sử: `ActionIcon className="ds-quiet"`, bỏ `tintedColor`. Nút lịch sử render khi `mode === 'S3'`.
  3. `SegmentedControl` chọn chế độ: trong `MainLayout.module.css` thêm class cho `root` (nền `--ds-nav-active`), `indicator` (nền `--ds-nav-ink`), `label` (màu `--ds-nav-ink`; mục đang chọn màu `--ds-nav`).
  4. `.sqlDrop` trong `MainLayout.module.css`: màu indigo → `--ds-accent`.
  5. `WindowControls`: ba nút `className="ds-quiet"`; nút đóng thêm class của `WindowControls.module.css`: hover nền `--mantine-color-red-filled`, chữ trắng. Trong `syncState`, đặt hoặc bỏ thuộc tính `data-window-maximised` trên `document.documentElement` theo kết quả; cleanup thì bỏ. Giữ `data-maximised` trên `Group`.
  6. `CloseButton`: mặc định `className="ds-quiet"` trung tính, bỏ `tintedColor` và rule hover đỏ; giữ `size="md"` mặc định, icon `1rem`.
  7. `ErdApp.module.css`: `.tab` màu `--ds-nav-ink`, hover nền `--ds-nav-hover`, `[data-active]` nền `--ds-nav-active`; `.close:hover` trộn từ `--ds-nav-ink`.
- Hành vi cũ phải giữ: RG-F2-01 tới RG-F2-04.
- 3 cỡ giao diện: chiều cao lấy từ `--ds-nav-height` (px chẵn); tên app và `SegmentedControl` `flexShrink: 0`, không xuống dòng ở 1024px với cả 7 ngôn ngữ.
- Tiêu chí xong: hai cửa sổ có cùng chiều cao, màu, nút; SQL không có nút lịch sử và không để khoảng trống; quay lại S3 thì nút hiện lại.

### F3: Component `ModalHeader` (R1, R8 tiêu đề modal)
- Mục tiêu: một nơi duy nhất định vị icon, tiêu đề và nút đóng của modal.
- File: `frontend/src/components/modals/header/ModalHeader.tsx`, `ModalHeader.module.css` (tạo)
- Bước thực hiện:
  1. `Modal.Header` với `px="0.5rem" py="0.375rem" mih="2.75rem"`, `display: grid`, cột như mục Quyết định.
  2. Cột giữa: `Group gap="xs" wrap="nowrap" miw={0}` gồm `icon` (bọc trong khung `flex-shrink: 0`) và `Modal.Title className="ds-title"` chứa `TruncatedText` hiện `title` một dòng, dài thì `…` và có tooltip.
  3. Cột phải: `CloseButton tooltip={t('common:button.close')}` căn phải, `disabled={closeDisabled}`; `hideClose` thì không render nút.
- 3 cỡ giao diện: mọi kích thước bằng rem; icon `1.25rem`.
- Tiêu chí xong: tiêu đề 200 ký tự trong modal rộng 25rem vẫn một dòng, có `…`, không chồng lên nút X.

### F4: Áp dụng cho mọi modal (R1, R8)
- Mục tiêu: 19 modal dùng `ModalHeader` và footer theo `plan.md` mục 4.
- File (sửa): 19 file ở cột đầu của `investigation/bs-1.md` §1.1, `frontend/src/components/modals/modalColors.ts`, `frontend/src/components/modals/modalLayout.ts`, `frontend/src/pages/s3/modals/upload/UploadPickerModal.module.css`, `frontend/src/pages/s3/modals/connect/fields/AuthOidcFields.tsx`
- Bước thực hiện:
  1. Mỗi modal: thay `Modal.Header` cùng khối `position: absolute` bằng `<ModalHeader title icon onClose closeDisabled hideClose />`. Icon và màu icon giữ như cột "Header" của bảng; modal đang không icon thì không thêm. `DeleteBucketModal` và `ExportProfileModal` khi đang chạy dùng `hideClose`; `ImportPasswordModal` dùng `closeDisabled`.
  2. Footer: nút Huỷ `className="ds-pill" variant="outline"`, bỏ `color="red"`, bên trái. Nút huỷ đăng nhập OIDC trong `AuthOidcFields` cùng kiểu, giữ vị trí. Nút hành động chính `className="ds-pill" variant="filled"`. Nút phụ (Reset, Apply, Discard, nút phụ của `SqlFileChoiceModal`, Test connection) `className="ds-pill" variant="outline"`, bỏ `tintedColor`.
  3. Nút phá huỷ `filled` + `color="red"`: `DeleteBucketModal` (đang xanh), `DeleteConfirmModal`. `ConfirmModal` type `warning` giữ nút OK màu nhấn vì dùng cho cả việc không xoá.
  4. `ConnectModal`: không thêm nút Huỷ (giữ luồng cũ). `HistoryModal` theo mục Quyết định. `CreateForeignKeyModal` chuyển sang `ModalHeader`, bỏ padding riêng của footer.
  5. `DateTimePickerModal`: header Mantine thường → `ModalHeader`.
  6. `modalColors.ts`: xoá hằng nền `INFO_BG_COLOR`, `WARNING_BG_COLOR` khi không còn nơi dùng; giữ `INFO_COLOR`, `WARNING_COLOR`, `DEFAULT_PROFILE_COLOR`.
  7. `modalLayout.ts`: đo chiều cao header + footer thật ở 3 cỡ, đặt `MODAL_CHROME_HEIGHT` bằng giá trị lớn nhất theo rem; `HistoryModal` và modal dùng hằng này không có hai thanh cuộn lồng nhau.
  8. `UploadPickerModal.module.css:24`: gradient → nền `--ds-fill`, viền `--ds-accent`.
  9. `DeleteResultModal`: badge dùng `variant="light"` với màu Mantine `green` cho thành công, `red` khi có lỗi, `gray` khi không có lỗi. Giữ số đếm và điều kiện chọn màu.
  10. `UnsavedSettingModal`: `size` mặc định `'lg'` để nhãn ba nút không bị cắt ở 7 ngôn ngữ.
- Hành vi cũ phải giữ: thứ tự phím Tab, Enter gửi form, Esc, khoá nút khi đang gửi và ý nghĩa màu badge kết quả (RG-F4-01..05).
- Không được làm: đổi nội dung thân modal, validate, luồng gọi IPC.
- 3 cỡ giao diện: footer `wrap="nowrap"`, nhãn nút một dòng ở 7 ngôn ngữ; không cuộn ngang trong modal.
- Tiêu chí xong: grep `translate(-50%, -50%)` và `color="red"` trong 19 file chỉ còn nút phá huỷ; mọi modal mở, đóng, gửi như cũ.

### F5: Ô nhập, nút, tab, toast dùng chung (R1)
- Mục tiêu: component dùng chung không còn màu cứng và đồng kiểu.
- File (sửa): `frontend/src/components/buttons/{Button.tsx,button.module.css,ActionIcon.module.css}`, `frontend/src/components/inputs/SearchInput.tsx`, `frontend/src/components/inputs/combobox/{ComboboxClearButton.tsx,combobox.module.css}`, `frontend/src/components/tabs/{SortableTab.module.css,TabScroller.tsx,TabStrip.tsx}`, `frontend/src/components/layouts/AppToaster.tsx`, `frontend/src/components/display/badge.module.css`, `frontend/src/common/theme/{appTheme.ts,tintedColor.ts}`, `frontend/src/components/modals/setting/UpdateSection.tsx`, `frontend/src/pages/s3/modals/upload/UploadFileList.tsx`
- Bước thực hiện:
  1. `SearchInput`: `radius="xl"` (ô tìm dạng viên theo `design.css`), nút xoá `ds-quiet`.
  2. `combobox.module.css:3-15`, `SortableTab.module.css:9,26`: màu cứng → `--ds-fill` (hover), `--ds-accent` (đang chọn), `--ds-hairline` (viền). Giữ `TAB_HEIGHT`.
  3. Nút cuộn và nút đóng của dải tab: `ds-quiet`. Nút thêm tab giữ `ActionIcon` mặc định như hiện nay.
  4. `AppToaster`: giữ `richColors`, bo góc `--mantine-radius-md`, viền `--ds-hairline`, không bóng.
  5. `UpdateSection`: bỏ `tintedColor`; nút `check`, `viewRelease` là `ds-pill` `outline`, nút `download`, `install` là `ds-pill` `filled`. Giữ nhãn, thứ tự, điều kiện hiện và khoá nút.
  6. `tintedColor.ts`: giữ khi còn nơi dùng ở `pages/s3` (branch sau xử lý).
  7. `UploadFileList.tsx`: `GroupRow` dùng `var(--ds-danger)` thay màu đỏ cứng cho bộ đếm vượt giới hạn. Giữ cách tính, ngưỡng, số hiển thị và độ đậm `600` khi vượt.
- Hành vi cũ phải giữ: RG-F5-01..03.
- Tiêu chí xong: các file trên không còn mã màu, `rgba(` hay bóng.

### F6: Rà theme tối và sáng của phần nền (R1)
- Mục tiêu: không chỗ nào mất tương phản sau khi đổi token.
- File: các file đã sửa ở F1–F5 (sửa khi thấy lệch); `frontend/src/pages/s3/modals/delete/DeleteKeyList.tsx` (viền `--ds-line`, chữ lỗi `--ds-danger`)
- Bước thực hiện:
  1. Chạy app ở 2 theme × 3 cỡ, mở lần lượt 19 modal và cửa sổ ERD.
  2. Chỗ chữ và nền có tỉ lệ tương phản dưới 4,5:1 (chữ thường) thì đổi sang token `--ds-ink` hoặc `--ds-muted` đúng nghĩa.
- Tiêu chí xong: ảnh chụp 2 theme của mọi modal trong log, không chữ nào chìm vào nền.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| F2 | react-tester | `MainLayout` | chế độ SQL → không có nút lịch sử; quay lại S3 → có |
| F2 | react-tester | `WindowControls` | phóng to → `<html data-window-maximised>`; khôi phục, unmount → mất thuộc tính |
| F3 | react-tester | `ModalHeader` | có/không icon; `closeDisabled` → nút X khoá; `hideClose` → không có nút X; bấm X → `onClose` một lần |
| F4 | react-tester | `HistoryModal`, `DeleteBucketModal` | nút đóng ghi "Close"; nút xoá có `color="red"` |
| F5 | react-tester | `UpdateSection` | `available` + `releaseUrl` → `check`, `viewRelease` có `ds-pill`, `data-variant="outline"`; `download` có `ds-pill`, `filled`. `ready` → `install` có `ds-pill`, `filled` |
| F4 | react-tester | `modalLayout.ts` (`test/components/modals/modalLayout.test.ts`) | `MODAL_CHROME_HEIGHT` có đơn vị `rem`; đổi ra px ở gốc 16px ≥ 98 |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-F1-01 | react-tester | `main.tsx` | `?window=erd` và không có | render | đúng `ErdApp` hoặc `App` |
| RG-F2-01 | react-tester | `MainLayout` | mock `Window` | double click vùng trống; double click nút | `ToggleMaximise` một lần; không gọi |
| RG-F2-02 | react-tester | `MainLayout` | uploader có item đang chạy | đổi S3 → SQL → S3 | hai workspace vẫn mount, cửa sổ tiến độ còn |
| RG-F2-03 | react-tester | `WindowControls` | mock `Window` | bấm 3 nút | `Minimise`, `ToggleMaximise`, `Close` |
| RG-F2-04 | react-tester | `ErdApp` | store có 2 tab | chọn tab, đóng tab | như test sẵn có |
| RG-F3-01 | react-tester | mọi modal | render | tìm `role="dialog"` theo tên | tên dialog đúng bằng tiêu đề cũ |
| RG-F4-01 | react-tester | `ConfirmModal` | `type` info, warning | OK; Cancel; X | `true`; `false`; `false` |
| RG-F4-02 | react-tester | `SettingModal`, `UnsavedSettingModal` | đổi theme | Reset, Apply, Save, Cancel | như test sẵn có |
| RG-F4-03 | react-tester | `ExportProfileModal`, `ImportPasswordModal`, `DeleteBucketModal` | IPC treo | thử đóng khi đang gửi | không đóng |
| RG-F4-04 | react-tester | `HistoryModal`, `UploadPickerModal` | 50 mục | cuộn | tải trang kế, danh sách ảo đủ hàng |
| RG-F4-05 | react-tester | `DeleteResultModal` | fixture kết quả có lỗi và không có lỗi | mở modal kết quả | đúng số mục thành công và lỗi, badge thành công xanh, badge lỗi đỏ khi có lỗi và xám khi không có lỗi |
| RG-F5-01 | react-tester | `TabStrip`, `SearchInput`, `Combobox` | store 3 tab | đóng, kéo, cuộn; xoá chữ | như test sẵn có |
| RG-F5-02 | react-tester | `AppToaster` qua `App` và render riêng | mock `Toaster` hiện có | render | vẫn bật `richColors`, giữ cỡ chữ và padding |
| RG-F5-03 | react-tester | `GroupRow` qua `UploadFileList`, `UploadLimitModal`, `UploadPickerModal` | fixture vượt giới hạn hiện có | render bộ đếm file và tổng dung lượng | đúng giá trị, ngưỡng và điều kiện cảnh báo đỏ, chữ đậm `600` ở bộ đếm vượt giới hạn |

- Test cũ phải pass nguyên trạng: `test/components/**`, `test/pages/**/modals/**`, `test/App.test.tsx`, `test/main.test.tsx`, trừ các case dưới.
- Test cũ được phép sửa theo plan:
  - Case kiểm màu hoặc `data-variant` của nút Huỷ, `CloseButton`, `WindowControls`, `tintedColor` trên thanh tiêu đề: cập nhật theo `plan.md` mục 4 (R1). `CloseButton.test.tsx`: bỏ import CSS module đã xoá, kiểm class mặc định `ds-quiet` và giữ kiểm tra class do bên gọi truyền.
  - `modalColors.test.ts`: bỏ case của hằng đã xoá. `HistoryModal.test.tsx`: nhãn Cancel → Close. `MainLayout*.test.tsx`: case tìm nút lịch sử ở chế độ SQL (R8).
  - H1, `test/pages/s3/modals/history/HistoryModal.test.tsx`: trong `afterEach`, bọc riêng lệnh `useSettingStore.setState({ draft: DEFAULT_SETTINGS })` bằng `act` (điều tra `bs-7.md`). Giữ nguyên nội dung và mọi assertion của bốn case cỡ giao diện. Chạy riêng `HistoryModal.test.tsx --reporter=verbose` và ghi kết quả toàn suite cùng trạng thái console vào log. Trước khi đánh dấu H1 đạt, toàn suite phải pass và console phải sạch. Nếu còn cảnh báo, ghi tên case và nguyên văn cảnh báo cho orchestrator.
  - `test/App.test.tsx`, `test/components/layouts/AppToaster.test.tsx`: cập nhật expectation `toastOptions.style` để kiểm đủ `fontSize`, `padding`, `borderRadius` theo `--mantine-radius-md`, `border` theo `--ds-hairline` và `boxShadow: 'none'`. Giữ kiểm tra `richColors` và các prop toast hiện có (RG-F5-02).
  - `test/pages/s3/modals/delete/DeleteResultModal.test.tsx`: thay kiểm tra token Mantine mức `-6` bằng kiểm tra `light` và màu ngữ nghĩa tương ứng của từng badge, theo thuộc tính hoặc style Mantine thực tế render. Giữ kiểm tra số đếm và đủ các nhánh xanh, đỏ, xám (RG-F4-05).
  - `test/pages/s3/modals/upload/{UploadFileList,UploadLimitModal,UploadPickerModal}.test.tsx`: đổi assertion màu literal `red` của bộ đếm vượt giới hạn sang `var(--ds-danger)`. Giữ fixture, assertion về số đếm, ngưỡng, độ đậm và hành vi hiện có (RG-F5-03).
  - `test/pages/s3/modals/bucket/DeleteBucketModal.test.tsx`: chạy riêng suite với reporter `verbose`, ghi tên case và stack nếu cảnh báo `act(...)` tái hiện. Khi stack xác nhận test chưa đợi cập nhật bất đồng bộ của mock, chờ trạng thái UI tương ứng trước khi assert hoặc kết thúc case. Với promise mà test tự resolve, bao thao tác resolve trong `await act(...)`. Giữ assert màu nút xoá và RG-F4-03. Nếu cảnh báo không tái hiện, ghi kết quả. Nếu nguồn cảnh báo chưa xác định hoặc thuộc production, ghi stack và báo orchestrator.
- Bước 8b hoàn tất khi suite bị lỗi đã chạy lại, toàn bộ Vitest đạt và có báo cáo coverage C1 ≥ 95% cho từng file thuộc phạm vi. Ghi tên từng case và assertion còn lỗi vào log nếu lần chạy lại thất bại.

## Checklist verifier
- [ ] coverage include: mọi file đã sửa trong `components/**`, `pages/**/modals/**`, `pages/erd/ErdApp.tsx`.
- [ ] `design.css` chỉ được import ở `main.tsx`.
- [ ] `knip` sạch sau khi bỏ hằng ở `modalColors.ts`.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-DSB-01 | R1 | Mở cửa sổ chính ở theme sáng, tối, 3 cỡ → thanh tiêu đề nền đen, chữ trắng; rê vào nút đóng thì đỏ | auto-ui | không cần |
| VF-DSB-02 | R1 | Trên app desktop, mở `View ERD` từ profile DB và đặt cửa sổ ERD cạnh cửa sổ chính → chiều cao, màu nền và kích thước nút của hai thanh tiêu đề bằng nhau. Chụp ảnh hai cửa sổ cùng khung | manual (runner server mode không bắt được cửa sổ Wails native) | `db` |
| VF-DSB-03 | R8 | Chuyển SQL → nút lịch sử biến mất, nút Settings và nút cửa sổ dồn sát; về S3 → nút hiện lại | auto-ui | không cần |
| VF-DSB-04 | R8 | Tiếng Việt, đổi theme trong Settings rồi đóng → hộp thoại "Cài đặt chưa được lưu": icon và tiêu đề cùng hàng, không chồng nút X, 3 cỡ | auto-ui | không cần |
| VF-DSB-05 | R1 | Qua UI server mode, mở `ConfirmModal`, `DateTimePickerModal`, `SettingModal`, `UnsavedSettingModal`, `BucketPolicyModal`, `CreateBucketModal`, `DeleteBucketModal`, `ConnectModal`, `DeleteConfirmModal`, `DeleteResultModal`, `HistoryModal`, `ExportProfileModal`, `UploadPickerModal`, `DbProfileModal`, `SqlFileChoiceModal` → không cuộn ngang. Khi có nút Huỷ/Quay lại, nút nằm bên trái, có viền, không đỏ. `HistoryModal` kiểm nút Đóng theo cùng kiểu. Mở `ExportProfileModal` và `UploadPickerModal` để kiểm bố cục, dừng trước bước mở hộp thoại file native | auto-ui | `s3`, `db` |
| VF-DSB-06 | R1 | Mở hộp xác nhận xoá bucket, xoá object → nút xoá đỏ, khác hẳn nút Huỷ | auto-ui | `s3` |
| VF-DSB-07 | R1 | Trên app desktop, chọn file profile S3 mã hoá qua hộp thoại OS để mở `ImportPasswordModal`, thả nhóm file thật vượt một giới hạn số lượng upload để mở `UploadLimitModal`, mở thao tác tạo khoá ngoại trong cửa sổ ERD để mở `CreateForeignKeyModal` → từng modal không cuộn ngang, nút Huỷ bên trái, có viền, không đỏ | manual (hộp thoại, thả file và cửa sổ Wails native) | `s3`, `db` |
| VF-DSB-08 | R1 | Dùng môi trường kiểm thử được cấp quyền với profile S3 AssumeRole có MFA và thông tin xác thực không tự gia hạn, có thời hạn kiểm soát được. Chờ ứng dụng báo sắp hết hạn và mở `MfaCodeModal` → không cuộn ngang, nút Huỷ bên trái, có viền, không đỏ. Thiếu điều kiện này thì ghi `BLOCKED` kèm lý do | manual (runner chưa có fixture AssumeRole sắp hết hạn) | test-env hiện chưa đáp ứng |

Phạm vi kiểm modal R1 là 19 modal trong `investigation/bs-1.md` §1.1, được chia giữa VF-DSB-05, VF-DSB-07 và VF-DSB-08. Ghi kết quả riêng cho từng case.

## Checklist review
- [ ] bất biến: không mã màu nào ngoài `design.css`; nút X không bao giờ bị tiêu đề đè.
- [ ] vùng kéo cửa sổ (`--wails-draggable`) và double click phóng to còn nguyên.
- [ ] không được đổi: luồng và validate của modal, store, IPC, `pages/s3` và `pages/sql` ngoài các file modal, `frontend/package.json`.

## Tiêu chí xong của branch
- [ ] Hai cửa sổ có thanh tiêu đề giống nhau; 19 modal cùng một kiểu header và footer.
- [ ] Tiêu đề dài ở mọi ngôn ngữ không vỡ dòng, không tràn header.
- [ ] F6 có bằng chứng ảnh và tương phản trên hai theme × ba cỡ. Khi Chromium không khởi chạy được, ghi F6 `BLOCKED`.
