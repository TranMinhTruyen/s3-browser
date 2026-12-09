# Verify SP-21/table_data_commit

Phạm vi hiện có: N14 (SQLite bật WAL khi mở, rủi ro #20, Q26–Q28) qua app thật ở server mode. Case Commit của R2 (N5–F9) planner bổ sung trước khi branch 4 bắt đầu.

- Spec: `verify.spec.mts` (cùng thư mục). Ảnh bước: `out/<ID>.png` (chụp bằng `annotatedShot`, viền đỏ + chữ đánh số bước).
- Locale: `frontend/src/locales/en/` (spec đọc chữ qua `t(ns, key)`; không có key mới cho N14).
- Dữ liệu: SQLite file `out/data/tdc.sqlite`, bảng `items` 25.000 dòng `(id, name = 'item-<id>')`, spec tạo lại mỗi lần chạy bằng `node:sqlite` (journal mode mặc định `delete`).

## Case

Ký hiệu task: theo `plan/table_data_commit.md`.

| ID | Task | Điều kiện | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|---|
| VF-TDC-01 | N14 (Q26, Q28; RG-N14-04) | không cần Docker | Tạo hồ sơ `VF TDC SQLite` trỏ file trên, kết nối. Tab SQL 1 chạy `SELECT id, name FROM items ORDER BY id` (25.000 dòng, trang đầu 10.000: cursor còn giữ). Tab SQL 2 chạy `UPDATE items SET name = 'changed-' \|\| id WHERE id <= 5`. Xoá hồ sơ (ngắt mọi connection) | Tab 1 có hàng `[data-row="0"]` chứa `item-1`. Tab 2: message `5 row(s) affected` hiện trong **4,5 giây** kể từ lúc bấm Execute (trước N14: chờ 5 giây rồi `database is locked`); không có chữ `database is locked` trên trang. Sau khi xoá hồ sơ: `out/data/tdc.sqlite-wal` biến mất trong 15 giây; mở file bằng `node:sqlite`, `PRAGMA journal_mode` = `wal`, dòng `id = 1` có `name = 'changed-1'` | auto-ui |

## Cách chạy

1. Build app server mode (từ `frontend/`): `bun run e2e:build`
2. Chạy (từ `frontend/`, Git Bash):
   ```sh
   E2E_DIR=../sprints/sprint-21/verify/table_data_commit \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-21/verify/table_data_commit/out/report \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-21/verify/table_data_commit/out/results.json \
   node_modules/.bin/playwright test --reporter=list,html,json \
     --output=../sprints/sprint-21/verify/table_data_commit/out/results
   ```
   Một case: thêm `-g "VF-TDC-01"`.
3. Kết quả: ảnh `out/VF-TDC-01.png`; report `out/report/index.html`; JSON `out/results.json`; trace `out/results/`.
