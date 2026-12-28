# react-tester — SP-22/mongo_documents — F8 — vòng đỏ (sửa test cũ theo plan) — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có
## Cần xử lý
không có
## Kết quả
File đã đổi: `frontend/src/test/pages/sql/components/tableStructure/TableDataView.test.tsx` (theo "Test cũ được phép sửa theo plan", F8):
- Tên test: bỏ chữ "red" (`turns Delete row into a Restore row icon once the selected row is marked`).
- Assert màu Restore row: `red` -> `gray`. Assert `red` của Delete row và phần còn lại giữ nguyên.

Chạy riêng file này: 83 PASS, 3 FAIL (đỏ đúng dự kiến, code F8 chưa làm cho màn này):

| Test | Trên code hiện tại | Lý do |
|---|---|---|
| `turns Delete row into a Restore row icon once the selected row is marked` | FAIL | Restore row còn `red-filled` |
| `SP-22 F8: Restore row is filled gray once the selected row is marked` | FAIL | nhận `red`, mong `gray` |
| `SP-22 F8: colours every data toolbar button by its action` | FAIL | Refresh, Add row, Commit còn `gray` |

biome: sạch. Không chạy coverage và `s3b-check verify` (chế độ đỏ, không làm 4b). Không sửa code production.
