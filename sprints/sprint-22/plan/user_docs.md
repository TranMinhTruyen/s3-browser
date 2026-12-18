# Plan SP-22/user_docs (R7)

- Câu trả lời liên quan: Q3=A
- Hợp đồng dùng chung cần đọc thêm: không có

## Thứ tự chạy
- Tuần tự: F1 → F2 → F3. Branch cuối của sprint, chỉ bắt đầu khi mọi PR khác đã merge vào `SP-22/release`.

## Hiện trạng và bảng tác động
- Công cụ và danh sách file: `investigation.md` §7.
- Không chạm chức năng cũ của app — căn cứ: chỉ sửa `docs/user-guide/**`, `docs/scripts/**`, `README*.md`, `CHANGELOG*.md`.

## Quyết định kỹ thuật
- Người làm: `react-frontend` (script chụp viết bằng JS). Không sửa code app; thấy lỗi app thì báo orchestrator.
- Bản tiếng Anh là gốc; 6 bản còn lại dịch theo, cùng cấu trúc mục và số ảnh.
- Ảnh dùng dữ liệu mẫu của môi trường test; không lộ đường dẫn máy, endpoint thật.
- Bản Nhật và Trung: dấu câu đặt ngoài `**` — căn cứ: `memory/pitfalls.md` tag `[docs]`.

## Hợp đồng giữa các lớp
Không đổi hợp đồng nào.

## Task frontend (react-frontend)
### F1: Nội dung hướng dẫn và README (R7)
- Mục tiêu: chữ khớp app sau sprint.
- File (sửa): `docs/user-guide/<7 ngôn ngữ>/user-guide.md`, `README.md` và 6 bản dịch
- Bước thực hiện:
  1. Sửa chỗ sai: Ctrl+E và nút Run tự kết nối (`docs/user-guide/en/user-guide.md:463` và đoạn tương ứng ở 6 bản) → phải kết nối trước; thanh công cụ tab Data là nút icon; nút lịch sử ở thanh tiêu đề chỉ có ở S3.
  2. Thêm mục: Import/Export profile SQL (kèm mật khẩu, file khác loại, đường dẫn SQLite không tồn tại); cỡ chữ editor; Expand All và Collapse All; giới hạn 100 tab S3; server không cần mật khẩu.
  3. Bảng phím tắt thêm: Ctrl+`+`, Ctrl+`-`, Ctrl+0, Ctrl+lăn chuột, Ctrl+Space.
  4. README: danh sách tính năng thêm các mục trên, mỗi mục một dòng.
- Tiêu chí xong: 7 bản cùng số mục, số ảnh, thứ tự; tên nút trùng chữ trong file locale của ngôn ngữ đó.

### F2: Chụp lại ảnh và chú thích (R7)
- Mục tiêu: ảnh đúng giao diện mới.
- File (sửa): `docs/scripts/shots.mjs`, `docs/scripts/annotations.json`, ảnh trong `docs/user-guide/<7 ngôn ngữ>/`, ảnh README
- Bước thực hiện:
  1. `shots.mjs`: sửa selector theo UI mới; thêm cảnh: modal Export profile SQL, document MongoDB sau Expand All.
  2. Chụp lại toàn bộ ảnh cho 7 ngôn ngữ, gồm ERD (ảnh cũ còn minimap đã bỏ).
  3. `annotations.json`: chỉnh toạ độ theo ảnh mới; mở từng ảnh có chú thích, kiểm khung và mũi tên trúng đối tượng.
  4. Xoá ảnh không còn file Markdown nào dùng.
- Tiêu chí xong: không còn ảnh giao diện cũ; mọi link ảnh tồn tại.

### F3: PDF và CHANGELOG (R7)
- Mục tiêu: 7 PDF và 7 CHANGELOG.
- File: `docs/user-guide/<7 ngôn ngữ>/S3Browser-user-guide.<lang>.pdf` (dựng lại), `CHANGELOG.md` và 6 bản dịch (sửa)
- Bước thực hiện:
  1. Chạy `docs/scripts/build-pdf.mjs`; mở từng PDF, kiểm mục lục, chữ CJK và chữ Nga, ảnh, chữ đậm.
  2. CHANGELOG thêm mục phiên bản của sprint theo định dạng của mục `1.1.0-beta.21`; số phiên bản và ngày do orchestrator đưa (đã hỏi người dùng). Mỗi yêu cầu R1–R9, R13 có thay đổi người dùng thấy được có ít nhất một dòng.
- Tiêu chí xong: 7 PDF mở được, đủ trang; 7 CHANGELOG cùng số dòng mục.

## Test
### Case mới
Không có unit test: branch chỉ có tài liệu và script chụp ảnh.

### Test hồi quy
Không có RG: không symbol nào của app bị sửa.

- Test cũ phải pass nguyên trạng: toàn bộ.
- Test cũ được phép sửa theo plan: không có

## Checklist verifier
- [ ] `git diff --stat` chỉ có `docs/**`, `README*.md`, `CHANGELOG*.md`.
- [ ] Mọi ảnh và neo trong 7 hướng dẫn và README tồn tại.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-DOC-01 | R7 | Làm theo từng bước của các mục mới trong hướng dẫn tiếng Anh → app phản hồi đúng như chữ mô tả | auto-ui | `s3`, `db` |
| VF-DOC-02 | R7 | Xem 7 PDF ở các trang có ảnh và bảng phím tắt | manual | không cần |

## Checklist review
- [ ] bất biến: 7 bản cùng cấu trúc.
- [ ] không có đường dẫn máy, endpoint, tài khoản thật trong ảnh và chữ.
- [ ] không được đổi: code app, file locale.

## Tiêu chí xong của branch
- [ ] README, hướng dẫn, ảnh, PDF, CHANGELOG của 7 ngôn ngữ khớp app.
