# Verify SP-21/known_issues_low (PR #65)

Phạm vi: các known issue mức low đã sửa ở `plan/known_issues_low.md` (N1, B1, F1, F2). Branch chạm ít UI nên case auto-ui chủ yếu là hồi quy luồng chính SQLite và kiểm hàng ảo không lệch pixel. Chỉ hành vi thấy được ở server mode; phần còn lại ghi `manual`.

- Spec: `verify.spec.mts` (cùng thư mục). Ảnh: `out/<ID>.png`.
- Dữ liệu: file SQLite `out/data/kil.sqlite`, spec tự tạo trong `beforeAll` (bảng `users` 25.000 dòng, view `active_users`, index `idx_users_name`, bảng `audit`, trigger `trg_users_insert`). Hồ sơ `VF KIL SQLite`.
- Các case chạy theo thứ tự file (1 worker), dùng chung hồ sơ; mỗi case tự tạo/kết nối hồ sơ nếu chưa có nên chạy lẻ (`-g`) vẫn được.

## Case

| ID | Task | Điều kiện | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|---|
| VF-KIL-01 | N1 (cursor tab Data dùng `LIMIT -1 OFFSET`, không giữ transaction đọc) | không cần Docker | Mở cây → `Tables` → double-click `users` (tab Data, `Loaded rows: 10,000`, cursor còn trang sau) → `common:tab.add`, chọn hồ sơ, chạy `INSERT INTO users (name, email) VALUES (...)` → quay lại tab `users`, tick `tableStructure:fetchAll` | Message `sqlTab:message.rowsAffected` với n=1 hiện trong < 3 giây (không lỗi database locked); sau Fetch all: `Loaded rows: 25,00<d>` | auto-ui |
| VF-KIL-02 | N1 (`first_statement` cắt 500 byte theo ranh giới UTF-8) | không | Tab mới chạy `SELEC '` + 300 ký tự `ệ`; rồi chạy `SELEC 1; SELECT 2` | Dòng SQL trong danh sách message đúng bằng `SELEC '` + 164 ký tự `ệ` (499 byte), trang không có ký tự U+FFFD; câu thứ hai hiện `SELEC 1;` | auto-ui |
| VF-KIL-03 | F1 (`flattenTreeCached`, hồi quy cây) | không | Đóng nhóm `Tables`; kiểm thứ tự; double-click `Tables`; menu chuột phải card → `contextMenu.refresh` | Ngay sau `main`: Tables → Views → Indexes → Triggers; mở Tables thấy `users`, `audit`; sau Refresh `users` vẫn hiện (giữ trạng thái mở) | auto-ui |
| VF-KIL-05 | F2 (`Math.round(estimateSize)`) | không | Ở cỡ small rồi large: mở cây và tab Data `users` | Mọi phần tử hàng ảo (`position:absolute` + `translateY`) đang hiện có `translateY` và `height` là số nguyên px (mảng lỗi rỗng). Ảnh `VF-KIL-05-<size>.png` | auto-ui |
| VF-KIL-06 | F2 (`ConnectionProfiles` 68px, `BucketListView`, `ObjectListView` 36) | MinIO (profile `s3`) và biến `E2E_S3_*` | Tạo hồ sơ MinIO `VF KIL MinIO`, bucket tạm `vf-kil-<thời gian>` có 60 object; ở small rồi large: kiểm danh sách hồ sơ, kết nối, danh sách bucket, mở bucket; cuối case xoá hồ sơ (afterAll xoá bucket) | Như VF-KIL-05 cho cả 3 danh sách. Thiếu biến `E2E_S3_*` → skip `BLOCKED:` | auto-ui |
| VF-KIL-99 | dọn | không | Ngắt kết nối và xoá `VF KIL SQLite` | Card biến mất (không phải case kiểm, không cần ghi kết quả) | auto-ui |
| VF-KIL-04 | F1 (`openProfile(id, retryOnError)`, B4) | — | Cần làm hỏng việc tải cây sau khi kết nối (mất kết nối DB giữa chừng); server mode không giả lập ổn định được | Dừng container DB mạng sau khi kết nối, mở lại cây: hiện `tree.loadError`; bật lại container, mở lại: tải được, không phải ngắt/kết nối lại | manual |
| VF-KIL-07 | F1 (P1, số lần render) | — | Số lần render chỉ đo được bằng React Profiler/unit test | Unit test của `react-tester` đã phủ; người kiểm có thể dùng React DevTools Profiler khi mở/đóng nhóm cây | manual |
| VF-KIL-08 | B1 (`tabConnOf` trả `errTabClosed` trước, `closeAll` đánh dấu kết nối đang mở, SQLite không lưu secret) | — | Hành vi nội bộ Go, không có dấu hiệu UI ổn định | Đã có test Go tạm của `go-tester`; kiểm thêm: tạo hồ sơ SQLite rồi xem DB app không có secret cho hồ sơ đó | manual |
| VF-KIL-09 | F2 (`UploadFileList`, `HistoryModal`) và DPI | — | Upload/History cần hộp thoại chọn file native; DPI 125–150% cần WebView2 | App desktop, DPI 125% và 150%, 3 cỡ: danh sách upload và hàng đầu `HistoryModal` không mờ/lệch nửa pixel | manual |
| VF-KIL-10 | T3, T4, C2, P5 | — | Các mục đóng chỉ bằng đọc code/test | Reviewer đối chiếu checkpoint của branch | manual |

## Cách chạy

1. Docker: VF-KIL-01..05 không cần. VF-KIL-06 cần MinIO (Git Bash, từ gốc repo):
   ```sh
   cd test-env && docker compose --profile s3 up -d --wait && cd ..
   docker compose -p s3b-test ps        # dịch vụ MinIO phải "healthy"
   export E2E_S3_ENDPOINT=... E2E_S3_ACCESS_KEY=... E2E_S3_SECRET_KEY=...   # lấy từ P1 của test-env/test-profiles.txt
   ```
   Không đặt `E2E_S3_*` thì VF-KIL-06 là BLOCKED.
2. Build app server mode (từ `frontend/`): `bun run e2e:build`
3. Chạy (từ `frontend/`, Git Bash):
   ```sh
   E2E_DIR=../sprints/sprint-21/verify/known_issues_low \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-21/verify/known_issues_low/out/report \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-21/verify/known_issues_low/out/results.json \
   node_modules/.bin/playwright test --reporter=list,html,json \
     --output=../sprints/sprint-21/verify/known_issues_low/out/results
   ```
   Lệnh tối thiểu (report về `frontend/e2e/.run/`): `E2E_DIR=../sprints/sprint-21/verify/known_issues_low node_modules/.bin/playwright test`. Chạy một case: thêm `-g "VF-KIL-02"`.
4. Kết quả:
   - Ảnh: `out/<ID>.png`; report HTML `out/report/index.html`; JSON `out/results.json`; trace/ảnh lỗi: `out/results/`.
   - `out/` đã nằm trong `.gitignore` (`sprints/*/verify/*/out/`).

Ghi kết quả: `passed` → ĐẠT; `failed`/`timedOut` → KHÔNG ĐẠT (kèm ảnh/trace); `skipped` với lý do `BLOCKED:` hoặc không chạy → BLOCKED; case `manual` → MANUAL.

| ID | Kết quả (ĐẠT / KHÔNG ĐẠT / BLOCKED / MANUAL) | Bằng chứng (ảnh / trace) | Ghi chú |
|---|---|---|---|
| VF-KIL-01 | ĐẠT | out/VF-KIL-01.png | |
| VF-KIL-02 | ĐẠT | out/VF-KIL-02.png, out/VF-KIL-02-multi.png | |
| VF-KIL-03 | ĐẠT | out/VF-KIL-03.png | |
| VF-KIL-05 | ĐẠT | out/VF-KIL-05-{small,large}.png | |
| VF-KIL-06 | BLOCKED | | Chưa đặt biến `E2E_S3_*` (MinIO profile `s3`), test skip; cần người dùng đặt biến rồi chạy lại |
| VF-KIL-04 | MANUAL | | |
| VF-KIL-07 | MANUAL | | |
| VF-KIL-08 | MANUAL | | |
| VF-KIL-09 | MANUAL | | |
| VF-KIL-10 | MANUAL | | |

Chạy ngày 2026-12-07: 4 ĐẠT, 0 KHÔNG ĐẠT, 1 BLOCKED, 5 MANUAL. Log: `logs/known_issues_low/019-verifier.md`.
