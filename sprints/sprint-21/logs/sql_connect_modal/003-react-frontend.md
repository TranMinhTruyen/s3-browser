# react-frontend — SP-21/sql_connect_modal — F16, F17, F18 — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có.
## Kết quả
- File: frontend/src/pages/sql/stores/dbProfileStore.ts, frontend/src/pages/sql/modals/dbProfile/{dbProfileSchema,DbProfileModal}.tsx|ts, frontend/src/pages/sql/navbar/{SqlHeaderButtonGroup,DbProfiles}.tsx, frontend/src/locales/*/pages/sql/modals/dbProfileModal.json (7 ngôn ngữ).
- Function đã sửa: store `connectWithInput` (mới); `toConnectDbInput` (mới), `getDefaultDbProfileForm`, `toFormValues`, schema (thêm savePassword); DbProfileModal (onSubmitConnect, onSubmitTestConnection, onClickTestConnection mới); SqlHeaderButtonGroup.onClickConnect (mới); DbProfiles.onClickConnect.
- Test cũ cần cập nhật: SqlHeaderButtonGroup.test (PlugZap trước đây toast no-backend, nay mở modal connect); test so sánh toàn bộ form mặc định/toFormValues cần thêm savePassword:false.
- s3b-check verify --only fe --skip-tests: mọi mục PASS. Cỡ giao diện: chưa xem tay.
## Tiến độ
- F16, F17, F18 xong; biome, verify fe PASS; graphify update chạy.
<!-- end -->
