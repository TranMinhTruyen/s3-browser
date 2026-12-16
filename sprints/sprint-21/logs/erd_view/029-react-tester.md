# react-tester — SP-21/erd_view — B9, B10, B11 (review 028) — 2026-12-16
- Trạng thái: XONG

## Test đã thêm / sửa (chỉ `frontend/src/test/**`)
- B9 `erdStorePickers.test.ts`: `loadDatabases` im lặng khi tab đang `loading` hoặc `pick` có database; toast khi tab ready/error/layoutError, tab trống, `pick` chờ database, không có tab. `loadSchemaNames` im lặng chỉ khi tab `loading`, toast ở ready/error/layoutError. Sửa 2 test cũ khẳng định hành vi trước (tab ready không toast).
- B10 `dbTreeStore.test.ts`: cây ready thêm database mới đúng thứ tự (đã sắp), ready và mở rộng; không thêm trùng; mở lỗi hoặc đọc schema lỗi thì không thêm node; cây đang nạp lần đầu thì không thêm, sau khi nạp xong database đăng nhập vẫn tự mở một lần và danh sách gộp đủ.
- B11 `dbTreeStore.test.ts`: `openDatabase(..., false)` đọc schema lỗi bỏ entry, không gọi `CloseDatabase`; mặc định và `true` vẫn gọi `CloseDatabase` (`showMessage:false`). `SqlWorkspaceErd.test.tsx`: sự kiện gọi `openDatabase(profileId, database, false)` (sửa 1 test cũ).

## Kết quả
- vitest `src/test/pages/erd` + `src/test/pages/sql`: 75 file, 2170 test PASS. tsc, biome sạch.
- Coverage nhánh: erdStore.ts 99.2%, dbTreeStore.ts 98.95%, SqlWorkspace.tsx 100%.
- Không có lỗi production mới.
