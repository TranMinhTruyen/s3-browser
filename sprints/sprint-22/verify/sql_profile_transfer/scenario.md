# Kịch bản verify SP-22/sql_profile_transfer

Spec: `verify.spec.mts` (cùng thư mục). Chạy từ `frontend/`:
`E2E_DIR=../sprints/sprint-22/verify/sql_profile_transfer node_modules/.bin/playwright test`

## Chuẩn bị
- VF-SPT-02 (phần kết nối) cần PostgreSQL của Docker profile `db` (cổng trong `test-env/db/db.env`); không chạy thì phần này `skip`, phần còn lại vẫn chạy.
- VF-SPT-01, VF-SPT-03 không cần Docker.
- Spec tạo file mẫu trong thư mục tạm của hệ điều hành, và xoá file cùng mọi hồ sơ `VF SPT ...` ở `afterAll`. Không có endpoint thật hay secret; mật khẩu mặc định của test-env, đổi bằng `E2E_DB_PASSWORD`, `E2E_DB_HOST`.

## Case
| Case | Yêu cầu | Cách chạy | Các bước | Kết quả phải thấy | Ảnh chụp |
|---|---|---|---|---|---|
| VF-SPT-01 | R2 | auto-ui | Tạo hồ sơ PostgreSQL có mật khẩu đã lưu (`CreateDbProfile`), tải lại, chế độ SQL, chuột phải thẻ → Export. Không tick "kèm mật khẩu", bấm Export. Huỷ hộp thoại. Tick, nhập mật khẩu 7 ký tự ở hai ô, bấm Export | Ô tick bật được. Hộp cảnh báo `C000011` (có tên hồ sơ); huỷ thì modal Export ở lại. Với 7 ký tự: lỗi `V000012` ("... at least 8 characters") dưới ô mật khẩu, không hiện `C000011`, modal vẫn mở | `out/VF-SPT-01-01.png`, `-02.png`, `-03.png` |
| VF-SPT-02 | R2 | auto-ui | Ghi file mẫu `s3browser-db-profile` v1 cho 7 provider (sqlite, postgres, mysql, mariadb, sqlserver, mongodb, redis; không kèm secret) vào thư mục tạm. `callBackend DbHandler.ImportDbProfile` từng file. Tải lại app, chế độ SQL, mở Edit từng thẻ. Rồi (cần Docker `db`) double-click thẻ PostgreSQL đã nhập, nhập mật khẩu ở modal Connect | Mỗi lần nhập `result` true, mã `DBS004`, số hồ sơ tăng đúng 7. Có đủ 7 thẻ; Edit hiện đúng tên, loại, host, cổng, database, user (SQLite: đường dẫn file). PostgreSQL kết nối được (thẻ có nút mở cây) | `out/VF-SPT-02-01.png`, `-02.png`, `-03.png` |
| VF-SPT-03 | R2 | auto-ui | `DbHandler.ImportDbProfile` với: file S3 (`s3browser-profile`), JSON hỏng, file có `secret` kèm mật khẩu sai, file có `secret` kèm mật khẩu rỗng. `ProfileHandler.ImportProfile` với file SQL | Lần lượt `DBE031`, `DBE029`, `DBE032`, `DBE033`, `result` falsy, số hồ sơ SQL không đổi sau mỗi lần; file SQL nhập S3: `PFE012`. Tải lại: không có thẻ mới | `out/VF-SPT-03-01.png` |
| VF-SPT-04 | R2 | manual | Hộp thoại Lưu và Mở của Windows: xuất rồi nhập lại, huỷ giữa chừng | Xuất ra file `.json`, nhập lại thành thẻ mới (tên có ` (2)` nếu trùng); huỷ hộp thoại thì không ghi file, không thêm thẻ, không toast lỗi | |

Lý do VF-SPT-04 là `manual`: hộp thoại native của hệ điều hành chặn app, chế độ server không điều khiển được.

## Cần xử lý
- VF-SPT-02: file mẫu không có `secret` (tạo `secret` hợp lệ cần mật khẩu qua hộp thoại Lưu native). Vì vậy PostgreSQL đã nhập hiện modal Connect để nhập mật khẩu.
- VF-SPT-03: `DBE032` dùng khối `secret` giả (mở bằng mật khẩu nào cũng hỏng), cùng mã lỗi như sai mật khẩu thật.
- VF-SPT-01: chữ lỗi `V000012` ghép bằng `{0}` = nhãn "Password", `{1}` = 8 theo `useFieldError`; nếu định dạng khác thì chỉnh case này (agent nên sửa: e2e-writer).
- Hai luồng "chọn file" qua hộp thoại (`ChooseDbImportFile`, nút FileUp, modal mật khẩu nhập) chỉ có ở VF-SPT-04.

## Cách chạy
Từ `frontend/` (Docker profile `db` cho phần kết nối của VF-SPT-02):
`E2E_DIR=../sprints/sprint-22/verify/sql_profile_transfer node_modules/.bin/playwright test` (thêm `-g VF-SPT-01` để chạy một case).

## Kết quả
| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-SPT-01 | ĐẠT | out/VF-SPT-01-01.png, out/VF-SPT-01-02.png, out/VF-SPT-01-03.png | |
| VF-SPT-02 | ĐẠT | out/VF-SPT-02-01.png, out/VF-SPT-02-02.png, out/VF-SPT-02-03.png | |
| VF-SPT-03 | ĐẠT | out/VF-SPT-03-01.png | |
| VF-SPT-04 | MANUAL | | Người dùng kiểm tay hộp thoại Lưu/Mở của Windows |

Chạy ngày 2026-12-22, log: logs/sql_profile_transfer/018-verifier.md
