# Verify SP-21/sql_connect_modal (R8)

Phạm vi: R8 của sprint-21 (nút Connect PlugZap ở chế độ SQL mở `DbProfileModal` chế độ connect; Test connection; Connect profile mạng chưa lưu mật khẩu mở modal điền sẵn), Q15=B, Q16=A, Q17=A. Phủ mục "Tiêu chí xong của branch" của `plan/sql_connect_modal.md`. Chỉ hành vi thấy được ở server mode; phần chỉ có ở app desktop ghi `manual`.

- Spec: `verify.spec.mts` (cùng thư mục), `test.describe.configure({ mode: 'serial' })` vì VF-SCM-04 dùng hồ sơ do VF-SCM-03 tạo. Ảnh: `out/<ID>.png` chụp bằng `annotatedShot` (viền đỏ, chữ đánh số bước), viewport 1920x1080 của `frontend/playwright.config.ts`; riêng `VF-SCM-08.png` chụp ở 1280x500 rồi đặt lại 1920x1080 ngay sau ảnh.
- Locale: `frontend/src/locales/en/` qua `t(ns, key)`: key mới của `plan.md` §4.4 nhóm R8 (`dbProfileModal`: `title.connect`, `form.label.savePassword`, `form.button.testConnection`, `toast.testSucceeded`), `common:button.connect`, `sqlNavbar:tooltip.connect`, `sqlNavbar:toast.connected`, `messages/ipcMessage:db.DBE016` (so phần chữ cố định trước `[`).
- Hồ sơ PostgreSQL: host `E2E_DB_HOST` (mặc định `127.0.0.1`), cổng `POSTGRES_PORT` (mặc định 10032), user `postgres`, mật khẩu `E2E_DB_PASSWORD` (mặc định giá trị test của `test-env/db/db.env`), mật khẩu sai `wrong-password`, ô Database để trống.
- SQLite: file `out/data/scm.sqlite` spec tự tạo (bảng `items` 1 dòng).
- Tên hồ sơ: `VF SCM PostgreSQL`, `VF SCM SQLite`, `VF SCM Create`. Mỗi case xoá hồ sơ cùng tên còn sót trước khi chạy và xoá khi xong. Bước xoá: mở menu chuột phải và chờ mục `contextMenu.delete` hiện; hồ sơ đang kết nối thì chọn `contextMenu.disconnect` trước, chờ hết nút cây, rồi mới `contextMenu.delete` → OK (xoá hồ sơ đang kết nối hiện 2 confirm liên tiếp, C000003 ngắt rồi C000002 xoá, nên spec luôn ngắt riêng để chỉ còn 1 confirm). VF-SCM-04, VF-SCM-05 gọi Disconnect ngay trước bước xoá cuối case.
- Nút PlugZap lấy theo role `button` tên `sqlNavbar:tooltip.connect`, phần tử đầu (thanh nút nằm trước danh sách hồ sơ).

## Case

Ký hiệu task: theo `plan/sql_connect_modal.md`.

| ID | Task | Điều kiện | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|---|
| VF-SCM-01 | F17, F18 | không cần Docker | SQL mode → nhấp PlugZap → kiểm modal → chọn loại SQLite → Cancel | Modal tiêu đề `title.connect` ("Connect to database"); không có toast `toast.noBackend`; checkbox `form.label.savePassword` hiện và **bỏ tick** (Q17); footer có Cancel, `form.button.testConnection`, `common:button.connect`, không có `form.button.create`. Chọn SQLite: ô `form.label.filePath` hiện, không còn checkbox Save password. Ảnh `VF-SCM-01.png`, `VF-SCM-01-sqlite.png` | auto-ui |
| VF-SCM-02 | B7, F17 | `s3b-test-postgres` healthy | PlugZap → PostgreSQL, tên `VF SCM PostgreSQL`, mật khẩu sai → Test connection; sửa mật khẩu đúng → Test connection; Cancel | Sai: thông báo DBE016 ("Cannot connect to database …"), modal vẫn mở. Đúng: toast `toast.testSucceeded` ("Connection test succeeded."), modal vẫn mở. Sau Cancel: danh sách **không** có card `VF SCM PostgreSQL`. Ảnh `VF-SCM-02-wrong.png`, `VF-SCM-02.png` | auto-ui |
| VF-SCM-03 | B7, F16, F17 | như trên | PlugZap → PostgreSQL mật khẩu sai → Connect; sửa mật khẩu đúng, Save password để bỏ tick → Connect → (sau ảnh) Disconnect | Sai: DBE016, modal mở, không có card. Đúng: modal đóng, toast `sqlNavbar:toast.connected` ("Connected to VF SCM PostgreSQL"), đúng 1 card, card có nút `tree.expand`/`tree.collapse` (đang kết nối). Cuối case Disconnect trên cùng page: card không còn nút cây (backend đã ngắt, để VF-SCM-04 mở page mới không gặp nhánh "đã kết nối" của `connectInput`). Ảnh `VF-SCM-03-wrong.png`, `VF-SCM-03.png` | auto-ui |
| VF-SCM-04 | B7, F17, F18 (Q16) | như trên; chạy sau VF-SCM-03 (không có hồ sơ thì skip; backend đã ngắt ở cuối VF-SCM-03) | Disconnect `VF SCM PostgreSQL` nếu card còn báo đang kết nối → double click card → kiểm modal → nhập mật khẩu, tick Save password → Connect → Disconnect → double click card | Double click lần 1 mở modal `title.connect` điền sẵn: Name, Host, Port, Username đúng giá trị đã tạo; Name/Host/Port/Username/Database và ô loại DB **disabled**; Password trống và bật; Save password bật, bỏ tick. Connect → modal đóng, toast connected, vẫn 1 card (không tạo hồ sơ mới), đang kết nối. Double click lần 2 (mật khẩu đã lưu) → kết nối thẳng, **không** có dialog. Cuối case xoá hồ sơ. Ảnh `VF-SCM-04-modal.png`, `VF-SCM-04.png` | auto-ui |
| VF-SCM-05 | F17, F18 (hồi quy SQLite) | không cần Docker | PlugZap → SQLite, tên `VF SCM SQLite`, file `out/data/scm.sqlite` → Connect → Disconnect → double click card | Modal không có Save password; Connect → modal đóng, toast connected, card đang kết nối. Double click sau khi ngắt → kết nối thẳng, không có dialog. Cuối case xoá hồ sơ. Ảnh `VF-SCM-05-modal.png`, `VF-SCM-05.png` | auto-ui |
| VF-SCM-06 | F17 (RG-F17-01, RG-F17-02) | không cần Docker | Nút `tooltip.createProfile` → kiểm modal → tạo SQLite `VF SCM Create` → menu chuột phải `contextMenu.edit` → chọn PostgreSQL → kiểm → Cancel | Create: tiêu đề `title.create`, không Save password, không Test connection, không nút Connect; tạo xong toast `toast.created`, hồ sơ **không** tự kết nối. Edit (loại PostgreSQL): tiêu đề `title.edit`, không Save password, không Test connection, không nút Connect, có `form.button.edit`. Cuối case xoá hồ sơ. Ảnh `VF-SCM-06-create.png`, `VF-SCM-06.png` | auto-ui |
| VF-SCM-07 | F17 (UI 3 cỡ) | không cần Docker | Ở cỡ small, medium, large: PlugZap → kiểm modal → Cancel | Modal body không tràn ngang (`scrollWidth <= clientWidth`); 3 nút footer nằm trong khung modal. Ảnh `VF-SCM-07-<size>.png` | auto-ui |
| VF-SCM-08 | F17 (log `logs/sql_connect_modal/009-react-frontend.md`: chỉ `Modal.Body` cuộn) | không cần Docker | Cỡ large, `page.setViewportSize(1280x500)` → PlugZap → chọn PostgreSQL → kiểm → cuộn body xuống cuối → kiểm lại → ảnh → **đặt lại viewport 1920x1080** → Cancel | Body có thanh cuộn (`scrollHeight > clientHeight`), khung modal (role `dialog`) không cuộn (chênh ≤ 1px); sau khi cuộn body `scrollTop > 0`, tiêu đề `title.connect` giữ nguyên vị trí (lệch ≤ 1px, `y >= 0`); trước và sau khi cuộn, Cancel / `form.button.testConnection` / `common:button.connect` nằm trọn trong khung nhìn 500px. Ảnh `VF-SCM-08.png` (1280x500, case khung hẹp duy nhất) | auto-ui |

### Manual

| ID | Task | Lý do không tự động | Cách kiểm |
|---|---|---|---|
| VF-SCM-M1 | F17 | DPI 125–150% và WebView2 thật chỉ có ở app desktop | Build desktop, mở modal Connect ở 3 cỡ với DPI 125% và 150%: checkbox Save password và 3 nút footer không bị cắt, không tràn |
| VF-SCM-M2 | F17 | Nút chọn CA file mở hộp thoại native | Modal Connect PostgreSQL, SSL mode `verify-full`: nút chọn CA mở hộp thoại; ở chế độ connect hồ sơ đã lưu nút này bị khoá |

## Cách chạy

1. Docker (Git Bash, từ gốc repo):
   ```sh
   cd test-env && docker compose --profile db up -d --wait postgres && cd ..
   docker compose -p s3b-test ps         # postgres phải "healthy"
   ```
   Không có PostgreSQL thì VF-SCM-02..04 BLOCKED, các case còn lại vẫn chạy.
2. Build app server mode (từ `frontend/`): `bun run e2e:build`
3. Chạy (từ `frontend/`, Git Bash):
   ```sh
   E2E_DIR=../sprints/sprint-21/verify/sql_connect_modal \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-21/verify/sql_connect_modal/out/report \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-21/verify/sql_connect_modal/out/results.json \
   node_modules/.bin/playwright test --reporter=list,html,json \
     --output=../sprints/sprint-21/verify/sql_connect_modal/out/results
   ```
   Lệnh tối thiểu: `E2E_DIR=../sprints/sprint-21/verify/sql_connect_modal node_modules/.bin/playwright test`. Chạy một case: thêm `-g "VF-SCM-03"` (VF-SCM-04 cần chạy cùng VF-SCM-03: `-g "VF-SCM-0[34]"`).
4. Kết quả: ảnh `out/<ID>.png` (commit cùng kịch bản); report `out/report/index.html`, JSON `out/results.json`, trace `out/results/` (trong `.gitignore`).

Ghi kết quả: `passed` → ĐẠT; `failed`/`timedOut` → KHÔNG ĐẠT (kèm ảnh/trace); `skipped` với lý do `BLOCKED:` → BLOCKED; VF-SCM-04 skip vì thiếu hồ sơ của VF-SCM-03 → theo kết quả VF-SCM-03; case `manual` → MANUAL. Fixture `test` fail khi console có warning/error: nếu VF-SCM-02/03 fail chỉ vì console ghi lỗi của lời gọi IPC thất bại (DBE016) thì ghi rõ ở Ghi chú để planner xem lại.

| ID | Kết quả (ĐẠT / KHÔNG ĐẠT / BLOCKED / MANUAL) | Bằng chứng (ảnh / trace) | Ghi chú |
|---|---|---|---|
| VF-SCM-01 | | | |
| VF-SCM-02 | | | |
| VF-SCM-03 | | | |
| VF-SCM-04 | | | |
| VF-SCM-05 | | | |
| VF-SCM-06 | | | |
| VF-SCM-07 | | | |
| VF-SCM-08 | | | |
| VF-SCM-M1 | | | |
| VF-SCM-M2 | | | |

Chạy ngày: (verifier điền). Log: (verifier điền).
