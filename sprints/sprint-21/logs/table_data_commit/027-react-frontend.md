# react-frontend — SP-21/table_data_commit — knip ignore (Q64=A) — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
không có
## Kết quả
- Chỉ sửa `frontend/knip.json`: thêm `@xyflow/react` vào `ignoreDependencies`, thêm `"ignoreBinaries": ["go"]`.
- Lý do: `@xyflow/react` dành cho branch `erd_view` (R6), bỏ khỏi ignore khi dùng; `go` là binary không khai báo trong scripts package.json.
- Hint còn lại của knip (stylelint, stylelint-config-standard-scss): ngoài phạm vi, giữ nguyên.
- `bunx knip`: không lỗi. `s3b-check verify --only fe --skip-tests`: ĐẠT (knip PASS).
## Tiến độ
- knip.json sửa, biome check --write, bunx knip + verify fe: PASS
<!-- end -->
