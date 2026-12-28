# Kịch bản verify — SP-22/user_docs

Spec: `verify.spec.mts` (Playwright, chế độ server). Kết quả mong đợi lấy từ plan `plan/user_docs.md` (R7) và các mục mới của `docs/user-guide/en/user-guide.md`.

## Chuẩn bị

- Docker profile `db` (PostgreSQL, MongoDB).
- MongoDB không xác thực cho phần "server không mật khẩu" (cổng đổi được bằng `E2E_NOAUTH_MONGO_PORT`):
  - Chạy: `docker run -d --rm --name s3b-vf-mongo-open -p 127.0.0.1:10099:27017 mongo:8.0.38`
  - Dừng sau khi chạy xong: `docker stop s3b-vf-mongo-open`
- Thiếu Docker hay container: case con tương ứng tự `skip` với lý do `BLOCKED:`; VF-DOC-01 khi đó là BLOCKED, không phải ĐẠT.
- Không cần MinIO: các bước kiểm ở chế độ S3 không kết nối server.
- Spec tự tạo và xoá hồ sơ có tên bắt đầu `VF DOC`; file SQLite và file import nằm trong thư mục tạm; đường dẫn máy được che trước khi chụp.

## VF-DOC-01 (R7) — làm theo các mục mới của hướng dẫn tiếng Anh — auto-ui

| # | `test()` | Bước | Kết quả mong đợi (đo được) |
|---|---|---|---|
| 1 | nút lịch sử tải | Mở chế độ S3, rồi chuyển SQL | S3: có nút Download history, ô chọn hồ sơ, Connect (khoá khi chưa chọn) cạnh đó, Add tab. SQL: 0 nút Download history |
| 2 | tối đa 100 tab S3 | Add tab tới 100, bấm thêm; đóng một tab, thêm lại | Vẫn 100 tab, 1 toast giới hạn; đóng 1 thì thêm được |
| 3 | bốn nút và menu hồ sơ SQL | Xem nhóm nút; chuột phải thẻ SQLite khi chưa và đã kết nối | Connect, Create, Import, Refresh đúng thứ tự. Chưa kết nối: Connect, Edit, Export, Delete. Đã kết nối: Disconnect, Refresh, Export, Delete |
| 4 | Export | Export hồ sơ có mật khẩu đã lưu, rồi hồ sơ SQLite | Không kèm secret thì hỏi xác nhận; mật khẩu file < 8 và không khớp báo lỗi; SQLite: ô kèm secret khoá kèm chú thích |
| 5 | Import | Nhập file S3, file khác, file mã hoá (sai rồi đúng mật khẩu), nhập lại, file SQLite thiếu đường dẫn | Đúng từng thông báo như hướng dẫn; hồ sơ mới chưa kết nối; trùng tên thành `(2)`; thiếu file SQLite vẫn nhập kèm cảnh báo |
| 6 | server không mật khẩu | Tạo hồ sơ MongoDB để trống mật khẩu, kết nối, ngắt, kết nối lại | Lần đầu có cửa sổ Connect to database (để trống); lần sau nối thẳng, 0 cửa sổ |
| 7 | thanh công cụ tab SQL | Chọn hồ sơ PostgreSQL chưa kết nối, Ctrl+E, Connect, Ctrl+E, chạy `pg_sleep` | Thứ tự: Open, Save, More save, hồ sơ, database, Connect, Run, encoding, cỡ chữ. Chưa kết nối: Run khoá, Ctrl+E chỉ báo cần Connect. Sau Connect chạy được; đang chạy có Cancel execution |
| 8 | cỡ chữ và phím tắt | Đổi Interface size; nhập 20; Ctrl+=, Ctrl++, Ctrl+-, Ctrl+0, Ctrl+lăn; Ctrl+Space | Mặc định 12/17/14 px theo Small/Large/Medium; 20 px áp cho tab mới và còn sau tải lại; phím phóng/thu/mặc định đúng; Ctrl+Space mở gợi ý |
| 9 | tab Data của SQLite | Mở bảng `people` | 6 nút chỉ có icon (Refresh, Add row, Delete row, Commit, Rollback, Fit columns to data), rồi Changed rows, Loaded rows, Fetch all data |
| 10 | MongoDB | Mở collection `items` của database `vf_doc` (spec tự nạp) | Không có Fit columns; Grid và Tree có Expand all/Collapse all hoạt động; JSON không có |

Giới hạn: hộp thoại lưu file khi Export và hộp chọn file khi Import là của hệ điều hành, Playwright không điều khiển được. Spec không bấm Export với dữ liệu hợp lệ; khi Import, spec trả thẳng đường dẫn cho `ChooseDbImportFile`, phần đọc và nhập file chạy thật.

### Ảnh chụp (`out/`)

| Ảnh | Zoom |
|---|---|
| `VF-DOC-01-s3.png` | `-zoom1`, `-zoom3` |
| `VF-DOC-01-sql-titlebar.png` | `-zoom1` |
| `VF-DOC-01-tablimit.png` | `-zoom1` |
| `VF-DOC-01-header.png` | `-zoom3` |
| `VF-DOC-01-menu-off.png`, `VF-DOC-01-menu-on.png` | |
| `VF-DOC-01-export-confirm.png` | |
| `VF-DOC-01-export-password.png` | `-zoom1`, `-zoom2` |
| `VF-DOC-01-export-nosecret.png` | `-zoom1`, `-zoom2` |
| `VF-DOC-01-import-s3.png`, `-import-other.png`, `-import-wrongpass.png`, `-import-ok.png`, `-import-missing.png` | `-zoom1` mỗi ảnh |
| `VF-DOC-01-import-duplicate.png` | `-zoom2` |
| `VF-DOC-01-open-form.png` | `-zoom1` |
| `VF-DOC-01-open-connect.png` | |
| `VF-DOC-01-open-direct.png` | `-zoom1` |
| `VF-DOC-01-toolbar.png` | `-zoom7` |
| `VF-DOC-01-notconnected.png`, `VF-DOC-01-run.png`, `VF-DOC-01-cancel.png` | `-zoom1` mỗi ảnh |
| `VF-DOC-01-fontsize.png` | `-zoom1` |
| `VF-DOC-01-hints.png` | |
| `VF-DOC-01-data-toolbar.png`, `VF-DOC-01-mongo-toolbar.png` | |
| `VF-DOC-01-mongo-grid.png`, `VF-DOC-01-mongo-tree.png` | `-zoom1`, `-zoom2` |
| `VF-DOC-01-mongo-json.png` | `-zoom1` |

## VF-DOC-02 (R7) — 7 file PDF — manual

Lý do: phải nhìn bố cục trang PDF (ảnh, khung chú thích, bảng phím tắt), Playwright không kiểm được.

- Tiền điều kiện: không cần Docker.
- Bước: mở 7 file `docs/user-guide/<ngôn ngữ>/S3Browser-user-guide.<ngôn ngữ>.pdf` (en, vi, de, ja, ru, zh-CN, zh-TW), xem các trang có ảnh và bảng phím tắt.
- Mong đợi: ảnh hiện đủ, không bị cắt hay tràn lề; bảng phím tắt đủ các dòng Ctrl++ (Ctrl+=), Ctrl+-, Ctrl+0, Ctrl+lăn chuột, Ctrl+Space; chữ không lỗi font; không ảnh nào lộ tên người dùng hay đường dẫn máy.

## Cách chạy

```sh
tools/s3b-check/target/release/s3b-check.exe env up --profile db
docker run -d --rm --name s3b-vf-mongo-open -p 127.0.0.1:10099:27017 mongo:8.0.38
(cd frontend && bun run e2e:build)
tools/s3b-check/target/release/s3b-check.exe e2e --e2e-dir sprints/sprint-22/verify/user_docs
docker stop s3b-vf-mongo-open
```

## Kết quả

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-DOC-01 | ĐẠT | `out/VF-DOC-01-header.png`, `out/VF-DOC-01-menu-off.png`, `out/VF-DOC-01-menu-on.png`, `out/VF-DOC-01-toolbar.png` | vòng 2 |
| VF-DOC-02 | MANUAL | | manual |

Chạy ngày 2026-12-28, log: logs/user_docs/008-verifier.md
