# react-frontend — SP-22/user_docs — F2 (R7) — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: 001-react-frontend.md (danh sách cảnh mới)
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
Chỉ sửa script chụp ảnh và chú thích, không sửa code app. Thêm 2 cảnh vào `runSqlLang`: `sql-export-profile` (hồ sơ PostgreSQL giả `db.example.com` có mật khẩu, không kết nối) và `sql-mongo-expanded` (MongoDB tạm chạy bằng docker, script tự nạp 3 document cố định). `cleanSql` xoá cả 3 hồ sơ.

## Kết quả
### F2
- `docs/scripts/shots.mjs`: 2 cảnh mới, env `SHOTS_MONGO_CONTAINER`, `SHOTS_MONGO_PORT`, comment đầu file ghi cách dựng MongoDB tạm.
- `docs/scripts/annotations.json`: chú thích 2 cảnh mới cho 7 ngôn ngữ.
- `docs/user-guide/<7 ngôn ngữ>/images/`: 46 ảnh mỗi ngôn ngữ (322 ảnh, gồm 14 ảnh mới; 308 ảnh cũ đều đổi vì UI và ngày).
- Không xoá ảnh nào (không có ảnh thừa). Không sửa link Markdown.

### Kiểm
- `bun run e2e:build`: exit 0. Chụp đủ 7 ngôn ngữ: 322 ảnh, không lỗi; chụp lại phần SQL sau khi sửa vị trí chú thích Mongo.
- Link ảnh trong Markdown (không tính `sprints/`): thiếu 0, thừa 0.
- Đã xem ảnh bằng contact sheet (ảnh thu nhỏ), bản en và cảnh Mongo có xem cỡ lớn hơn: khung và mũi tên trúng đối tượng; không thấy UI cũ, đường dẫn máy cá nhân, endpoint hay tài khoản thật (chỉ localhost, `db.example.com`, `C:\s3browser-shots` do script tạo rồi xoá).
- Lỗi nhỏ còn lại: ru `03-connect-modal`, chú thích hơi đè mép dưới cửa sổ (vẫn đọc được).
- `node --check shots.mjs`, parse `annotations.json`: đạt. Không chạy test, `s3b-check verify` (branch chỉ có tài liệu). Cỡ giao diện: ảnh chụp ở cỡ mặc định.
- Đã dừng server chụp ảnh và xoá 2 container tạm (`s3b-shots-mongo`, `s3b-shots-minio`).
- Không phát hiện lỗi app.

### Ghi chú cho orchestrator
- Plan user_docs.md ghi "minimap đã bỏ" nhưng ERD vẫn có MiniMap (kiểu mới, `ErdCanvas.tsx`); requirement R7 ghi "minimap cũ". Ảnh ERD mới đúng với app hiện tại.
- Đáng nhớ `[docs]`: tag image MinIO ghi trong script không còn sẵn ở máy, `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` chạy được; chụp ảnh SQL giờ cần MongoDB tạm; hồ sơ Mongo không mật khẩu vẫn mở cửa sổ Connect.
