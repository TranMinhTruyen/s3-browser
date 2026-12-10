# react-tester — SP-21/table_data_commit — B1, T1(a)(b)(c), Q1 (review vòng 3) — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: 031-code-reviewer.md, 032-react-frontend.md
## Cần xử lý
không có
## Kết quả
- DateTimePickerModal.test.tsx: thêm Esc -> null (T1c); describe "uncontrolled": Backspace ở Hours giữ Minutes 04/Seconds 05, OK disabled, gõ 10 rồi OK -> `2024-01-02 10:04:05` (B1); kind time Backspace Minutes giữ Hours/Seconds; kind date không có ô giờ, OK bật; Today không đổi giờ.
- MongoGrid.test.tsx: ô Null cột Date có nút, modal nhận `text ''`, OK ghi `$date` (T1a); ô Date ngoài 1970-9999 bấm nút, modal nhận đúng chuỗi ms (T1b).
- Q1: TableDataView.test.tsx có sẵn case Mongo và SQL (describe "profile provider"), không cần thêm.
- vitest 4 file PASS (158 test), console sạch. MongoGrid.tsx C1 95.28%, Lines 100%.
- s3b-check verify: xem báo cáo trả về.
## Tiến độ
- Test thêm xong, biome check sạch.
<!-- end -->
