# Kịch bản verify: SP-22/sql_editor_tools (R8, R9)

Spec: `verify.spec.mts`. Docker profile: `db` (PostgreSQL 10032, MongoDB 10034; giá trị test trong `test-env/db/db.env`). Không kết nối được service thì case cần DB tự `skip` (ghi `BLOCKED`). Mọi case chạy `auto-ui`, viewport 1920x1080 (trừ ảnh `-narrow` của VF-SET-05, cố ý 1024x768). Hồ sơ test có tiền tố `VF SET`, được xoá sau khi chạy; cỡ chữ editor đưa về mặc định.

## VF-SET-01 (R8, F1)
- Điều kiện: PostgreSQL; hồ sơ mới, có mật khẩu lưu sẵn, chưa kết nối.
- Bước: tab SQL mới, chọn hồ sơ, gõ `SELECT 1 AS vf_col`; nhấn Ctrl+E; nhấn Connect; nhấn Run SQL.
- Mong đợi: trước Connect, Run và ô database khoá, Connect bật; Ctrl+E ra đúng một toast "not connected", không tự kết nối; sau Connect cả hai mở và lưới có kết quả.
- Ảnh: `VF-SET-01-01.png` (+ `-zoom1`, `-zoom2`), `VF-SET-01-02.png` (+ `-zoom1`, `-zoom2`).

## VF-SET-02 (R8, F2)
- Điều kiện: MongoDB; hồ sơ đã kết nối (database đăng nhập `admin`).
- Bước: Ctrl+Space ở editor trống, sau `d`, `db`; ở `db.users.find({ a: | })`; ở `db.foo.|`; trong chuỗi `db.users.find({ a: "|" })`.
- Mong đợi: popup lần lượt có `db`, `ObjectId`, `find`; trong chuỗi không có popup.
- Ảnh: `VF-SET-02-01.png`, `-02.png`, `-03.png` (mỗi ảnh + `-zoom1`), `VF-SET-02-04.png`.

## VF-SET-03 (R9, F3)
- Điều kiện: cỡ giao diện medium, cỡ editor mặc định. PostgreSQL chỉ dùng để đo chữ lưới; không có thì bỏ phần lưới (annotation `note`).
- Bước: gõ hai đoạn (hai nhóm undo), chọn cả dòng; Ctrl++ 4 lần; Ctrl+lăn xuống một bậc; Ctrl+0; Ctrl+Z.
- Mong đợi: chữ nội dung và số dòng 14px, 18px, 17px, 14px; chữ thanh công cụ và lưới không đổi; vùng chọn giữ nguyên; Ctrl+Z bỏ đoạn gõ sau cùng.
- Ảnh: `VF-SET-03-01.png` đến `-04.png` (mỗi ảnh + `-zoom1`; số dòng và chữ mã chung một khung), `VF-SET-03-05.png`.

## VF-SET-04 (R9, F3)
- Điều kiện: không cần hồ sơ (dùng gợi ý từ khoá SQL nên không cần DB).
- Bước: Ctrl++ 10 lần (24px); gõ `SEL`; chờ lưu; tải lại app.
- Mong đợi: popup chữ 24px, cách con trỏ theo chiều dọc không quá 12px, ngang trong khoảng -10 đến 150px; sau tải lại vẫn 24px.
- Ảnh: `VF-SET-04-01.png`, `VF-SET-04-02.png`.

## VF-SET-05 (R9, F3)
- Điều kiện: PostgreSQL, hồ sơ đã kết nối, tab nháp.
- Bước: với theme light, dark và cỡ small, medium, large (đặt qua `SaveSettings` rồi tải lại): đo thanh công cụ ở 1920px và 1024px; chạy `SELECT pg_sleep(30)` (một lần, dark/large), huỷ; mở menu encoding.
- Mong đợi: Run, encoding, giảm cỡ, tăng cỡ đúng thứ tự; encoding cách Run tối đa 16px, cùng chiều cao và nền với Run và nút giảm cỡ; một hàng ở 1024px; khi chạy: Run, Huỷ, encoding; menu tab nháp có đủ 9 mục "Save with encoding", không có "Reopen with encoding".
- Ảnh: `VF-SET-05-01.png` đến `-06.png` (mỗi ảnh + `-zoom2`, `-zoom3`, `-zoom4`), `VF-SET-05-01-narrow.png` đến `-06-narrow.png`, `VF-SET-05-07.png` (+ `-zoom2`, `-zoom3`), `VF-SET-05-08.png`.
- Thứ tự ảnh 01..06: light small, medium, large; dark small, medium, large.
- Không kiểm ở đây: tên encoding dài nhất có BOM (cần file gắn với tab, mở qua hộp thoại native).

## Cách chạy
Ở gốc repo:
```sh
docker compose -f test-env/docker-compose.yml --profile db up -d --wait
cd frontend
bun run e2e:build
E2E_DIR=../sprints/sprint-22/verify/sql_editor_tools node_modules/.bin/playwright test
```

## Kết quả
| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-SET-01 | ĐẠT | out/VF-SET-01-01.png, out/VF-SET-01-02.png | vòng 3 |
| VF-SET-02 | ĐẠT | out/VF-SET-02-01.png, out/VF-SET-02-02.png, out/VF-SET-02-03.png, out/VF-SET-02-04.png | vòng 3 |
| VF-SET-03 | ĐẠT | out/VF-SET-03-01.png, out/VF-SET-03-02.png, out/VF-SET-03-03.png, out/VF-SET-03-04.png, out/VF-SET-03-05.png | vòng 4 |
| VF-SET-04 | ĐẠT | out/VF-SET-04-01.png, out/VF-SET-04-02.png | vòng 3 |
| VF-SET-05 | ĐẠT | out/VF-SET-05-06.png, out/VF-SET-05-07.png, out/VF-SET-05-08.png | vòng 3; lần này đạt 1/1; assert "một hàng" chập chờn (vòng 2) chưa sửa |

Chạy ngày 2026-12-22, log: logs/sql_editor_tools/021-verifier.md
