# react-tester — SP-22/sql_profile_transfer — F1, F2 — 2026-12-21
- Trạng thái: XONG
## Kết quả
- Sửa tsc (ConnectionProfilesExport.test.tsx: `getByText` dùng `${p.id}-name`) và oxlint (SqlHeaderButtonGroupImport.test.tsx: bỏ `?.`).
- Thêm test: S3 Export (name rỗng, profile bị xoá khi menu mở), DbProfiles Export (profile bị xoá khi menu mở), SqlHeaderButtonGroup (hai click cùng tick, phủ ref guard).
- s3b-check verify fe: tsc, oxlint, biome, knip, vitest (5713/5713), console sạch PASS.
- Coverage dòng đổi: 8 file đạt; SqlHeaderButtonGroup.tsx L 100%, B 87.5% (7/8). Nhánh thiếu là nhánh ảo của v8 (`if` không có vị trí, từ try/finally trong hàm async), không có mã nguồn tương ứng để test.
