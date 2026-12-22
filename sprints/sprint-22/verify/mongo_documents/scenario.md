# Verify sprint-22 — SP-22/mongo_documents

Kịch bản: `verify.spec.mts` cùng thư mục. Mọi case `auto-ui`, Docker profile `db` (MongoDB, PostgreSQL; SQLite là file do spec tạo trong `out/data/`).

## Cách chạy

```bash
docker compose -f test-env/docker-compose.yml --profile db up -d
cd frontend
bun run e2e:build
E2E_DIR=../sprints/sprint-22/verify/mongo_documents node_modules/.bin/playwright test
```

Spec tự tạo lại dữ liệu: database Mongo `e2e_mgd` (`items` 3 document, `many` 10.050 document, `nums` rỗng), bảng `public.e2e_mgd_people` (3 hàng), file SQLite `out/data/mgd.db` (2 hàng). Hồ sơ `VF MGD ...` được tạo qua backend và xoá sau khi chạy. Container chưa healthy thì các case bỏ qua với lý do BLOCKED.

## Case

| Mã | Yêu cầu | Bước | Kết quả mong đợi | Cách |
|---|---|---|---|---|
| VF-MGD-01 | R8 | Mở bảng PostgreSQL, collection `items`, bảng SQLite chỉ đọc; rê từng nút toolbar | Nút chỉ có icon, đúng thứ tự Refresh, Add row, Delete row, Commit, Rollback, Fit columns (Mongo không có Fit columns), mỗi nút có tooltip đúng tên; SQLite: Commit khoá, tooltip "The profile is read-only." | auto-ui |
| VF-MGD-02 | R8 | Tree: bấm document, bấm lại; bấm lại cho chọn rồi double click giá trị `name` | Lần 1 `aria-selected=true`; lần 2 `false`, Delete row khoá; double click vào ô sửa, sau 600 ms document vẫn chọn | auto-ui |
| VF-MGD-03 | R8 | Lưới SQL và Mongo Grid: bấm số hàng 2 hai lần | Lần 1: Delete row bật, nền hàng đổi; lần 2: Delete row khoá, nền như ban đầu | auto-ui |
| VF-MGD-04 | R13 | `many`, Tree: Expand all, đóng document 1, cuộn cuối để tải thêm, Collapse all. `items`, Grid: Expand all, Collapse all, chuyển JSON | Loaded rows 10,050; document 10.050 mở sẵn, document 1 vẫn đóng; sau Collapse all không còn node mở; Grid mở `info.city`, `info.geo`, `info.geo.lat`, không mở `tags.0`; JSON không có hai nút | auto-ui |
| VF-MGD-05 | R4 | Tab SQL: chạy `db.runCommand({})` ở dòng 2; `insertMany` 100.000 document chứa số; `countDocuments()` | Lỗi `empty command at line 2 column 1 (...)`; `100000 row(s) affected`; `n` = 100000 | auto-ui |
| VF-MGD-06 | R13 | Mở bảng PostgreSQL | Không có Expand all, Collapse all, bộ chuyển chế độ Mongo | auto-ui |

## Ảnh chụp (`out/`)

- VF-MGD-01: `VF-MGD-01-pg.png`, `VF-MGD-01-pg-zoom1.png`, `VF-MGD-01-mongo.png`, `VF-MGD-01-mongo-zoom1.png`, `VF-MGD-01-readonly.png`, `VF-MGD-01-readonly-zoom1.png`
- VF-MGD-02: `VF-MGD-02-selected.png`, `VF-MGD-02-selected-zoom1.png`, `VF-MGD-02-cleared.png`, `VF-MGD-02-cleared-zoom1.png`, `VF-MGD-02-edit.png`, `VF-MGD-02-edit-zoom1.png`
- VF-MGD-03: `VF-MGD-03-sql-selected.png`, `VF-MGD-03-sql-selected-zoom1.png`, `VF-MGD-03-sql-cleared.png`, `VF-MGD-03-sql-cleared-zoom1.png`, `VF-MGD-03-mongo-selected.png`, `VF-MGD-03-mongo-selected-zoom1.png`, `VF-MGD-03-mongo-cleared.png`, `VF-MGD-03-mongo-cleared-zoom1.png`
- VF-MGD-04: `VF-MGD-04-loaded.png`, `VF-MGD-04-loaded-zoom1.png`, `VF-MGD-04-kept.png`, `VF-MGD-04-kept-zoom1.png`, `VF-MGD-04-collapsed.png`, `VF-MGD-04-grid.png`, `VF-MGD-04-grid-zoom1.png`, `VF-MGD-04-json.png`, `VF-MGD-04-json-zoom1.png`
- VF-MGD-05: `VF-MGD-05-line.png`, `VF-MGD-05-line-zoom1.png`, `VF-MGD-05-insert.png`, `VF-MGD-05-count.png`, `VF-MGD-05-count-zoom1.png`
- VF-MGD-06: `VF-MGD-06.png`

## Kết quả

Ngày chạy: 2026-12-22 | Log: logs/mongo_documents/016-verifier.md

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-MGD-01 | KHÔNG ĐẠT | out/results/VF-MGD-01-fail.png, out/results/VF-MGD-01-trace.zip | openDb dòng 160 chờ stroke violet-6, UI dùng opacity; sửa: e2e-writer |
| VF-MGD-02 | KHÔNG ĐẠT | out/results/VF-MGD-02-fail.png | cùng lỗi openDb dòng 160; sửa: e2e-writer |
| VF-MGD-03 | KHÔNG ĐẠT | out/results/VF-MGD-03-fail.png | cùng lỗi openDb dòng 160; sửa: e2e-writer |
| VF-MGD-04 | KHÔNG ĐẠT | out/results/VF-MGD-04-fail.png | cùng lỗi openDb dòng 160; sửa: e2e-writer |
| VF-MGD-05 | KHÔNG ĐẠT | out/results/VF-MGD-05-fail.png | insertText mất dòng trống đầu nên báo line 1 thay vì 2 (dòng 486); gõ Enter thì đúng line 2; sửa: e2e-writer |
| VF-MGD-06 | KHÔNG ĐẠT | out/results/VF-MGD-06-fail.png | cùng lỗi openDb dòng 160; sửa: e2e-writer |
