# react-frontend — SP-21/table_data_commit — B1, Q1 (review vòng 3) — vòng 4 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/031-code-reviewer.md
## Cần xử lý
không có
## Kết quả
- B1: đã sửa. Kiểm source @mantine/dates 9.9.0 `use-time-picker.mjs`: `useDidUpdate` khi `value === ""` đặt hours/minutes/seconds về null, nên controlled + Backspace (onChange('')) xoá cả giờ. Đổi `DateTimePickerModal.tsx` sang `defaultValue={parts.time}`, giữ `onChange={setTime}` (OK vẫn disabled khi `time === ''`). Nút Today chỉ đổi `date`/`month`, không đổi giờ; giờ chỉ do TimePicker sửa nên không cần `key` mount lại.
- Q1: đã sửa. `TableDataView.tsx` còn một selector `provider` (dòng 35), `isMongo = provider === 'mongodb'`; bỏ selector thứ hai.
- verify --only fe --skip-tests: ĐẠT (i18n, console, tsc, oxlint, biome, knip PASS).
- Cỡ giao diện: không đổi layout, chưa xem tay.
- Function đã sửa: component DateTimePickerModal (TimePicker uncontrolled), TableDataView (selector).
- Test cần thêm cho react-tester:
  1. DateTimePickerModal: kind datetime/time, xoá một ô (Backspace) thì onChange('') nhưng ô còn lại giữ nguyên giá trị đã nhập; nhập lại đủ thì OK bật lại.
  2. Xoá hết giờ (time === '') thì OK disabled; kind date không bị ảnh hưởng.
  3. Bấm Today không đổi giờ; OK trả chuỗi với giờ ban đầu (`parts.time`).
  4. Giờ ban đầu từ `text` hiển thị đúng (defaultValue).
  5. TableDataView: một lần đọc provider; Mongo vs SQL vẫn đúng (test hiện có).
## Tiến độ
- B1, Q1 xong; biome check --write, s3b-check verify --only fe --skip-tests ĐẠT; graphify update.
<!-- end -->
