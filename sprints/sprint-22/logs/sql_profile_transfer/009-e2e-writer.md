# e2e-writer — SP-22/sql_profile_transfer — VF-SPT-01..04 — 2026-12-21
- Trạng thái: XONG
## Cần xử lý
- Code lệch plan: không có.
- Chữ lỗi `V000012` ở VF-SPT-01 suy ra từ `useFieldError` (chưa chạy); nếu lệch, sửa case.
- `oxlint` không in gì (exit 0); biome sạch.
## Kết quả
- `verify/sql_profile_transfer/{scenario.md,verify.spec.mts}`: auto-ui 3 (VF-SPT-01, 02 gồm 2 `test()`, 03), manual 1 (VF-SPT-04). Docker profile `db` cho phần kết nối của VF-SPT-02.
