# Verify SP-21/query_file_types

Phạm vi: R5 (B5, F10) qua app thật ở server mode. Phủ mục "Tiêu chí xong của branch" của `plan/query_file_types.md`. Hộp thoại Open/Save native và thả file vào cửa sổ (`WindowFilesDropped`) không dựng được ở server mode (không có cửa sổ native; gọi hộp thoại sẽ mở hộp thật trên máy chạy test) nên ghi `manual`; phần auto-ui đi qua đường file query không cần hộp thoại: khôi phục workspace có file 5 đuôi, Save tab đã gắn file (RG-F10-01), chạy tab mở từ file với connection.

- Spec: `verify.spec.mts` (cùng thư mục). Ảnh bước: `out/<ID>.png` (chụp bằng `annotatedShot`, viền đỏ + chữ đánh số bước), viewport 1920x1080.
- Locale: `frontend/src/locales/en/` qua `t(ns, key)`: `pages/sql/sqlTab` (`tooltip.saveFile`, `tooltip.execute`, `title.unsaved`, `toast.filesMissing`, `message.rowsReturned`), `pages/sql/sqlNavbar`, `pages/sql/modals/dbProfileModal` (tạo hồ sơ SQLite như `verify/table_data_commit/`). Key mới §4.4 nhóm R5 (`fileFilter.*`, `toast.skippedFiles`) chỉ hiện ở hộp thoại native và toast thả file: kiểm ở case manual.
- Dữ liệu (spec tạo lại mỗi case trong `out/data/`, không sửa `test-env/`):
  - File query UTF-8 không BOM, không xuống dòng: `q.sql` = `SELECT id FROM t ORDER BY id`, `q.js` = `db.items.find({})`, `q.mongodb` = `{"ping": 1}`, `q.redis` = `PING`, `q.txt` = `GET k`.
  - SQLite `qft.sqlite`: `t (id INTEGER PRIMARY KEY)` = 1, 2, 3; hồ sơ `VF QFT SQLite`.
- Workspace: spec đọc từng file bằng `DbHandler.ReadSqlFile` (lấy `encoding`, `bom`, `eol`, `stamp` thật) rồi ghi bố cục bằng `SettingHandler.SaveSqlTabState` (tab `profileId: null`, `query` = nội dung file, `file` = kết quả đọc, `dirty: false`), tải lại trang rồi chuyển sang chế độ SQL để `restoreSqlTabsFromDisk` nạp. Cuối case: tải lại trang (chế độ S3, workspace SQL không mount) rồi ghi bố cục rỗng để case/spec sau không thấy các tab này.

## Case

Ký hiệu task: theo `plan/query_file_types.md`.

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-QFT-01 | F10 (RG-F10-01, RG-F10-03), B5 (đuôi mới không bị chặn ở Go/DLL) | Workspace 5 tab file `q.sql`, `q.js`, `q.mongodb`, `q.redis`, `q.txt` (tab `q.js` đang mở) → chế độ SQL. Đọc lại bố cục bằng `GetTabState`. Ở tab `q.js`: thay nội dung editor bằng `db.items.find({ "a": 1 })` → bấm Save (`tooltip.saveFile`) | 5 nhãn tab đúng tên file; không có toast `toast.filesMissing` (StatSqlFiles nhận mọi đuôi); `sqlTabs` có 5 tab, mọi tab `profileId` null (tab file chưa gắn connection). Sau khi sửa: dấu `title.unsaved` hiện. Sau Save: **không** có hộp thoại, dấu chưa lưu mất trong 10 giây, file `q.js` trên đĩa đúng bằng `db.items.find({ "a": 1 })`. Ảnh `VF-QFT-01.png` (5 tab), `VF-QFT-01-saved.png` | auto-ui |
| VF-QFT-02 | F10 (R5 "tab mở từ file chạy được với connection") | Workspace 1 tab file `q.sql` → tạo hồ sơ `VF QFT SQLite` → ở tab `q.sql` chọn hồ sơ ở combobox → Execute → bấm tab `result.messages` ("Messages") → xoá hồ sơ | Sau Execute có tab "Result 1" (đang chọn) và tab "Messages"; ở tab Messages có dòng `3 row(s) returned`; nhãn tab vẫn `q.sql`. Ảnh `VF-QFT-02.png` | auto-ui |
| VF-QFT-M1 | B5 bước 3, F10 bước 3 | Bản desktop (cài thật): chế độ SQL → Open (Ctrl+O) | Hộp thoại có 4 bộ lọc theo thứ tự "All query files", "SQL files", "MongoDB files", "Redis files"; mặc định "All query files" (rủi ro thứ tự `AddFilter`); chọn 5 file `.sql/.js/.mongodb/.redis/.txt` → 5 tab, tab chưa gắn connection. Huỷ hộp thoại → không toast, không tab mới. Đổi ngôn ngữ sang `vi` → nhãn bộ lọc theo bản dịch | manual |
| VF-QFT-M2 | B5 bước 4, F10 bước 2 | Bản desktop: Save as ở tab nháp gắn hồ sơ MongoDB, Redis, PostgreSQL và tab chưa gắn hồ sơ; ở tab MongoDB gõ tên `abc` không đuôi → Save; ở tab Redis gõ `k.txt` → Save | Tên mặc định lần lượt `query.js` (bộ lọc "MongoDB files"), `query.redis` ("Redis files"), `query.sql` ("SQL files") ×2; `abc` lưu thành `abc.js`; `k.txt` giữ `.txt`. Tab đã có file → Save as đề xuất tên file hiện tại, bộ lọc theo hồ sơ của tab | manual |
| VF-QFT-M3 | B5 bước 5, F10 bước 5 | Bản desktop, chế độ SQL: thả cùng lúc `a.sql`, `b.js`, `c.mongodb`, `d.redis`, `e.txt`, `f.png` vào cửa sổ; lặp ở cỡ small và large | 5 tab mới; toast "1 dropped item(s) were skipped because they are not query files (.sql, .js, .mongodb, .redis, .txt)."; toast không tràn khung ở cả 3 cỡ | manual |
| VF-QFT-M4 | RG-B5-02 | Bản desktop, chế độ S3 trong một bucket: thả `b.js` và `a.sql` | Upload như cũ (không mở tab SQL, không toast bỏ qua) | manual |
| VF-QFT-M5 | R5 "chạy được với connection của 7 DB" | Mở từ file `q.mongodb` (`{"ping": 1}`), `q.redis` (`PING`) và một file `.sql` cho MySQL, MariaDB, SQL Server, PostgreSQL; chọn hồ sơ test-env tương ứng → Execute | Mỗi tab chạy được như tab nháp cùng hồ sơ (kết quả ping/`PONG`/rows) | manual |

## Cách chạy

1. Không cần Docker.
2. Build app server mode (từ `frontend/`): `bun run e2e:build`
3. Chạy (từ `frontend/`, Git Bash):
   ```sh
   E2E_DIR=../sprints/sprint-21/verify/query_file_types \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-21/verify/query_file_types/out/report \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-21/verify/query_file_types/out/results.json \
   node_modules/.bin/playwright test --reporter=list,html,json \
     --output=../sprints/sprint-21/verify/query_file_types/out/results
   ```
   Một case: thêm `-g "VF-QFT-01"`.
4. Kết quả: ảnh `out/VF-QFT-*.png`; report `out/report/index.html`; JSON `out/results.json`; trace `out/results/`.

## Kết quả

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-QFT-01 | ĐẠT | out/VF-QFT-01.png, out/VF-QFT-01-saved.png | |
| VF-QFT-02 | ĐẠT | out/VF-QFT-02.png | vòng 2 (spec đã sửa) |
| VF-QFT-M1 | MANUAL | | hộp thoại native, người dùng test tay |
| VF-QFT-M2 | MANUAL | | hộp thoại native |
| VF-QFT-M3 | MANUAL | | thả file thật |
| VF-QFT-M4 | MANUAL | | thả file thật |
| VF-QFT-M5 | MANUAL | | cần DB mạng |

Chạy ngày 2026-12-10, log: logs/query_file_types/006-verifier.md
