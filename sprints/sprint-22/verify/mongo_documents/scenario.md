# Verify sprint-22 — SP-22/mongo_documents

Kịch bản: `verify.spec.mts` cùng thư mục. Mọi case `auto-ui`, Docker profile `db` (MongoDB, PostgreSQL, MySQL, Redis; SQLite là file do spec tạo trong `out/data/`) và `s3` (MinIO); riêng VF-MGD-20 cần thêm `mssql` (SQL Server).

## Cách chạy

Đặt `E2E_S3_ENDPOINT`, `E2E_S3_ACCESS_KEY`, `E2E_S3_SECRET_KEY` (và `E2E_S3_REGION` nếu khác `us-east-1`) theo `test-env/README.txt` trước khi chạy.

```bash
docker compose -f test-env/docker-compose.yml --profile db --profile s3 --profile mssql up -d
cd frontend
bun run e2e:build
E2E_DIR=../sprints/sprint-22/verify/mongo_documents node_modules/.bin/playwright test
```

Spec tự tạo lại dữ liệu: database Mongo `e2e_mgd` (`items` 3 document, `many` 10.050 document, `big` 10.000 document × 20 trường, `nums` rỗng), bảng `e2e_mgd_people` ở PostgreSQL (3 hàng) và ở MySQL, schema PostgreSQL `e2e_mgd_erd` (bảng `items`), file SQLite `out/data/mgd.db` (2 hàng), bucket `e2e-mgd-verify` (`docs/readme.txt`, `keep.txt`). Hồ sơ database `VF MGD ...` được tạo qua backend, hồ sơ S3 `VF MGD MinIO` được tạo trên UI; tất cả cùng bucket được xoá sau khi chạy. Container chưa healthy thì các case bỏ qua với lý do BLOCKED; thiếu biến `E2E_S3_*` thì các case S3 bỏ qua với lý do BLOCKED.

Spec chạy nối tiếp: một case lỗi thì các case sau bị bỏ qua, nên chạy riêng từng mã bằng `--grep "VF-MGD-nn "`. VF-MGD-18 chia 24 test (hai theme × ba cỡ × bốn nhóm `trang S3`, `hộp thoại, toast`, `trang SQL`, `cửa sổ ERD`), mỗi test tối đa 180 s. Không đặt `--global-timeout` ngắn hơn thời gian chạy: hết giờ toàn cục thì bước dọn bị cắt; dữ liệu sót được xoá ở đầu lượt chạy sau.

VF-MGD-19 tới 23 (huỷ SQL) là nhóm riêng, không nối tiếp. Spec tự tạo rồi xoá bảng `e2e_mgd_cancel` (PostgreSQL và SQL Server `master`), `e2e_mgd_big` (PostgreSQL, 500.000 hàng) và hồ sơ `VF MGD MSSQL`. SQL Server chưa healthy thì chỉ VF-MGD-20 bỏ qua với lý do BLOCKED.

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
| VF-MGD-14 | UI-12 | Hai theme, ba cỡ: mở bảng PostgreSQL, View ERD ở schema `e2e_mgd_erd`; thêm tab trống, chọn hồ sơ (ra `public`); rê nhãn cho tooltip mở, giữ kéo 1 giây, rê qua nút +, thả, rê lại; thêm tab SQL và kéo | Nền tab chọn ERD bằng nền tab chọn SQL và nền thanh công cụ, phần nối chạm thanh công cụ, cạnh trái tab đầu thẳng; không khung hình nào nhãn tab trống; đang kéo không tooltip; thả thì đổi chỗ, rê lại có tooltip | auto-ui |
| VF-MGD-15 | TAB-1, TAB-2, UI-17, UI-18 | Hai theme, ba cỡ, ở S3, SQL, ERD với ba tab: chọn tab đầu, giữa, cuối; còn một tab; thêm tab; đóng tab cuối; kéo tab đầu xuống cuối; viewport rộng 1000px, thêm tab tới tràn, cuộn hết phải. Ở tab cuối đang chọn đo khoảng tới nút đứng sau (nút + khi không tràn, nút cuộn "<" khi tràn) | Đầu: trái thẳng, phải cong; giữa: hai chân; cuối: hai chân (chân phải giống chân trái); một tab: trái thẳng, phải cong; tràn: tab cuối đủ hai chân, không bị cắt. Khoảng từ tab cuối tới nút + hoặc "<" trong khoảng [chân − 1px, chân] (chân = 15 / 16 / 18px; sai số 0,5px), chân không đè nút; nút + không xê dịch khi đổi tab chọn; ba nơi cùng chiều cao dải và khoảng cách tới nút + (lệch ≤ 0,5px) | auto-ui |
| VF-MGD-16 | UI-14, UI-17 | Hai theme, ba cỡ, ở S3, SQL, ERD với ba tab: chọn tab đầu, giữ kéo tab giữa; rê quá đầu, quá cuối dải, Esc; kéo thật nhanh tab đầu quá cuối rồi thả; viewport rộng 1000px, thêm tab tới tràn, kéo tab cuối về hai đầu khung cuộn, Esc (3 lượt kéo mỗi nơi) | Tab kéo được chọn ngay, nội dung đổi theo, ảnh kéo cùng màu, cùng vị trí dọc và phần nối như tab chọn, đủ hai chân; quá đầu: dừng đúng chỗ tab đầu (≤ 1px), cạnh trái thẳng, không đè viền trái; quá cuối: dừng đúng chỗ tab cuối (≤ 1px), đủ hai chân, chân không đè nút +; Esc: thứ tự cũ, vẫn được chọn; kéo nhanh: vào cuối; tràn: dừng ở mép khung cuộn (≤ 1px), chân không đè mũi tên | auto-ui |
| VF-MGD-17 | UI-15 | SQL ba tab, kéo tab đầu (chưa chọn): phủ 45%, 55% ô tab giữa; rung ±3px quanh ngưỡng 30 lần; kéo ngược 10px, 30px; phủ lại 55%, Esc. Thả khi phủ 70%; lặp lại với giảm chuyển động. S3, ERD: một lượt kéo đổi chỗ và thả | 45%: chưa nhường; 55%: nhường; rung: không đổi thêm lần nào; ngược 10px: chưa trả, 30px: trả; Esc: về chỗ cũ, vẫn được chọn; thả: trượt vào chỗ, xong trong 300 ms, lệch ≤ 1px, không thấy hai bản; giảm chuyển động: vào ngay; S3, ERD: đổi chỗ | auto-ui |
| VF-MGD-18 | UI-16 | Hai theme, ba cỡ: đo góc trên của tab đang chọn, rồi đo ở S3 (ô tìm, nút toolbar, thẻ bucket, khung nội dung, menu, tooltip, checkbox, nút Back), modal upload, kết nối (MinIO, rồi kiểu đăng nhập OIDC), Settings, toast cảnh báo SSO sắp hết hạn (giả lập bằng event của Wails, không bấm nút), SQL (thẻ profile, hàng cây, toolbar Data, nút đóng tab, khung nội dung, popup gợi ý, panel tìm), cây document của `items`, ERD | Tab: 9,625 / 11 / 12,375px (small, medium, large). Nút, ô nhập, thẻ, khung, hàng cây, menu, tooltip, modal, toast và nút trong toast, node ERD, panel tìm, popup gợi ý: bằng tab (chênh ≤ 0,1px). Checkbox, nút đóng tab, `ActionIcon` cỡ `sm`, nút trong hàng Tree: 0.5rem (7 / 8 / 9px). Ô tìm, nút trong modal và Settings (cả "Chọn file", "Đăng nhập OIDC", "Bỏ mục đã chọn"), nút zoom ERD: bo ≥ nửa chiều cao. Chữ và icon không bị góc cắt (xem ảnh zoom) | auto-ui |
| VF-MGD-19 | Q47, Q49, Q50 | PostgreSQL: chạy `INSERT; SELECT 1; SELECT pg_sleep(20); DELETE; SELECT 2`, khi `pg_sleep` đang chạy thì bấm Huỷ (viewport 1920×1080) | Nút Huỷ khoá, quay, Run khoá; Messages có 5 dòng: 1 dòng ghi, 1 dòng đọc, "Canceled", "Not run", "Not run", không mã lỗi; dòng INSERT có trong bảng, DELETE không chạy | auto-ui |
| VF-MGD-20 | Q52, Q55 | SQL Server: `WAITFOR DELAY '00:00:20'`, Huỷ; chạy `SELECT 1` ngay sau; chạy `WAITFOR DELAY '00:00:03'; INSERT ...` rồi Huỷ ngay | "Canceling..." khoảng 5 s (đo 4–7 s) rồi "Canceled"; `SELECT 1` có kết quả; lượt cuối: dòng có trong bảng, Messages chỉ hiện thời gian, không có "0 row(s) affected" | auto-ui |
| VF-MGD-21 | Q51 | PostgreSQL: SELECT 200.000 dòng (ngủ 50 ms mỗi 1.000 dòng để kịp bỏ tick), bật Fetch All rồi bỏ tick, cuộn cuối | Ô Fetch All khoá; hiện dòng báo kết quả bị cắt; cuộn cuối, sau 2 s số dòng không tăng | auto-ui |
| VF-MGD-22 | Q53 | Phiên psql giữ khoá bảng, chạy `INSERT` rồi đóng tab (Don't save), nhả khoá ngay; sau đó tab mới chạy `SELECT pg_sleep(20)` rồi đóng | Lượt INSERT: toast đã lưu và có dòng trong bảng, hoặc không toast và không có dòng; lượt SELECT: không toast | auto-ui |
| VF-MGD-23 | Q46 | Tab Data bảng 500.000 hàng: Fetch All rồi bỏ tick | Dừng ngay (≤ 1 s), số dòng không tăng nữa | auto-ui |

Kéo tab (VF-MGD-16, 17): trang có thể sập ở lượt kéo dài thứ 13 trên Edge ẩn (log `084-investigator.md` cùng sprint), nên mỗi trang kéo tối đa 8 lượt rồi tải lại hoặc mở cửa sổ mới. Trang sập trong giới hạn này thì ghi "Lỗi", không chạy lại cho qua. Khi chụp lúc đang giữ kéo, spec chặn sự kiện `resize` để ảnh phóng to không làm huỷ lượt kéo. "Không thấy hai bản" được tính là: không khung hình nào tab thật đã hiện mà ảnh kéo còn lệch nó hơn 1px.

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
- VF-MGD-14 (`<theme>` = light, dark; `<cỡ>` = small, medium, large; tiền tố `VF-MGD-14-<theme>-<cỡ>`): `-sql.png`, `-sql-zoom1.png`, `-erd.png`, `-erd-zoom1.png`, `-label.png`, `-tooltip.png`, `-drag.png`, `-dropped.png`, `-sql-drag.png`
- VF-MGD-15 (tiền tố `VF-MGD-15-<theme>-<cỡ>-<nơi>`, `<nơi>` = s3, sql, erd): `-last.png`, `-last-zoom1.png`, `-last-zoom2.png`, `-overflow.png` (viewport 1000px), `-overflow-zoom1.png`, `-overflow-zoom2.png`; riêng cỡ medium thêm `-first.png`, `-first-zoom1.png`, `-middle.png`, `-middle-zoom1.png`, `-single.png`, `-single-zoom1.png`, `-closed.png`, `-closed-zoom1.png`, `-dragged.png`, `-dragged-zoom1.png`
- VF-MGD-16 (tiền tố `VF-MGD-16-<theme>-<cỡ>-<nơi>`, `<nơi>` = s3, sql, erd): `-mid.png`, `-mid-zoom1.png`, `-end.png`, `-end-zoom1.png`; riêng cỡ medium thêm `-start.png`, `-start-zoom1.png`, `-fast.png`, `-overflow.png` (viewport 1000px), `-overflow-zoom1.png`
- VF-MGD-17: `VF-MGD-17-45.png`, `VF-MGD-17-55.png`, `VF-MGD-17-jitter.png`, `VF-MGD-17-back30.png`, `VF-MGD-17-esc.png`, `VF-MGD-17-drop-held.png`, `VF-MGD-17-drop.png`, `VF-MGD-17-reduced-held.png`, `VF-MGD-17-reduced.png`, `VF-MGD-17-s3.png`, `VF-MGD-17-erd.png`
- VF-MGD-18 (chỉ chụp ở cỡ medium, hai theme; tiền tố `VF-MGD-18-<theme>-medium`; mỗi phần tử được đo có một ảnh zoom, `-zoom1.png` tới `-zoom<n>.png` theo số ghi chú): `-s3.png` (n = 5), `-menu.png` (1), `-tooltip.png` (1), `-objects.png` (2), `-upload.png` (4), `-connect.png` (2), `-oidc.png` (1), `-settings.png` (4), `-toast.png` (2), `-sql.png` (5), `-popup.png` (1), `-find.png` (3), `-tree.png` (2), `-erd.png` (4). Spec chỉ đo bo góc; việc chữ, icon không bị góc cắt do người kiểm xem ảnh zoom.
- VF-MGD-19: `VF-MGD-19-01.png`, `VF-MGD-19-01-zoom1.png`, `VF-MGD-19-02.png`
- VF-MGD-20: `VF-MGD-20-01.png`, `VF-MGD-20-01-zoom1.png`, `VF-MGD-20-02.png`, `VF-MGD-20-03.png`, `VF-MGD-20-04.png`, `VF-MGD-20-04-zoom1.png`
- VF-MGD-21: `VF-MGD-21-01.png`, `VF-MGD-21-01-zoom1.png`, `VF-MGD-21-02.png`
- VF-MGD-22: `VF-MGD-22-01.png`, `VF-MGD-22-02.png`, `VF-MGD-22-03.png`
- VF-MGD-23: `VF-MGD-23-01.png`, `VF-MGD-23-01-zoom1.png`

## Kết quả

Ngày chạy: 2026-12-26 | Log: logs/mongo_documents/162-verifier.md

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-MGD-01 | ĐẠT | out/VF-MGD-01-pg.png, out/VF-MGD-01-mongo.png, out/VF-MGD-01-readonly.png | R16 vòng 2 |
| VF-MGD-02 | ĐẠT | out/VF-MGD-02-selected.png, out/VF-MGD-02-cleared.png, out/VF-MGD-02-edit.png | R16 vòng 2 |
| VF-MGD-03 | ĐẠT | out/VF-MGD-03-sql-selected.png, out/VF-MGD-03-mongo-cleared.png | R16 vòng 2 |
| VF-MGD-04 | ĐẠT | out/VF-MGD-04-loaded.png, out/VF-MGD-04-collapsed.png, out/VF-MGD-04-grid.png | R16 vòng 2 |
| VF-MGD-05 | ĐẠT | out/VF-MGD-05-line.png, out/VF-MGD-05-count.png | R16 vòng 2 |
| VF-MGD-06 | ĐẠT | out/VF-MGD-06.png | R16 vòng 2 |
| VF-MGD-07 | ĐẠT | out/VF-MGD-07.png | R16 vòng 2; đạt ngưỡng trong spec; WebView2 chưa kiểm |
| VF-MGD-08 | ĐẠT | out/VF-MGD-08-small-toolbar.png, out/VF-MGD-08-medium-toolbar.png, out/VF-MGD-08-large-toolbar.png | R16 vòng 2; 3/3 cỡ đạt |
| VF-MGD-09 | ĐẠT | out/VF-MGD-09-light-data.png, out/VF-MGD-09-dark-data.png, out/VF-MGD-09-light-s3-objects.png, out/VF-MGD-09-dark-s3-objects.png | R16 vòng 2; SQL và S3, light và dark đạt |
| VF-MGD-10 | ĐẠT | out/VF-MGD-10-pick.png, out/VF-MGD-10-reload.png | R16 vòng 2 |
| VF-MGD-11 | ĐẠT | out/VF-MGD-11-pg.png, out/VF-MGD-11-mongo.png, out/VF-MGD-11-redis.png, out/VF-MGD-11-s3-bucket.png, out/VF-MGD-11-s3-folder.png | R16 vòng 2; cây database và S3 đạt |
| VF-MGD-12 | ĐẠT | out/VF-MGD-12-medium-card.png, out/VF-MGD-12-sql-dragged.png, out/VF-MGD-12-s3-card.png, out/VF-MGD-12-s3-dragged.png | R16 vòng 2; SQL ba cỡ và S3 đạt |
| VF-MGD-13 | ĐẠT | out/VF-MGD-13-disconnect.png, out/VF-MGD-13-delete.png, out/VF-MGD-13-unsaved.png | R16 vòng 2 |
| VF-MGD-14 | ĐẠT | out/VF-MGD-14-light-medium-sql.png, out/VF-MGD-14-light-medium-erd.png, out/VF-MGD-14-dark-large-sql-drag.png | R16 vòng 2; 6/6 biến thể đạt |
| VF-MGD-15 | ĐẠT | out/VF-MGD-15-light-medium-erd-last.png, out/VF-MGD-15-light-small-sql-last.png, out/VF-MGD-15-light-large-erd-last.png | R16 vòng 2; 6/6 biến thể đạt |
| VF-MGD-16 | ĐẠT | out/VF-MGD-16-light-medium-erd-end.png, out/VF-MGD-16-dark-medium-erd-fast.png | R16 vòng 2; 6/6 biến thể đạt |
| VF-MGD-17 | ĐẠT | out/VF-MGD-17-45.png, out/VF-MGD-17-55.png, out/VF-MGD-17-jitter.png, out/VF-MGD-17-drop.png, out/VF-MGD-17-erd.png | R16 vòng 2 |
| VF-MGD-18 | ĐẠT | out/VF-MGD-18-light-medium-settings.png, out/VF-MGD-18-light-medium-sql.png, out/VF-MGD-18-light-medium-tree.png, out/VF-MGD-18-dark-medium-erd.png, out/VF-MGD-18-light-medium-s3.png, out/VF-MGD-18-dark-medium-s3.png | R16 vòng 2; 24/24 biến thể đạt |
| VF-MGD-19 | ĐẠT | out/VF-MGD-19-01.png, out/VF-MGD-19-01-zoom1.png, out/VF-MGD-19-02.png | R16 vòng 2 |
| VF-MGD-20 | ĐẠT | out/VF-MGD-20-01.png, out/VF-MGD-20-01-zoom1.png, out/VF-MGD-20-02.png, out/VF-MGD-20-03.png, out/VF-MGD-20-04.png, out/VF-MGD-20-04-zoom1.png | R16 vòng 2 |
| VF-MGD-21 | ĐẠT | out/VF-MGD-21-01.png, out/VF-MGD-21-01-zoom1.png, out/VF-MGD-21-02.png | R16 vòng 2 |
| VF-MGD-22 | ĐẠT | out/VF-MGD-22-01.png, out/VF-MGD-22-02.png, out/VF-MGD-22-03.png | R16 vòng 2 |
| VF-MGD-23 | ĐẠT | out/VF-MGD-23-01.png, out/VF-MGD-23-01-zoom1.png | R16 vòng 2 |
