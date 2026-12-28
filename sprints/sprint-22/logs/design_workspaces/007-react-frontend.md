# 007 react-frontend — F3 bước 6, RG-F3-03 (XONG)

- UploadPickerModal.tsx: nút removeSelected đổi sang `color="red" variant="light"`, bỏ import tintedColor.
- Xoá frontend/src/common/theme/tintedColor.ts.
- biome sạch. `s3b-check verify --only fe`: ĐẠT (tsc, oxlint, biome, knip, vitest 5661/5661, coverage PASS). Dòng CẢNH BÁO "Test cũ không bị sửa" khớp danh sách test đã xoá/sửa theo plan.
- `vitest related`: 7 file, 244 test PASS.
