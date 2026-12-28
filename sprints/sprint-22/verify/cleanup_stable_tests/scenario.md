# Verify SP-22/cleanup_stable_tests

Phạm vi: R5 (test chập chờn khi máy bận) và R6 (dọn code chết, `App.css`, config, key i18n thừa). Branch không đổi UI nên kịch bản gồm một case hồi quy i18n (VF-CST-01) và hai case chạy lại các case từng chập chờn của sprint-21 dưới tải (VF-CST-02, VF-CST-03). App thật ở server mode.

- Spec: `verify.spec.mts` (cùng thư mục). Ảnh bước: `out/<ID>-NN.png` (`annotatedShot`, viewport 1920x1080).
- Locale (`t(ns, key)`): `components/modals/settingModal` (`title`, `label.language`, `button.apply`, `button.cancel`), `common` (`appMode.s3`, `appMode.sql`, `tab.add`, `button.OK`), `pages/sql/sqlNavbar` (`tooltip.createProfile`, `profile.empty`, `tree.*`, `contextMenu.*`), `pages/sql/modals/dbProfileModal` (`form.*`), `pages/sql/tableStructure` (`edit.*`, `loadedRows`), `messages/ipcMessage` (`db.DBS001`), `components/modals/confirmModal` (`confirmCode.C000018`). Không có key i18n mới.
- Dữ liệu: PostgreSQL bảng `public.e2e_cst_people` (tạo lại bằng `docker exec` ở đầu VF-CST-02), hồ sơ `VF CST PostgreSQL` (xoá khi xong), hồ sơ `VF CST Redis` (tạo nếu chưa có, giữ lại). Mật khẩu và cổng lấy từ `test-env/db/db.env` (mặc định của repo), đổi bằng `E2E_DB_PASSWORD`, `E2E_DB_HOST`, `E2E_*_CONTAINER`, `POSTGRES_PORT`, `REDIS_PORT`.
- Quy ước kết quả: case `test.skip` (container chưa healthy, cổng Redis không mở, tạo bảng lỗi) tính là `BLOCKED`, không phải `ĐẠT`. Khi chạy lặp, mọi lần phải `passed`; một lần `skipped` hoặc `failed` thì cả case không đạt.
- Không dùng `waitForTimeout`, không bật `retries` (config mặc định không có), không `toPass` bao cả bước gõ.

## Case

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-CST-01 | R6 (F1) | Với từng ngôn ngữ en, vi, ja, zh-CN, zh-TW, ru, de: mở Settings, chọn ngôn ngữ, Apply, đóng; chuyển S3 → SQL; mở hộp tạo hồ sơ SQL và mở danh sách loại DB. Mỗi màn hình quét chữ đang thấy (text node, `aria-label`, `title`, `placeholder`). Cuối case trả ngôn ngữ về `en` (`SaveSettings` mặc định rồi tải lại) kể cả khi lỗi | Không có chữ nào khớp đường dẫn key thật trong `frontend/src/locales/**` (`a.b.c` hoặc `ns:a.b.c`) hay dạng `a.b.c` có đoạn đầu là đoạn đầu của key thật; trang không cuộn ngang ở cả 7 ngôn ngữ; console sạch (fixture). Ảnh `VF-CST-01-01` (Settings, ru), `VF-CST-01-02` (hộp tạo hồ sơ SQL, de) | auto-ui |
| VF-CST-02 | R5 | Chạy lại VF-TDC-06 (sprint-21): PostgreSQL, bảng 3 dòng; sửa id 1 (`name` = ann2, `data` = 0x0aff), id 2 (`qty` = 2.0); xoá id 3; thêm id 10 (dan) → Commit → hỏi 4 thay đổi, 1 dòng xoá → OK | Toast `db.DBS001` (4); Changed rows: 0; lưới nạp lại: đúng 3 dòng, tập id là 1, 2, 10 và id 10 không còn ở hàng 0; server: `1:ann2:1:0aff,2:bob:2:,10:dan:NULL:`. Ảnh `VF-CST-02-01..02`. 10 lần liên tiếp dưới tải đều đạt | auto-ui |
| VF-CST-03 | R5 | Kiểm container Redis healthy và cổng Redis mở được (kết nối TCP thật), rồi chạy lại VF-SEH-05: tab Redis chọn `db1`; gõ `HS`; gõ `CONFIG ` (có dấu cách); gõ `GET de` | `HSET` kèm cú pháp chứa `HSET key field value`; `CONFIG GET`; `GET de` không có popup (quan sát 1,5 giây), không toast lỗi. Ảnh `VF-CST-03-01..03`. 10 lần liên tiếp dưới tải đều đạt | auto-ui |

Không có case `manual`: branch không đổi giao diện, bố cục "như trước" được kiểm bằng điều kiện không cuộn ngang của VF-CST-01. Người xem ảnh `VF-CST-01-*` so với ảnh cùng màn hình của sprint-21 nếu cần.

### Chỗ khác spec gốc của sprint-21

- VF-CST-02 (gốc VF-TDC-06): spec gốc sau OK chờ toast, `Changed rows: 0`, rồi `Loaded rows: 3`. `Loaded rows: 3` đã đúng từ trước Commit (3 dòng nạp lúc mở bảng) nên không chứng tỏ lưới đã nạp lại từ server. Spec mới sau OK chờ lần lượt: toast `DBS001`, `Changed rows: 0`, rồi lưới nạp lại (tập id là 1, 2, 10 và id 10 không còn ở hàng 0; trước khi nạp lại hàng 0 là dòng mới `10`), sau đó mới đọc server bằng `psql`.
- VF-CST-02, thao tác cây (sửa sau lần verify 009): không double-click database nữa. Database đăng nhập của PostgreSQL tự mở và tự bung khi cây nạp xong (`dbTreeStore.ts:204`, `:121`); double-click lên node đã READY là đóng/mở nó (`DbTreeRow.tsx:62-67`) nên bản cũ có thể đóng chính node vừa mở. Spec mới chờ database READY, rồi với mỗi node (database, schema `public`, nhóm Tables) đọc class `chevronOpen` của mũi tên (`DbTreeRow.tsx:85`), chưa bung thì bấm mũi tên một lần (`DbTreeRow.tsx:53-59`) và chờ class xuất hiện. Kiểm lưới sau Commit theo tập id (1, 2, 10), id 10 không còn ở hàng 0, vì thứ tự dòng do server quyết định. Hồ sơ `VF CST PostgreSQL` được xoá ở đầu case và trong `finally`.
- VF-CST-01, thao tác Settings (sửa sau lần verify 009): hộp Settings đổi ngôn ngữ ngay khi chọn option (`SettingModal.tsx:80-84`), nên nút Apply và Cancel sau đó mang nhãn ngôn ngữ mới. Mỗi thao tác tối đa 15 giây (`actionTimeout`) để lỗi hiện đúng bước; khối `finally` bỏ qua khi page đã đóng.
- VF-CST-03 (gốc VF-SEH-05): bước "gõ → thấy popup" của gốc lặp cả lần gõ trong `toPass` tới 45 giây, che được lỗi popup không mở. Lệnh Redis là danh sách tĩnh nên spec mới gõ một lần và chờ popup (10 giây). Bước "không có popup" gốc dùng `waitForTimeout(1500)`; spec mới dùng `page.waitForFunction` quan sát DOM 1,5 giây (không thấy `.cm-tooltip-autocomplete` mới đạt). Mỗi lần gõ chờ editor có đúng chữ vừa gõ. Thêm kiểm cổng Redis bằng kết nối TCP trước khi chạy.

## Cách chạy

Chuẩn bị (từ gốc repo, Git Bash):

1. Docker test-env: `docker compose -f test-env/docker-compose.yml --env-file test-env/db/db.env --profile db up -d --wait` (cần `s3b-test-postgres` và `s3b-test-redis` healthy). VF-CST-01 không cần Docker.
2. Build app server mode (từ `frontend/`): `bun run e2e:build`

Chạy một lần, không tải (từ `frontend/`):

```sh
E2E_DIR=../sprints/sprint-22/verify/cleanup_stable_tests \
PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-22/verify/cleanup_stable_tests/out/report \
PLAYWRIGHT_HTML_OPEN=never \
PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-22/verify/cleanup_stable_tests/out/results.json \
node_modules/.bin/playwright test --reporter=list,html,json \
  --output=../sprints/sprint-22/verify/cleanup_stable_tests/out/results
```

Chạy lặp 10 lần dưới tải cho VF-CST-02 và VF-CST-03 (mỗi lần lặp chạy cả hai case; bỏ `-g` thì VF-CST-01 cũng lặp, không cần):

1. Tạo tải: một tiến trình `node` quay vòng bận cho mỗi lõi logic, mỗi tiến trình tự ghi process id (Windows pid) vào file riêng trong thư mục tạm ngoài repo. Từ `frontend/`, Git Bash:
   ```sh
   LOAD_DIR="$(mktemp -d)"; N="$(node -p "require('os').availableParallelism()")"
   for i in $(seq "$N"); do
     node -e "require('fs').writeFileSync(process.argv[1], String(process.pid)); for(;;){}" "$LOAD_DIR/load-$i.pid" &
   done
   ```
   Chờ đủ `N` file `$LOAD_DIR/load-*.pid` rồi ghi `N` và `LOAD_DIR` vào log (số tiến trình tải).
2. Chạy lặp (tải vẫn chạy):
   ```sh
   E2E_DIR=../sprints/sprint-22/verify/cleanup_stable_tests \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-22/verify/cleanup_stable_tests/out/report-load \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-22/verify/cleanup_stable_tests/out/results-load.json \
   node_modules/.bin/playwright test -g "VF-CST-0[23]" --repeat-each=10 --reporter=list,html,json \
     --output=../sprints/sprint-22/verify/cleanup_stable_tests/out/results-load
   ```
   Ghi số lần `passed`, `failed`, `skipped` của từng case trong `out/results-load.json`.
3. Dừng tải: chỉ dừng đúng các process id đã ghi ở bước 1, theo từng pid, không dùng `taskkill /IM node.exe` hay `pkill node`:
   ```sh
   for f in "$LOAD_DIR"/load-*.pid; do taskkill //PID "$(cat "$f")" //F; done
   rm -rf "$LOAD_DIR"
   ```
   Dừng tải cả khi lần chạy lỗi (chạy bước 3 sau bước 2 bất kể kết quả).
4. Case fail trong vòng lặp: mở trace (`out/results-load/<test>/trace.zip`, `bunx playwright show-trace`). Lỗi do cách chờ của spec thì ghi "agent nên sửa: e2e-writer"; lỗi do app thì báo planner.

Kết quả: ảnh `out/VF-CST-*.png`; report `out/report/index.html`, `out/report-load/index.html`; JSON `out/results.json`, `out/results-load.json`; trace `out/results/`, `out/results-load/`.

## Kết quả

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-CST-01 | ĐẠT | out/VF-CST-01-01.png, out/VF-CST-01-02.png | vòng 2, 1/1 không tải, 7 ngôn ngữ không có key thô |
| VF-CST-02 | ĐẠT | out/VF-CST-02-01.png, out/VF-CST-02-02.png | vòng 2, 1/1 không tải, 10/10 dưới tải 20 tiến trình, 0 skipped |
| VF-CST-03 | ĐẠT | out/VF-CST-03-01.png, out/VF-CST-03-02.png, out/VF-CST-03-03.png | 1/1 không tải (vòng 2; vòng 1 đã 10/10 dưới tải, spec không đổi), 0 skipped |

Chạy ngày 2026-12-17, log: logs/cleanup_stable_tests/014-verifier.md
