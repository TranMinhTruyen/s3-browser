# code-reviewer — SP-21/table_data_commit — R11 (F23–F25, Q61–Q64) — vòng 3 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: 024-code-reviewer.md (vòng 2 ĐẠT, đã commit bc6ac67); đầu vào: review-3.diff, 025/026/027 (agent), 028/030 (verifier ĐẠT)
## Cần xử lý

### 0. Kết quả review lại
Không có mã mở từ vòng 2 (024 ĐẠT). Vòng này review toàn bộ phần mới R11 + knip (review-3.diff).

### 1. Danh sách phát hiện

### B1 [medium] Ô giờ của hộp chọn: bấm Backspace ở một ô (giờ/phút/giây) xoá trắng cả ba ô
- Vị trí: [DateTimePickerModal.tsx:85-95](frontend/src/components/modals/dateTimePicker/DateTimePickerModal.tsx#L85) (`value={time}` dòng 88, `onChange={setTime}`)
- Vấn đề: `TimePicker` đang chạy controlled. Theo source `@mantine/dates` 9.9.0:
  - `SpinInput` (Backspace/Delete) gọi `emitChange(null)`.
  - `useTimePicker.handleTimeChange` thấy chuỗi giờ không hợp lệ nên gọi `onChange('')`, và `setTime('')`.
  - Prop `value` đổi thành `''`, kích hoạt `useDidUpdate(..., [value])` trong `use-time-picker.mjs` (~dòng 158). Nhánh `value === ''` đặt **cả** hours/minutes/seconds về `null`.
  - Uncontrolled (`value` undefined) thì effect này không chạy, nên chỉ ô bị xoá trống.
- Kịch bản: mở hộp trên ô `2024-01-02 03:04:05`, focus ô Hours, bấm Backspace để gõ lại giờ. Cả 3 ô thành `--`. Gõ `10` thì OK vẫn disabled, phải gõ lại phút và giây (mất `04:05` vừa hiện). Test sẵn có không bắt được: `userEvent.clear` đổi input thành `''` mà `SpinInput.handleChange` bỏ qua chuỗi rỗng, nên không đi qua nhánh Backspace. Test "disables OK…" bấm Backspace ở cả 3 ô nên cũng không lộ ra.
- Phương án sửa (`DateTimePickerModal.tsx`):
  1. Đổi `TimePicker` sang uncontrolled: `defaultValue={parts.time}` thay cho `value={time}`, giữ `onChange={setTime}`. State `time` vẫn dùng cho OK và `disabled`.
  2. Nút Today chỉ đổi ngày, không đổi giờ, nên không cần controlled. `parts` khởi tạo một lần nên `defaultValue` đúng.
  ```tsx
  // trước
  value={time}
  onChange={setTime}
  // sau
  defaultValue={parts.time}
  onChange={setTime}
  ```
- Phương án khác: giữ controlled nhưng chặn `''` (không `setTime('')`). Không chọn vì OK sẽ gửi giờ cũ trong khi ô đang trống.
- Test cần thêm (`DateTimePickerModal.test.tsx`): mở `DATETIME` `'2024-01-02 03:04:05'`.
  - Click ô Hours, `userEvent.keyboard('{Backspace}')`: ô Minutes vẫn `'04'`, Seconds vẫn `'05'`, OK disabled.
  - Gõ `10`, OK: resolve `'2024-01-02 10:04:05'`.
  - Case "disables OK when the time is cleared" giữ nguyên, vẫn pass.
- Tiêu chí xong: test trên pass. VF-TDC-12..17 vẫn ĐẠT (không cần chạy lại nếu verifier xác nhận chỉ đổi 1 prop).
- Agent sửa: `react-frontend` (+ `react-tester`)

### T1 [medium] Test thiếu so với bảng test của plan (F23, F25)
- Vị trí: [MongoGrid.test.tsx:599](frontend/src/test/components/display/mongoView/MongoGrid.test.tsx#L599) (describe R11), [DateTimePickerModal.test.tsx:80](frontend/src/test/components/modals/dateTimePicker/DateTimePickerModal.test.tsx#L80)
- Vấn đề: plan mục Test (dòng F25, F23) yêu cầu các case sau nhưng test chưa có:
  - (a) MongoGrid: "cột Date ô Null có nút". Đây là nhánh `editTypeOf` → `bsonType === 'Null'` → `columnEditType(path)` thuộc Q62=B. Hiện không case nào phủ.
  - (b) MongoGrid: "ô Date hiện số ms (ngoài 1970–9999) vẫn có nút, **bấm → modal nhận chữ số ms**". Case :644 chỉ assert có nút, không bấm.
  - (c) DateTimePickerModal: "Cancel, **Esc**, nút X → `null`". Có Cancel và X, thiếu Esc.
- Phương án sửa (chỉ thêm case, không sửa case cũ):
  1. MongoGrid, trong describe R11:
     - Thêm document thứ 2 `{ _id: oid(1), name: 'Bo', qty: int(1), at: null }` (cột `at` vẫn suy ra kiểu Date từ document 0).
     - Double-click `cellAt(1, 3)`: `pickBtn()` khác null. Click nút: `pickerMock` nhận `{ target: MONGO_DATE_TARGET, text: '' }` (input ô NULL rỗng).
     - `pickerMock.mockResolvedValue('2024-01-09T03:04:05.000Z')`: `lastSet` là document 1 có `at: date(Date.UTC(2024,0,9,3,4,5))`.
  2. MongoGrid case :644: sau khi có nút thì click. `pickerMock` nhận `text` đúng bằng chữ ô (`editor()` value trước khi click, dạng số ms).
  3. DateTimePickerModal: `open(DATETIME, '2024-01-02 03:04:05')`, `userEvent.keyboard('{Escape}')`: `result` resolve `null`.
- Tiêu chí xong: 3 case trên pass. Coverage file đổi vẫn ≥ 95%.
- Agent sửa: `react-tester`

- Q1 [low] [TableDataView.tsx:35](frontend/src/pages/sql/components/tableStructure/TableDataView.tsx#L35) và [:80](frontend/src/pages/sql/components/tableStructure/TableDataView.tsx#L80): hai selector cùng đọc `dbProfiles[profileId]?.provider` → có thể dùng `const isMongo = provider === 'mongodb'` (khai báo `provider` ở chỗ `isMongo` hiện tại), bớt một subscription. Không chặn. Agent: `react-frontend`

### 2. Kế hoạch sửa
1. react-frontend: B1 (Q1 nếu tiện, cùng file khác)
2. react-tester: test cho B1, T1 (a)(b)(c)
3. verifier: s3b-check FE + coverage các file đổi (không cần Playwright đầy đủ; tuỳ orchestrator chạy lại VF-TDC-12)
Cần người dùng quyết trước: không có
Bỏ qua được (low, không chặn): Q1

## Kết quả

Đã đối chiếu (không có phát hiện):
- F23 `dateTimeValue.ts`: `sqlDateTimeTarget` đúng bảng plan cho PG/MySQL/MariaDB/SQL Server/SQLite.
  - SQLite bỏ `(...)` rồi so đúng `date`/`datetime`/`timestamp`, `TIME`/`TEXT`/rỗng → null (Q59).
  - `MONGO_DATE_TARGET` tail `.000Z` utc (Q63=A).
  - Regex `parseDateTime` khớp plan. `tail` giữ nguyên văn phần lẻ + offset/`Z` (Q61=A). Kiểm năm 1000–9999, ngày tồn tại, giờ ≤ 23.
  - Không dùng `Date.parse`. `nowParts` theo UTC/giờ máy.
- F23 modal:
  - Mở ở `parseDateTime ?? nowParts`, nên ô không đọc được vẫn mở ở hiện tại, OK ghi đè với `sep`/`tail` mặc định (Q62=B).
  - OK giữ `sep`/`tail` của giá trị cũ. Footer Cancel đỏ trái, OK phải, `Group p="0.5rem" nowrap`, kích thước rem.
  - Locale dayjs map đúng (`zh-CN`→`zh-cn`). `@mantine/dates` và `dayjs/locale` chỉ import trong `DateTimePickerModal.tsx` (đã grep), nạp lazy qua `showDateTimePickerModal` theo mẫu `loadModal`.
- F24:
  - `columnTypes` thêm ở `openTableRows`/`useTableRows`, giữ qua `prev => ({...prev})`. `columns` vẫn `string[]`.
  - `pickable` chỉ tính cho ô đang sửa, `canPick` O(1) theo `targets` memo theo cột.
  - `onClickPicker` đóng editor không lưu (`closeEdit(null, 0, true)`, refocus lưới trước khi modal mở nên focus trả về lưới) rồi `onPick` với chữ đang gõ.
  - `keepEditorFocus` trên `onMouseDown`. Nhánh không `pickable` giữ markup cũ.
  - `closeEdit`, `onBlurEditor`, `GridEditLabels`, `DataGridProps` không đổi.
- F25:
  - Grid: `isDateCell` dùng `editTypeOf` (Null trong cột Date → `columnEditType`).
  - Tree: `pick` tính lúc double-click; `pickLabel` chỉ khác null ở hàng đang sửa, nên `memo` hàng khác không re-render.
  - Ghi qua `docs.apply` → `$date` (canonical). Form thêm field không có nút.
  - `mongoValue.ts`/`useMongoDocs.ts`/`MongoDocumentView.tsx` không đổi.
- Hiệu năng:
  - Deps mới (`picker`, `isDateCell`, `onPickDate`, `onClickPick`) chỉ đổi khi `setCell`/`docs` đổi, mà các deps này vốn đã có trong `edit`/`cellEdit`/`finishEdit`, nên không thêm lần render nào.
  - `renderRow` thêm `pickable` (đổi cùng `editing`) và `pickLabel` (chuỗi ổn định).
  - Bundle lazy đã được verifier đo (028).
- Stale closure sau `await` modal: `setCell`/`docs.apply` bắt lúc click. Modal chặn tương tác nên không có sửa xen giữa. Fetch all chạy nền chỉ nối hàng cuối, không dời chỉ số.
- i18n: 9 key ở đủ 7 file, cùng cấu trúc với `en` (verifier i18n PASS).
- Q64 `knip.json`: thêm `@xyflow/react` vào `ignoreDependencies` và `ignoreBinaries: ["go"]`, đúng quyết định. Ghi chú gỡ khi `erd_view` đã nằm ở checkpoint.
- Không đổi: Go, Rust, `frontend/bindings/**`, `main.tsx`, `renderWithProviders.tsx`, `SqlResultPanel.tsx`, `TableStructureDetail.tsx`, `useTableEdits.ts`, `tableCommit.ts` (đã kiểm `git diff HEAD --stat`).
- 3 cỡ: báo cáo 025 ghi "chưa xem tay". VF-TDC-13 (spec tự chạy root 14/16/18px) ĐẠT ở log 028/030, nên không tính là phát hiện.
- Test: DataGridEdit/useGridEdit/TableDataView/MongoTree/lazyModals/dateTimeValue phủ đúng RG-F23-01..08 và có assert thật. Không `setTimeout` thật; fake timer chỉ `Date`.

Vấn đề có sẵn:
- MongoTree: Esc (và nút "..." mới) đóng editor bằng `finishEdit(null, false)` không trả focus về cây; sau khi modal đóng focus về `body` (hành vi Esc có từ R10).

Cần cập nhật CLAUDE.md: không có.

Kết luận: CHƯA ĐẠT — chặn bởi B1, T1 (medium).
