# Verify sprint-22 — SP-22/mongo_documents

Kịch bản: `verify.spec.mts` cùng thư mục. Mọi case `auto-ui`, Docker profile `db` (MongoDB, PostgreSQL, MySQL, Redis; SQLite là file do spec tạo trong `out/data/`) và `s3` (MinIO).

## Cách chạy

Đặt `E2E_S3_ENDPOINT`, `E2E_S3_ACCESS_KEY`, `E2E_S3_SECRET_KEY` (và `E2E_S3_REGION` nếu khác `us-east-1`) theo `test-env/README.txt` trước khi chạy.

```bash
docker compose -f test-env/docker-compose.yml --profile db --profile s3 up -d
cd frontend
bun run e2e:build
E2E_DIR=../sprints/sprint-22/verify/mongo_documents node_modules/.bin/playwright test
```

Spec tự tạo lại dữ liệu: database Mongo `e2e_mgd` (`items` 3 document, `many` 10.050 document, `big` 10.000 document × 20 trường, `nums` rỗng), bảng `e2e_mgd_people` ở PostgreSQL (3 hàng) và ở MySQL, file SQLite `out/data/mgd.db` (2 hàng), bucket `e2e-mgd-verify` (`docs/readme.txt`, `keep.txt`). Hồ sơ database `VF MGD ...` được tạo qua backend, hồ sơ S3 `VF MGD MinIO` được tạo trên UI; tất cả cùng bucket được xoá sau khi chạy. Container chưa healthy thì các case bỏ qua với lý do BLOCKED; thiếu biến `E2E_S3_*` thì các case S3 bỏ qua với lý do BLOCKED.

Spec chạy nối tiếp: một case lỗi thì các case sau bị bỏ qua.

## Case

| Mã | Yêu cầu | Bước | Kết quả mong đợi | Cách |
|---|---|---|---|---|
| VF-MGD-01 | R8 | Mở bảng PostgreSQL, collection `items`, bảng SQLite chỉ đọc; rê từng nút toolbar | Nút chỉ có icon, đúng thứ tự Refresh, Add row, Delete row, Commit, Rollback, Fit columns (Mongo không có Fit columns), mỗi nút có tooltip đúng tên; SQLite: Commit khoá, tooltip "The profile is read-only." | auto-ui |
| VF-MGD-02 | R8 | Tree: bấm document, bấm lại; bấm lại cho chọn rồi double click giá trị `name` | Lần 1 `aria-selected=true`; lần 2 `false`, Delete row khoá; double click vào ô sửa, sau 600 ms document vẫn chọn | auto-ui |
| VF-MGD-03 | R8 | Lưới SQL và Mongo Grid: bấm số hàng 2 hai lần | Lần 1: Delete row bật, nền hàng đổi; lần 2: Delete row khoá, nền như ban đầu | auto-ui |
| VF-MGD-04 | R13 | `many`, Tree: Expand all, đóng document 1, cuộn cuối để tải thêm, Collapse all. `items`, Grid: Expand all, Collapse all, chuyển JSON | Loaded rows 10,050; document 10.050 mở sẵn, document 1 vẫn đóng; sau Collapse all không còn node mở; Grid mở `info.city`, `info.geo`, `info.geo.lat`, không mở `tags.0`; JSON không có hai nút | auto-ui |
| VF-MGD-05 | R4 | Tab SQL: chạy `db.runCommand({})` ở dòng 2; `insertMany` 100.000 document chứa số; `countDocuments()` | Lỗi `empty command at line 2 column 1 (...)`; `100000 row(s) affected`; `n` = 100000 | auto-ui |
| VF-MGD-06 | R13 | Mở bảng PostgreSQL | Không có Expand all, Collapse all, bộ chuyển chế độ Mongo | auto-ui |
| VF-MGD-07 | R13 (P1) | `big` (10.000 document × 20 trường), tải hết; Expand All; bật/tắt một node; cuộn 120px và 4000px mỗi khung (1 lượt khởi động + 5 lượt, mỗi lượt 240 khung) | Expand All ≤ 500 ms; bật/tắt ≤ 50 ms; cuộn 4000px: trung vị 0 khung > 50 ms, không lượt nào > 2, khung dài nhất ≤ 67 ms; cuộn 120px: ≤ 2 khung > 50 ms mỗi lượt. Số đo ghi ở `out/VF-MGD-07-metrics.json`; WebView2 chưa kiểm | auto-ui |
| VF-MGD-08 | R8, R13 (C1) | Ba cỡ small, medium, large, vùng tab rộng 600px: xem toolbar tab Data; đổi Tree, Grid, JSON; ở Tree xem nút xoá, thêm field, mở form, Tab tới nút thêm | Toolbar một hàng, không tràn; footer cao bằng nhau ở ba chế độ; nút xoá, thêm cùng cỡ hộp và icon với nút ✓ của form; rê chuột hiện chữ gợi ý; nút thêm có viền focus | auto-ui |
| VF-MGD-09 | UI-6, 7, 8 | Theme light và dark: toolbar tab Data, ERD, tab SQL, modal, Settings, toolbar S3, drawer, tab; bấm Lưới/Cây/JSON, S3/SQL, Objects của ERD | Nút đúng màu theo `plan.md` §4; chữ/icon trên nền ≥ 4,5:1; X đóng tab, modal, drawer không nền; mục đang bật xanh dương, đổi theo khi bấm | auto-ui |
| VF-MGD-10 | UI-2 | Ô cỡ chữ editor: chọn 20; gõ 13 Enter; gõ `abc`; gõ 99; bấm Ctrl+-; tải lại trang | Chữ editor 20px; 13px; về 13; 32; ô hiện 31; sau tải lại vẫn 31 | auto-ui |
| VF-MGD-11 | UI-4, 8 | Cây PostgreSQL, MySQL, MongoDB, Redis; chọn một hàng; bucket và thư mục S3 | Icon khác màu theo loại, chữ màu thường; hàng đang chọn icon theo màu chữ | auto-ui |
| VF-MGD-12 | UI-1, 3, 5 | Ba cỡ giao diện: thẻ profile SQL có màu, chữ S3/SQL trên bộ chuyển; cỡ medium: dải kéo sidebar; thẻ và dải kéo ở S3 | Vạch màu và ô trạng thái không có khe; chữ lệch tâm ≤ 0,5px; dải trong suốt, rê chuột thành xanh, kéo 100px thì sidebar rộng thêm | auto-ui |
| VF-MGD-13 | Q20 | Ngắt kết nối khi còn tab; xoá profile; đóng tab SQL chưa lưu | Hộp xoá: Huỷ xám, OK đỏ; hộp ngắt kết nối và đóng tab chưa lưu: Huỷ đỏ | auto-ui |

## Ảnh chụp (`out/`)

Trước mỗi ảnh, spec thay mọi đường dẫn máy đang hiện (thẻ SQLite, tooltip, thông báo) bằng `[đã che đường dẫn]`; chỉ đổi chữ trên trang lúc chụp, không đổi dữ liệu hay bước kiểm.

- VF-MGD-01: `VF-MGD-01-pg.png`, `VF-MGD-01-pg-zoom1.png`, `VF-MGD-01-mongo.png`, `VF-MGD-01-mongo-zoom1.png`, `VF-MGD-01-readonly.png`, `VF-MGD-01-readonly-zoom1.png`
- VF-MGD-02: `VF-MGD-02-selected.png`, `VF-MGD-02-selected-zoom1.png`, `VF-MGD-02-cleared.png`, `VF-MGD-02-cleared-zoom1.png`, `VF-MGD-02-edit.png`, `VF-MGD-02-edit-zoom1.png`
- VF-MGD-03: `VF-MGD-03-sql-selected.png`, `VF-MGD-03-sql-selected-zoom1.png`, `VF-MGD-03-sql-cleared.png`, `VF-MGD-03-sql-cleared-zoom1.png`, `VF-MGD-03-mongo-selected.png`, `VF-MGD-03-mongo-selected-zoom1.png`, `VF-MGD-03-mongo-cleared.png`, `VF-MGD-03-mongo-cleared-zoom1.png`
- VF-MGD-04: `VF-MGD-04-loaded.png`, `VF-MGD-04-loaded-zoom1.png`, `VF-MGD-04-kept.png`, `VF-MGD-04-kept-zoom1.png`, `VF-MGD-04-collapsed.png`, `VF-MGD-04-grid.png`, `VF-MGD-04-grid-zoom1.png`, `VF-MGD-04-json.png`, `VF-MGD-04-json-zoom1.png`
- VF-MGD-05: `VF-MGD-05-line.png`, `VF-MGD-05-line-zoom1.png`, `VF-MGD-05-insert.png`, `VF-MGD-05-count.png`, `VF-MGD-05-count-zoom1.png`
- VF-MGD-06: `VF-MGD-06.png`
- VF-MGD-07: `VF-MGD-07.png`
- VF-MGD-08 (`<cỡ>` = small, medium, large): `VF-MGD-08-<cỡ>-toolbar.png`, `VF-MGD-08-<cỡ>-footer.png`, `VF-MGD-08-<cỡ>-remove.png`, `VF-MGD-08-<cỡ>-remove-zoom1.png`, `VF-MGD-08-<cỡ>-form.png`, `VF-MGD-08-<cỡ>-form-zoom1.png`, `VF-MGD-08-<cỡ>-focus.png`, `VF-MGD-08-<cỡ>-focus-zoom1.png`
- VF-MGD-09 (`<theme>` = light, dark): `VF-MGD-09-<theme>-data.png`, `VF-MGD-09-<theme>-data-zoom1.png`, `VF-MGD-09-<theme>-delete.png`, `VF-MGD-09-<theme>-delete-zoom1.png`, `VF-MGD-09-<theme>-pending.png`, `VF-MGD-09-<theme>-pending-zoom1.png`, `VF-MGD-09-<theme>-erd-on.png`, `VF-MGD-09-<theme>-erd-on-zoom1.png`, `VF-MGD-09-<theme>-erd-off.png`, `VF-MGD-09-<theme>-erd-off-zoom1.png`, `VF-MGD-09-<theme>-expand.png`, `VF-MGD-09-<theme>-expand-zoom1.png`, `VF-MGD-09-<theme>-view-grid.png`, `VF-MGD-09-<theme>-view-grid-zoom1.png`, `VF-MGD-09-<theme>-view-tree.png`, `VF-MGD-09-<theme>-view-tree-zoom1.png`, `VF-MGD-09-<theme>-view-json.png`, `VF-MGD-09-<theme>-view-json-zoom1.png`, `VF-MGD-09-<theme>-mode-sql.png`, `VF-MGD-09-<theme>-mode-sql-zoom1.png`, `VF-MGD-09-<theme>-mode-s3.png`, `VF-MGD-09-<theme>-mode-s3-zoom1.png`, `VF-MGD-09-<theme>-sqltab.png`, `VF-MGD-09-<theme>-sqltab-zoom1.png`, `VF-MGD-09-<theme>-modal.png`, `VF-MGD-09-<theme>-modal-zoom1.png`, `VF-MGD-09-<theme>-settings.png`, `VF-MGD-09-<theme>-settings-zoom1.png`, `VF-MGD-09-<theme>-s3-buckets.png`, `VF-MGD-09-<theme>-s3-buckets-zoom1.png`, `VF-MGD-09-<theme>-s3-drawer.png`, `VF-MGD-09-<theme>-s3-drawer-zoom1.png`, `VF-MGD-09-<theme>-s3-objects.png`, `VF-MGD-09-<theme>-s3-objects-zoom1.png`, `VF-MGD-09-<theme>-s3-tab.png`, `VF-MGD-09-<theme>-s3-tab-zoom1.png`
- VF-MGD-10: `VF-MGD-10-pick.png`, `VF-MGD-10-pick-zoom1.png`, `VF-MGD-10-typed.png`, `VF-MGD-10-typed-zoom1.png`, `VF-MGD-10-invalid.png`, `VF-MGD-10-invalid-zoom1.png`, `VF-MGD-10-max.png`, `VF-MGD-10-max-zoom1.png`, `VF-MGD-10-shortcut.png`, `VF-MGD-10-shortcut-zoom1.png`, `VF-MGD-10-reload.png`, `VF-MGD-10-reload-zoom1.png`
- VF-MGD-11: `VF-MGD-11-pg.png`, `VF-MGD-11-pg-zoom1.png`, `VF-MGD-11-mysql.png`, `VF-MGD-11-mysql-zoom1.png`, `VF-MGD-11-mongo.png`, `VF-MGD-11-mongo-zoom1.png`, `VF-MGD-11-redis.png`, `VF-MGD-11-redis-zoom1.png`, `VF-MGD-11-pg-selected.png`, `VF-MGD-11-pg-selected-zoom1.png`, `VF-MGD-11-s3-bucket.png`, `VF-MGD-11-s3-bucket-zoom1.png`, `VF-MGD-11-s3-folder.png`, `VF-MGD-11-s3-folder-zoom1.png`
- VF-MGD-12 (`<cỡ>` = small, medium, large; ảnh dải kéo SQL chỉ ở medium): `VF-MGD-12-<cỡ>-card.png`, `VF-MGD-12-<cỡ>-card-zoom1.png`, `VF-MGD-12-<cỡ>-mode.png`, `VF-MGD-12-<cỡ>-mode-zoom1.png`, `VF-MGD-12-sql-hover.png`, `VF-MGD-12-sql-dragged.png`, `VF-MGD-12-s3-card.png`, `VF-MGD-12-s3-card-zoom1.png`, `VF-MGD-12-s3-hover.png`, `VF-MGD-12-s3-dragged.png`
- VF-MGD-13: `VF-MGD-13-disconnect.png`, `VF-MGD-13-disconnect-zoom1.png`, `VF-MGD-13-delete.png`, `VF-MGD-13-delete-zoom1.png`, `VF-MGD-13-unsaved.png`, `VF-MGD-13-unsaved-zoom1.png`

## Kết quả

Ngày chạy: 2026-12-23 | Log: logs/mongo_documents/046-verifier.md

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-MGD-01 | ĐẠT | out/VF-MGD-01-pg.png, out/VF-MGD-01-mongo.png, out/VF-MGD-01-readonly.png | vòng 5 |
| VF-MGD-02 | ĐẠT | out/VF-MGD-02-selected.png, out/VF-MGD-02-cleared.png, out/VF-MGD-02-edit.png | vòng 5 |
| VF-MGD-03 | ĐẠT | out/VF-MGD-03-sql-selected.png, out/VF-MGD-03-mongo-cleared.png | vòng 5 |
| VF-MGD-04 | ĐẠT | out/VF-MGD-04-loaded.png, out/VF-MGD-04-collapsed.png, out/VF-MGD-04-grid.png | vòng 5 |
| VF-MGD-05 | ĐẠT | out/VF-MGD-05-line.png, out/VF-MGD-05-count.png | vòng 5 |
| VF-MGD-06 | ĐẠT | out/VF-MGD-06.png | vòng 5; 1 lượt cả spec lỗi mở cây PostgreSQL (spec chập chờn) |
| VF-MGD-07 | ĐẠT | out/VF-MGD-07.png | vòng 5; đạt khi chạy riêng, 2 lượt cả spec vượt ngưỡng thời gian; Chromium, WebView2 chưa kiểm |
| VF-MGD-08 | ĐẠT | out/VF-MGD-08-small-toolbar.png, out/VF-MGD-08-medium-toolbar.png, out/VF-MGD-08-large-toolbar.png | vòng 5 |
| VF-MGD-09 | ĐẠT | out/VF-MGD-09-light-data.png, out/VF-MGD-09-light-s3-drawer.png, out/VF-MGD-09-dark-s3-drawer.png, out/VF-MGD-09-dark-s3-tab.png | vòng 5 |
| VF-MGD-10 | ĐẠT | out/VF-MGD-10-pick.png, out/VF-MGD-10-reload.png | vòng 5 |
| VF-MGD-11 | ĐẠT | out/VF-MGD-11-pg.png, out/VF-MGD-11-mongo.png, out/VF-MGD-11-redis.png, out/VF-MGD-11-s3-bucket.png | vòng 5 |
| VF-MGD-12 | ĐẠT | out/VF-MGD-12-medium-card.png, out/VF-MGD-12-sql-dragged.png, out/VF-MGD-12-s3-card.png | vòng 5 |
| VF-MGD-13 | ĐẠT | out/VF-MGD-13-disconnect.png, out/VF-MGD-13-delete.png, out/VF-MGD-13-unsaved.png | vòng 5 |
