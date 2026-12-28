# 033 react-frontend: F6 / RG-F6-01

Thiết kế: chỉ thêm 3 prop cho Splitter, khớp ErdWorkspace.tsx:56-58; không thêm CSS, không abstraction.

Đã sửa:
- frontend/src/pages/s3/S3Workspace.tsx: `<Splitter h="100%" lineSize={1} withHandle={false} handleColor="var(--ds-hairline)">`
- frontend/src/pages/sql/SqlWorkspace.tsx: như trên.

Kiểm: biome sạch; s3b-check verify --only fe --skip-tests ĐẠT (tsc, oxlint, biome, knip); vitest related 8 file, 42/42 PASS.
Cỡ giao diện: chưa xem tay.
