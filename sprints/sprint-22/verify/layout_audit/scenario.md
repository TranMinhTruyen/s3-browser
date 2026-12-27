# Verify layout_audit (SP-22) — đo lỗi bố cục theo font, ngôn ngữ, cỡ giao diện

Kịch bản: `verify.spec.mts`. Mọi case chạy ở chế độ server (`auto-ui`).

## Case

| ID | Yêu cầu | Nội dung | Mong đợi | Chế độ | Docker |
| --- | --- | --- | --- | --- | --- |
| VF-LAY-01 | R8 | Đo mọi màn × 11 font × 7 ngôn ngữ × 3 cỡ (thêm 1024×700 cỡ lớn), kèm tự kiểm script | 0 lỗi; lỗi mẫu chèn vào bị script báo | auto-ui | s3, db |
| VF-LAY-02 | R8 | Chuỗi mẫu tiếng Việt, Nga, Nhật, zh-CN, zh-TW trong từng font | Không ô vuông | auto-ui | không |
| VF-LAY-03 | R1 | 2 theme × 3 cỡ, tiếng Đức và Nga: S3, SQL, Settings, ERD | Không tràn, không thanh cuộn ngang | auto-ui | s3, db |

## Điều kiện

- Docker profile `s3` và `db`; biến `E2E_S3_*` (file `test-env/.env.e2e`), giá trị DB đọc từ `test-env/db/db.env`.
- Thiếu biến S3: test `.../s3` và VF-LAY-03 bị skip (BLOCKED). Thiếu DB: test `.../sql`, `.../erd` và VF-LAY-03 bị skip.
- Test `.../shell` không cần Docker (profile dùng giá trị giả khi thiếu biến môi trường).
- Dữ liệu tự tạo: profile S3 và PostgreSQL tên 60 ký tự, profile Mongo, bucket `vf-lay-audit` (tạo lại mỗi test cần dùng).

## Các bước

1. Tạo profile (giao diện tiếng Anh), lưu cài đặt (ngôn ngữ, cỡ, theme) rồi tải lại app; đặt viewport 1920×1080 hoặc 1024×700.
2. Mở từng màn, đổi lần lượt 11 font tại chỗ (biến CSS `--mantine-font-family`), đo sau `document.fonts.ready`.
3. Đóng màn, sang màn tiếp theo. Ngôn ngữ và cỡ đổi thì mở lại (test mới).
4. Đầu mỗi test xoá phần cũ của chính nó; cuối test ghi phần mới và dựng lại `audit.json`, `audit.md` từ mọi phần trong `out/audit-parts/` (cộng dồn qua các lượt chạy).

Đổi cỡ bằng lưu cài đặt rồi tải lại (không đổi tại chỗ) vì chiều cao hàng danh sách ảo được tính bằng JS theo cỡ đã lưu.

Màn (test `VF-LAY-01 <ngôn ngữ>/<cỡ>/<nhóm>`):

- `shell`: trang chủ S3, menu chuột phải S3, modal kết nối (AWS, MinIO, mọi kiểu xác thực), lịch sử, Settings, cảnh báo chưa lưu, xuất profile, mật khẩu import (giả lập `ChooseImportFile`), xác nhận xóa, trang chủ SQL, menu chuột phải SQL, modal profile DB, tìm/thay trong tab SQL, đóng tab chưa lưu.
- `s3`: danh sách bucket, menu bucket, tạo bucket, policy, xóa bucket, drawer bucket, danh sách object, chọn nhiều, drawer object, chọn file upload, vượt giới hạn upload (giả lập sự kiện), cửa sổ tiến trình (giả lập `uploader:upload-started`), xác nhận xóa, kết quả xóa, MFA (giả lập sự kiện).
- `sql`: kết quả, lỗi, lưới Data, chọn ngày giờ, Column, Index, Constraint, Mongo Grid/Tree/JSON.
- `erd`: cửa sổ ERD, modal tạo khóa ngoại.

## Quy tắc đo

1. Phần tử có chữ, `scrollWidth > clientWidth + 1`, không cắt bằng ellipsis/line-clamp.
2. Chữ bị cắt mà rê chuột không có tooltip và không có `title`.
3. Nút, tab, badge, mục menu, nhãn toolbar, tiêu đề modal nằm trên nhiều dòng và cao hơn 1,5× line height.
4. Phần tử anh em trong title bar, toolbar, header và hàng nút modal giao nhau quá 1px.
5. Thanh cuộn ngang ở thân modal/drawer hoặc cả trang.
6. Chữ co còn hẹp hơn một ký tự (kể cả rộng 0), ví dụ tên provider trên card profile.

Quy tắc 3 còn bắt nút rớt dòng trong hàng flex-wrap có từ 2 nút (navbar, hàng nút modal). Quy tắc 2 cuộn phần tử vào khung nhìn rồi mới rê chuột; bị che, không rê được thì ghi "Chưa kiểm", không tính lỗi.

Thiếu glyph đo ở VF-LAY-02. Font không có trên máy được ghi "chưa kiểm", không tính đạt.

## Cách chạy

Từ gốc repo:

```bash
tools/s3b-check/target/release/s3b-check.exe env up --profile s3
tools/s3b-check/target/release/s3b-check.exe env up --profile db
bun run --cwd frontend e2e:build
```

Một lượt `s3b-check e2e` tối đa 1800 s nên chạy đủ (136 test đo và 1 tự kiểm) phải chia lượt. Bắt đầu vòng đầy đủ thì xoá `out/audit-parts/`, sau đó `audit.json` cộng dồn qua các lượt:

```bash
rm -rf sprints/sprint-22/verify/layout_audit/out/audit-parts
E2E="tools/s3b-check/target/release/s3b-check.exe e2e --e2e-dir sprints/sprint-22/verify/layout_audit --max-failures 0 --global-timeout 1800"
$E2E --grep "VF-LAY-01 selftest"
$E2E --grep "VF-LAY-01 en/"
$E2E --grep "VF-LAY-01 vi/"
$E2E --grep "VF-LAY-01 de/"
$E2E --grep "VF-LAY-01 ja/"
$E2E --grep "VF-LAY-01 ru/"
$E2E --grep "VF-LAY-01 zh-CN/"
$E2E --grep "VF-LAY-01 zh-TW/"
$E2E --grep "VF-LAY-02"
$E2E --grep "VF-LAY-03"
```

- Biến `E2E` không giữ giữa các lệnh Bash riêng của agent: chạy từng lượt thì viết lại cả lệnh.
- Lượt nào chạm trần 1800 s: chia tiếp theo cỡ, `--grep "VF-LAY-01 de/small/"`, `de/medium/`, `de/large/`, `de/large@1024x700/`.
- Kết luận cuối: `audit.json` có `tests.missing` rỗng (đủ 136/136) và mọi lượt chạy trên cùng một bản build. Test skip hoặc hỏng giữa chừng nằm trong `tests.missing`.
- Vòng sửa: thêm `--keep` vào một lượt `--grep` hẹp, xong thì `s3b-check e2e --stop`.

## Đầu ra

- `out/audit.json`: `errors` (gộp theo selector + quy tắc, kèm mọi chữ mẫu), `unchecked` (chưa kiểm), `tests` (số test đã có kết quả và danh sách còn thiếu). Card profile S3 và DB dùng chung selector badge nên gộp chung một dòng; phân biệt bằng cột màn và chữ.
- `out/audit.md`: bảng màn, selector, quy tắc vi phạm, font, ngôn ngữ, cỡ, px; kèm danh sách "Chưa kiểm".
- `out/audit-parts/`: phần của từng test (trung gian).
- Chỉ ảnh PNG được commit; verifier ghi số dòng lỗi và danh sách "chưa kiểm" vào log.

## Ảnh chụp

- `VF-LAY-01-01.png`: 7 lỗi mẫu của tự kiểm (6 quy tắc, quy tắc 3 có 2 mẫu: nhãn xuống dòng và nút rớt dòng).
- `VF-LAY-01-02.png` đến `VF-LAY-01-42.png` (tiếng Anh, cỡ vừa, font sf-pro), mỗi màn một ảnh theo thứ tự: 02 s3-home, 03 s3-context-menu, 04 connect-modal, 05 history, 06 settings, 07 unsaved-settings, 08 export-profile, 09 import-password, 10 confirm-delete, 11 sql-home, 12 sql-context-menu, 13 db-profile, 14 sql-tab-find, 15 sql-file-choice, 16 bucket-list, 17 bucket-menu, 18 create-bucket, 19 bucket-policy, 20 delete-bucket, 21 bucket-drawer, 22 object-list, 23 multi-select, 24 object-drawer, 25 upload-picker, 26 upload-limit, 27 progress-window, 28 delete-confirm, 29 delete-result, 30 mfa-code, 31 sql-result, 32 sql-error, 33 data-grid, 34 datetime-picker, 35 structure-column, 36 structure-index, 37 structure-constraint, 38 mongo-grid, 39 mongo-tree, 40 mongo-json, 41 erd-window, 42 create-fk.
- `VF-LAY-02-01.png` đến `VF-LAY-02-11.png` và `-zoom1.png` tương ứng: một ảnh mỗi font theo thứ tự sf-pro, nunito, system-ui, segoe-ui, arial, roboto, be-vietnam-pro, verdana, meiryo-ui, monospace, jetbrains-mono.
- `VF-LAY-03-01.png` đến `VF-LAY-03-48.png`: 12 tổ hợp theo thứ tự (de, ru) × (light, dark) × (small, medium, large), mỗi tổ hợp 4 ảnh: object-list, data-grid, settings, erd-window.

## Chưa kiểm (biết trước)

- Modal `modalLoadError` (lỗi tải chunk) và toast: không có trong danh sách màn.
- `sql-file-choice`: nếu đóng tab không hiện hộp hỏi thì ghi vào "Chưa kiểm", không làm test rớt.
- Font không có trên máy chạy (ví dụ SF Pro trên Windows, đo bằng Inter đi kèm).
- Cửa sổ native (hộp thoại chọn file) không đo.

## Kết quả

| ID | Kết quả | Bằng chứng | Ghi chú |
| --- | --- | --- | --- |
| VF-LAY-01 | ĐẠT | out/VF-LAY-01-01.png | vòng 12; 135/135 test có kết quả, 0 dòng lỗi; 14 mục chưa kiểm tooltip (progress-window, large@1024x700) |
| VF-LAY-02 | ĐẠT | out/VF-LAY-02-01.png | vòng 12; 10 PASS, 1 SKIP (meiryo-ui chưa kiểm); sf-pro đo bằng Inter |
| VF-LAY-03 | ĐẠT | out/VF-LAY-03-01.png | vòng 12; 12/12, quy tắc 1 và 5 |

Chạy ngày 2026-12-27, log: logs/layout_audit/48-verifier.md
