# 002 react-tester (đỏ) F1, F2

Trạng thái: XONG

- Modal: test chuyển sang `frontend/src/test/components/modals/profileFile/{ExportProfileModal,ImportPasswordModal}.test.tsx` (props mới `hasSecret`, `onExport`, `onImport`; assert cũ giữ nguyên); `lazyModals.test.ts` đổi đường dẫn.
- RG-F1-01: `ConnectionProfilesExport.test.tsx`, `S3HeaderButtonGroupImport.test.tsx` (mới); `ConnectionProfiles.test.tsx`, `S3HeaderButtonGroup.test.tsx` chỉ đổi assert props gọi modal (thêm `hasSecret`, `onExport`/`onImport`).
- F2: `SqlHeaderButtonGroupImport.test.tsx`, `dbProfileStoreImport.test.ts` (mới); `DbProfiles.test.tsx`, `SqlHeaderButtonGroup.test.tsx` thay case noBackend; `sqlToast.test.tsx` bỏ case `notifyNoBackend`.
- Trạng thái: test mới FAIL (thiếu code), test cũ khác PASS.
