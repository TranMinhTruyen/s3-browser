# 002 react-frontend: D1 kịch bản chụp ảnh chế độ SQL

- Task: D1 (`plan/sql_mode_docs.md`), theo mục "Điều chỉnh so với lúc lập plan" (ưu tiên hơn mô tả task).
- Sửa: `docs/scripts/shots.mjs`, `docs/scripts/annotations.json`. Tạo: `docs/scripts/sql-demo.mjs`, 35 ảnh `docs/user-guide/<mã>/images/sql-{workspace,profile-modal,editor,table-data,erd}.png`.
- Không sửa code app, không chạy lệnh git thay đổi gì.

## Quyết định
- `sql-demo.mjs` dùng `node:sqlite` (lệnh `shots` trong `docs/package.json` chạy bằng `node`); `shots.mjs` import `createDemoDb` thay vì spawn, file demo nằm trong thư mục tạm cùng `bigFilePath`, xoá sau khi chụp.
- Hộp thoại chọn file giả bằng `page.route` không cần: ô "Database file path" nhập tay được, nên điền đường dẫn thẳng (thẻ profile chỉ hiện `C:...` đã cắt, không lộ tên người dùng).
- `sql-profile-modal`: danh sách 7 loại DB là popover cuộn (Redis bị cắt ở 1280x800); chỉ trong lúc chụp, chèn CSS bỏ giới hạn chiều cao của popover rồi gỡ ngay. Không sửa code app.
- ERD: trang thứ hai `/?window=erd` trong cùng browser context, mở rỗng TRƯỚC khi đổi ngôn ngữ ở trang chính (Settings Apply phát event sang cửa sổ ERD), sau đó "View ERD" ở trang chính tới cửa sổ ERD như yêu cầu trực tiếp. Chọn `orders` ở panel trái rồi Fit view để panel phải có thuộc tính.
- Biến môi trường mới: `SHOTS_ONLY=sql|s3` (chỉ chạy một phần; phần SQL không cần MinIO/khoá S3), `SHOTS_OUT=<thư mục>` (ghi `<thư mục>/<mã>/images/` thay cho `docs/user-guide`).
- Tách `makeShot` và `applyLanguage` khỏi `runLang` để dùng chung cho cả hai kịch bản (hành vi S3 giữ nguyên).
- App giữ lại tab SQL của lần chạy trước (backend lưu) và tab cuối không đóng được: `cleanSql` mở tab mới, đóng các tab còn lại (bấm "Don't save" nếu hỏi), rồi xoá profile; chạy ở đầu và cuối mỗi ngôn ngữ, cả khi lỗi.
- Ghi chú: 5 ảnh mỗi ngôn ngữ, 5 khoá mới trong `annotations.json` (`sql-workspace`: profile/tree/newTab; `sql-profile-modal`: type/create; `sql-editor`: editor/hint/result; `sql-table-data`: edited/commit; `sql-erd`: diagram/list/properties), đủ 7 ngôn ngữ, nhãn UI dùng placeholder `{{ns:key}}` lấy từ locale.

## Chạy lại
- Phần SQL: `SHOTS_ONLY=sql SHOTS_URL=http://localhost:<cổng> [SHOTS_LANGS=en,vi] bun run --cwd docs shots`.
- Cả S3 và SQL: như đầu `shots.mjs` (cần MinIO, `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`).
- App server mode: build theo đầu `shots.mjs` (bản sao repo trong thư mục tạm ngoài repo, `vite build`, `go build -tags server,production,portable`, chép `s3b_db.dll`, `s3b_file.dll`).

## Kiểm
- 35 ảnh `sql-*.png` sinh đủ, không lỗi khoá thiếu; đã xem lại `en` (5 ảnh), `ja`/`ru`/`de` của `sql-editor`, `sql-erd`, `ru` `sql-table-data`/`sql-workspace`, `ja` `sql-workspace`, `zh-CN`/`vi` `sql-table-data`, `zh-TW` `sql-profile-modal`: ghi chú không che nội dung chính, không tràn, không lộ đường dẫn máy, endpoint, email.
- RG-D1-01 (kịch bản S3 sau khi tách `makeShot`/`applyLanguage`): chạy với MinIO dùng một lần ở cổng 10040 (đã xoá), ghi vào thư mục tạm (`SHOTS_OUT`), KHÔNG ghi đè ảnh S3 trong repo. `en`, `zh-CN`, `zh-TW`, `ru`, `de`, `vi` sinh đủ 39 ảnh không lỗi khoá. `ja` dừng ở bước upload (`net::ERR_EMPTY_RESPONSE` ở lời gọi `UploadObject` kéo dài, sau ảnh `14`); lặp lại 3 lần; bản `shots.mjs` ở `HEAD` (chưa sửa) chạy `ja` cũng dừng đúng chỗ đó, nên không do thay đổi này. `vi` từng lỗi 1 lần cùng kiểu rồi pass trên MinIO mới. MinIO dùng lại sau lần lỗi còn sót thư mục tạm của upload nên các lần chạy sau có thể lỗi ở bước chờ `backup-2026-10-28.zip` (danh sách ảo): dùng MinIO mới mỗi lần.
- Ảnh S3 trong repo đã cũ so với UI hiện tại: 39 ảnh `en` mới khác ảnh cũ 1–16% điểm ảnh (font mặc định SF Pro/Inter thay Nunito, Settings có thêm "Interface size", icon và độ rộng nút đổi), vd `02-settings`, `34-settings-update`, `03-connect-modal`, `22-error-endpoint`. Chưa ghi đè, chờ người dùng quyết.
- Đã dọn: tắt đúng process server mình mở, xoá container `s3b-shots-minio`, xoá thư mục tạm; không đụng container `s3b-test-*`, `docker-*`.
