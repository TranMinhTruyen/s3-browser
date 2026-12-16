# react-tester — SP-21/erd_view — F29 (ô chọn hồ sơ/database/schema, nút +) — 2026-12-15
- Trạng thái: XONG (chờ kết quả `s3b-check verify` ghi ở báo cáo trả về)

## Test đã thêm / sửa (chỉ `frontend/src/test/**`)
- Mới `pages/erd/stores/erdStorePickers.test.ts`: `addTab`; `loadProfiles` (lọc mongodb/redis và chưa kết nối, null, thiếu danh sách); `loadDatabases`; `loadSchemaNames`; `pickTarget` (PG/SQL Server schema mặc định, không có mặc định lấy schema đầu, danh sách rỗng, MySQL schema = database, SQLite `main`, database rỗng thì chờ, OpenDatabase lỗi, đọc schema lỗi, tab trống giữ hồ sơ, chọn lại khi lượt trước chưa xong, đóng tab giữa chừng (lúc mở và lúc đọc schema), đổi tab không cướp focus, load cũ bị huỷ, đích đã có ở tab khác (active/không active, tab trống), chọn lại đúng đích, giữ thứ tự tab).
- Mới `pages/erd/components/ErdPickers.test.tsx`: ô nào hiện theo provider, nạp danh sách, options, chọn từng ô gọi `pickTarget` đúng tham số, trạng thái đang mở (loader, ô schema khoá).
- Sửa `ErdApp.test.tsx` (câu `noTab` mới, có nút Add tab), `ErdToolbar.test.tsx` (mock `ErdPickers`, tab trống ẩn nút, refresh nạp lại schema), `ErdTabs.test.tsx` (nút +, tên "New diagram", scrollIntoView), `ErdWorkspace.test.tsx` (tab trống), `useErdEvents.test.tsx` (`loadProfiles` khi khởi động và mỗi `DbConnectionChanged`).
- Hồi quy: `Combobox.test.tsx` (mặc định vẫn có nút xoá, placeholder = label; `placeholder`, `clearable={false}`), `dbObjectSource.test.ts` (`loadSchemas` không có `scope`; các case có `scope` giữ nguyên).

## Kết quả
- vitest `src/test/pages/erd`, `components/inputs`, `dbObjectSource`: PASS.
- Coverage 8 file phạm vi: Branches/Lines ≥ 95% (erdStore.ts 99.13% nhánh, dbObjectSource.ts 98.85%, còn lại 100%).
- Không sửa code production. Không có lỗi production mới.
- Ghi chú: `CreateForeignKeyModal.test.tsx` có một lần fail khi chạy chung với nhiều file (máy bận), chạy riêng 31/31 PASS.
