# Verify SP-21/mongo_shell_syntax

Phạm vi: R7 (Q10) N8 cú pháp mongosh và Q47 N20 kiểu số của đường JSON runCommand, qua tab SQL MongoDB của app thật ở server mode. Branch không đổi UI: các case đi qua luồng chính tab SQL (editor → Execute → kết quả Grid/Tree, tab Messages) với lớp Rust đã đổi. Phủ mục "Tiêu chí xong của branch" của `plan/mongo_shell_syntax.md`; phần còn lại của bảng dịch method do test Rust phủ (`rust/tests/mongo_shell.rs`).

- Spec: `verify.spec.mts` (cùng thư mục, `mode: 'serial'`). Ảnh bước: `out/<ID>.png` (chụp bằng `annotatedShot`, viền đỏ + chữ đánh số bước), viewport 1920x1080.
- Locale: `frontend/src/locales/en/` qua `t(ns, key)`: `pages/sql/sqlTab` (`tooltip.execute`, `result.messages`, `message.rowsAffected`), `pages/sql/tableStructure` (`mongo.view.*`), `pages/sql/sqlNavbar`, `pages/sql/modals/dbProfileModal`, `common` (`tab.add`, `button.OK`). Không có key i18n mới. DOM chế độ xem MongoDB (`data-mongo-view`, `data-row`, `data-path`, `role="treeitem"`, `data-type`, `data-value`) theo hợp đồng `plan/mongo_redis_connect.md` F20–F22 như `verify/mongo_redis_connect/`.
- Chữ lỗi lấy từ hợp đồng `plan.md` §4.1.4 (Rust): `invalid command: <lý do> at line L column C (a command is a JSON document such as {"find": "users"} or a shell call such as db.users.find({}))`.
- Dữ liệu: `beforeAll` chạy `mongosh` trong container `s3b-test-mongo` (user `root`, mật khẩu test của `test-env/db/db.env`): xoá database `e2e_mss`, tạo collection rỗng `items`. Hồ sơ `VF MSS MongoDB` (host `127.0.0.1`, cổng `MONGO_PORT` mặc định 10034, user `root`, database trống) tạo nếu chưa có, xoá ở VF-MSS-04. Container chưa healthy hoặc lệnh tạo dữ liệu lỗi → mọi case `test.skip` với lý do `BLOCKED: ...`.

## Case

Ký hiệu task: theo `plan/mongo_shell_syntax.md`.

| ID | Task | Bước | Mong đợi | Chế độ |
|---|---|---|---|---|
| VF-MSS-01 | N8 (bảng dịch: `insertMany`, `find` + `.sort` + `.limit`, `getCollection`, `countDocuments`; literal: khoá không nháy, nháy đơn, dấu phẩy cuối, chú thích), RG-N8-01 (JSON runCommand cũ) | Tab SQL mới, hồ sơ `VF MSS MongoDB`, database `e2e_mss`. (1) `db.items.insertMany([{_id: 1, name: 'a', n: -7}, {_id: 2, name: 'b', n: 7}, {_id: 3, name: 'c', n: 1.5}, // chú thích` + `]);` (nhiều dòng) → Execute. (2) `db.items.find({n: {$gt: 0}}).sort({name: -1}).limit(10)` → Execute. (3) `db.getCollection('items').countDocuments({n: {$gt: 0}})` → Execute. (4) `{"find": "items", "filter": {"_id": {"$in": [1, 2]}}, "sort": {"_id": 1}}` → Execute | (1) dòng `3 row(s) affected` (tab Messages nếu có tab). (2) Grid 2 hàng, cột `name` hàng 0 = `c`, hàng 1 = `b`. (3) Grid hàng 0 cột `n` = `2`. (4) Grid 2 hàng, hàng 0 `name` = `a`. Ảnh `VF-MSS-01.png`, `-find`, `-count`, `-json` | auto-ui |
| VF-MSS-02 | N20 (Q47), N8 bước 4 (luật số, `NumberLong`, `ISODate`) | Tab SQL mới cùng hồ sơ/database. (1) Hai dòng: `{"insert": "types", "documents": [{"_id": 1, "neg": -7, "pos": 7, "big": 3000000000, "dbl": 2.0}]}` và `db.types.insertOne({_id: 2, neg: -7, pos: 7, big: 3000000000, dbl: 2.5, long: NumberLong('-7'), at: ISODate('2024-01-02T03:04:05Z')})` → Execute. (2) `db.types.find().sort({_id: 1})` → Execute → chuyển chế độ xem Tree, mở node document 1 và 2 | (1) dòng `1 row(s) affected`. (2) Grid 2 hàng; Tree cột kiểu: document 1 `neg` Int32, `pos` Int32, `big` Int64, `dbl` Double; document 2 `neg` Int32, `pos` Int32, `big` Double, `dbl` Double, `long` Int64, `at` Date; giá trị `neg` document 1 = `-7`, `at` = `2024-01-02T03:04:05.000Z`. Ảnh `VF-MSS-02.png` (document 1), `VF-MSS-02-mongosh.png` (document 2, sau khi cuộn) | auto-ui |
| VF-MSS-03 | N8 bước 1–2 (lỗi có dòng/cột, HINT mới, lệnh trước lỗi vẫn chạy) | Tab SQL mới cùng hồ sơ/database: `{"ping": 1}`, dòng trống, `db.items.fooBar({})` → Execute | Có chữ `unsupported method fooBar` (tab Messages nếu có tab); cùng phần tử chứa `at line 3 column 10 (a command is a JSON document such as {"find": "users"} or a shell call such as db.users.find({}))`. Ảnh `VF-MSS-03.png` | auto-ui |
| VF-MSS-04 | dọn dữ liệu | Menu chuột phải hồ sơ `VF MSS MongoDB`: Disconnect (nếu đang kết nối) → Delete → OK | Card hồ sơ biến mất | auto-ui |

## Cách chạy

1. Bật MongoDB test-env (từ gốc repo): `docker compose -f test-env/docker-compose.yml --env-file test-env/db/db.env --profile db up -d --wait mongo`
2. Build app server mode (từ `frontend/`): `bun run e2e:build`
3. Chạy (từ `frontend/`, Git Bash):
   ```sh
   E2E_DIR=../sprints/sprint-21/verify/mongo_shell_syntax \
   PLAYWRIGHT_HTML_OUTPUT_DIR=../sprints/sprint-21/verify/mongo_shell_syntax/out/report \
   PLAYWRIGHT_HTML_OPEN=never \
   PLAYWRIGHT_JSON_OUTPUT_NAME=../sprints/sprint-21/verify/mongo_shell_syntax/out/results.json \
   node_modules/.bin/playwright test --reporter=list,html,json \
     --output=../sprints/sprint-21/verify/mongo_shell_syntax/out/results
   ```
   Một case: thêm `-g "VF-MSS-02"` (case dùng hồ sơ do case trước tạo nếu đã có; tự tạo khi chưa có).
4. Kết quả: ảnh `out/VF-MSS-*.png`; report `out/report/index.html`; JSON `out/results.json`; trace `out/results/`.

## Kết quả

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-MSS-01 | | | |
| VF-MSS-02 | | | |
| VF-MSS-03 | | | |
| VF-MSS-04 | | | |

Chạy ngày: , log:
