# planner — SP-21/table_data_commit — VTDC-01, VTDC-02 (R11 verify) — vòng 3 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/028-verifier.md

## Cần xử lý
- Cần hỏi người dùng: không có.
- Lỗi cho agent code: không có (không thấy dấu hiệu lỗi app; spec sai so với DOM Mantine).
- Chưa chạy thử Playwright: quyền của planner không cho chạy Playwright/build (chỉ lệnh đọc và biome/oxlint trên spec). Verifier cần chạy lại `-g "VF-TDC-1[2-9]"` với `--output` riêng.

## Kết quả
- VTDC-01 (đã sửa): `sprints/sprint-21/verify/table_data_commit/verify.spec.mts`
  - Thêm helper `dayButton(dialog, day)` ngay trên `choose`: `dialog.getByRole('table').locator('button:not([data-outside]):not([data-hidden])').filter({ hasText: /^<day>$/ })`. Căn cứ: `frontend/node_modules/@mantine/dates/esm/components/Day/Day.mjs` (chữ nút = `dayjs(date).date()`, có `data-outside`, `data-hidden`, `data-selected`) và `Month/Month.mjs:69` (aria-label = `D MMMM YYYY` theo locale). Không phụ thuộc ngôn ngữ UI vì khớp chữ số ngày, không khớp tên truy cập.
  - `choose`: chờ `dayButton` có đúng 1 phần tử, bấm, rồi kiểm `data-selected="true"` (bắt lỗi bấm không ăn ngay tại chỗ thay vì ở bước so ô).
- VTDC-02 (đã sửa): bỏ `test.describe.configure({ mode: 'serial' })` của describe "Hộp chọn ngày giờ SQLite (R11: F23, F24)" (VF-TDC-12, 13, 19). Mỗi case đã tự chuẩn bị qua `freshDatesTable` (xoá hồ sơ Dates trước, tạo lại `tdc_dates.sqlite`, tạo hồ sơ, mở tab Data) và fixture `page` tạo trang mới + reset settings mỗi test, nên case lỗi không để lại trạng thái chặn case sau. VF-TDC-14..18 vốn không serial (vòng `for`/describe riêng), mỗi case tự `deleteProfile` + `prepareSql`/`prepareMongo`. Ý nghĩa từng case giữ nguyên.
- `scenario.md`: dòng mô tả dữ liệu R11 ghi cách chọn ngày mới và việc 12/13/19 độc lập. Bảng kết quả của verifier không đổi.
- `plan.md` §10: thêm một dòng lịch sử.
- Khôi phục `scenario.md` (sau log 030): script của verifier đã ghi đè 8 dòng định nghĩa VF-TDC-12..19 trong bảng "Hộp chọn ngày giờ (R11: F23–F25)" bằng dòng trạng thái. Đã khôi phục đúng 5 cột (ID | Task | Điều kiện / Bước | Mong đợi | Chế độ) với nội dung gốc, khớp spec hiện tại và `plan/table_data_commit.md:449`. Thêm ghi chú chọn ngày bằng `dayButton` (12, 14, 15, 17, 18; 16 "như VF-TDC-15") và ghi chú 12/13/19 chạy độc lập qua `freshDatesTable`. Bảng trạng thái cuối file (VF-TDC-12..19 ĐẠT vòng 4) giữ nguyên.
- Kiểm spec: `bunx biome check` sạch (chỉ cảnh báo phiên bản schema của `biome.json`, không liên quan); `oxlint -c .oxlintrc.json` exit 0.
<!-- end -->
