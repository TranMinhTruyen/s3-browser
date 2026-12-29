# e2e-writer — SP-23/db_objects — VF-DBO-01..07 — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
Thư mục `sprints/sprint-23/verify/db_objects/`:

| File | Case |
|---|---|
| `helpers.mts` | dùng chung (hồ sơ, seed qua `docker exec`, mở cây, che đường dẫn, chụp ảnh) |
| `tree_filter.scenario.md`, `tree_filter.spec.mts` | VF-DBO-01, 02 |
| `objects.scenario.md`, `objects.spec.mts` | VF-DBO-03, 04, 05, 06, 07 |

- Case: auto-ui 7, manual 0.
- Docker: profile `db` (01, 03, 04, 06, 07), `mssql` (03); 02, 05 không cần Docker.
- biome, oxlint: sạch (biome chỉ báo info lệch version schema của `biome.json`, có sẵn từ trước).
- Chưa chạy Playwright hay Docker: selector và dữ liệu seed mới kiểm bằng đọc code. Khi một case hỏng vì selector hoặc seed thì gửi lại e2e-writer.
