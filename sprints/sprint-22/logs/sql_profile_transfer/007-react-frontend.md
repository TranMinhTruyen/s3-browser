# react-frontend — SP-22/sql_profile_transfer — F1, F2 — 2026-12-21
- Trạng thái: XONG
## Cần xử lý
- Test cần tester xem: `ConnectionProfilesExport.test.tsx:62` tsc TS2769 (setState `connectionProfiles` kiểu); `SqlHeaderButtonGroupImport.test.tsx:121` oxlint no-unsafe-optional-chaining. Không sửa test.
## Thiết kế
- F1: hai modal chuyển sang `components/modals/profileFile/`, nhận `hasSecret`/`onExport`/`onImport`; `showImportPasswordModal<T>` generic ở lazyModals.
- F2: `addImported` trong store; `SqlHeaderButtonGroup` import (ref chặn bấm đôi, ActionIcon tự loading); `DbProfiles` Export; xoá `notifyNoBackend` + key `noBackend` ở 7 locale.
## Kết quả
- vitest các thư mục components, pages/s3/navbar, pages/sql: 3015/3015 PASS. s3b-check fe: biome, knip, i18n PASS; tsc/oxlint chỉ còn 2 lỗi ở file test.
