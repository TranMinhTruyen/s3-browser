# 008 e2e-writer — design_workspaces
Trạng thái: XONG

- Ghi `verify/design_workspaces/scenario.md`, `verify.spec.mts` (biome, oxlint sạch). Chưa chạy.
- 6 case auto-ui, 0 manual. Docker profile: `s3`, `db`.

## Cần xử lý
- Selector chưa kiểm bằng code: nút Upload (`tabLayout tooltip.upload`), `input[type=file]` trong picker, lớp `rowNew/rowEdited/rowDeleted`, radio Grid/Tree/JSON, nhãn rỗng. Verifier sửa theo log nếu lệch.
- VF-DSW-02: chưa mở hai drawer (bucket, object); cần bổ sung nếu verifier thấy thiếu.
- VF-DSW-04 giả định PostgreSQL seed có `orders` và cây bung tới được; VF-DSW-05 giả định Mongo root đăng nhập không cần authSource riêng.
- Màu nghĩa trong VF-DSW-03 chỉ kiểm khi tồn tại `data-status`; chủ yếu dựa vào ảnh.
