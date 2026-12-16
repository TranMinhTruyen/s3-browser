# code-reviewer — SP-21/table_data_commit — review lại B1, T1, Q1 — vòng 4 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: 031-code-reviewer.md (vòng 3 CHƯA ĐẠT); đầu vào: review-3.diff → review-4.diff, 032 (react-frontend), 033 (react-tester). Vòng thêm theo Q65=A.
## Cần xử lý

### 0. Kết quả review lại
B1: đã sửa đúng
T1: đã sửa đúng ((a), (b), (c) đều có case và có assert)
Q1: đã sửa đúng

### 1. Danh sách phát hiện
Không có phát hiện mới.

### 2. Kế hoạch sửa
Không có việc cần sửa.
Cần người dùng quyết trước: không có
Bỏ qua được: không có

## Kết quả

Phạm vi: `git diff --no-index review-3.diff review-4.diff` chỉ đổi 4 chỗ: `DateTimePickerModal.tsx` (1 prop), `TableDataView.tsx` (gộp selector), `DateTimePickerModal.test.tsx` (+62 dòng), `MongoGrid.test.tsx` (+25 dòng).

B1, đối chiếu source `@mantine/dates` 9.9.0 (`esm/components/TimePicker/use-time-picker.mjs`):
- `defaultValue={parts.time}` chỉ được đọc lúc mount, qua `getParsedTime({ time: value || defaultValue })` rồi `useState`.
- Uncontrolled thì `value` luôn `undefined`, nên `useDidUpdate(..., [value])` (dòng 158–180) không chạy, và nhánh `value === ''` xoá cả 3 ô không còn xảy ra. Backspace ở một ô chỉ đi qua `handleTimeChange`: chuỗi không hợp lệ thì `onChange('')`, ô khác giữ nguyên.
- `onChange={setTime}` vẫn đồng bộ `time` cho OK và `disabled`:
  - gõ lại đủ ô → `onChange(chuỗi hợp lệ)`;
  - chọn ở dropdown → `setTimeString` → `onChange`;
  - paste → `onChange(clamped)`.
- Mở lại modal với giá trị khác vẫn đúng. `createMantineModal` gọi `modal.remove()` ở `onExitTransitionEnd`, nên mỗi lần `show` là một lần mount mới: `parts`, `defaultValue` và state nội bộ của TimePicker đều khởi tạo lại từ `text` mới.
  - Trường hợp `show` lại trong lúc hiệu ứng thoát chưa xong: instance cũ được dùng lại. `parts`/`date`/`time` (useState) vốn đã không khởi tạo lại từ trước B1, nên không phải hồi quy do bản sửa này.
- Nút Today (`onClickToday`) chỉ `setDate`/`setMonth`, không đụng `time` hay TimePicker. Test "Today does not change the time fields" assert các ô vẫn 08/09/10 và OK trả `2026-12-10 08:09:10`.
- Test B1 bắt được lỗi cũ: nếu quay lại `value={time}`, Backspace sẽ làm `time=''`, effect xoá Minutes/Seconds, và assert `'04'`/`'05'` sẽ fail.
- Đã chạy `bunx vitest run DateTimePickerModal.test.tsx`: 21/21 PASS.

T1:
- (a) MongoGrid: ô `at: null` ở hàng 1 có nút. Modal nhận `{ target: MONGO_DATE_TARGET, text: '' }`, OK ghi `lastSet` = `[1, 0, raw({...DD, _id: oid(1), at: date(Date.UTC(2024,0,9,3,4,5))})]`.
- (b) Date `Date.UTC(10000,0,1)`: editor hiện chuỗi ms, bấm nút thì modal nhận đúng `text` đó. Có `act` flush resolve `null`.
- (c) Esc → resolve `null`.
- Coverage MongoGrid.tsx C1 95.28% (log 033).

Q1:
- `TableDataView.tsx` chỉ còn một selector `provider` (dòng 35), `isMongo = provider === 'mongodb'` (dòng 36). `targets` (dòng 81) dùng lại `provider`.
- Comment dòng 80 vẫn đúng. Test "profile provider" có sẵn phủ cả Mongo lẫn SQL.

Vấn đề có sẵn: không có thêm (mục MongoTree focus sau Esc đã ghi ở 031).

Cần cập nhật CLAUDE.md: không có.

Kết luận: ĐẠT (với điều kiện bảng verifier 034 PASS; reviewer không chờ kết quả 034).
<!-- end -->
