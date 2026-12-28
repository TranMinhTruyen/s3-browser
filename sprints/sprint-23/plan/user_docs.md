# Plan SP-23/user_docs (tài liệu cho R10, R11, R12, R14, R15)

- Câu trả lời liên quan: Q9 = B.
- Hợp đồng dùng chung cần đọc thêm: không có.

## Thứ tự chạy
Tuần tự: F1 → F2 → F3. Branch cuối của sprint: tách từ `origin/SP-23/release` sau khi người dùng đã merge PR của `db_objects`, `data_filter_sort`, `app_update` (`erd_gpui_trial` không bắt buộc: người dùng app không thấy nó).

## Hiện trạng và bảng tác động
- Không chạm chức năng cũ của app — căn cứ: chỉ sửa `docs/user-guide/**`, `docs/scripts/**`, `README*.md`, `CHANGELOG*.md`.
- 7 ngôn ngữ: `de`, `en`, `ja`, `ru`, `vi`, `zh-CN`, `zh-TW`.

## Quyết định kỹ thuật
1. Người làm: `react-frontend` (script chụp viết bằng JS). Thấy lỗi app → báo orchestrator, không sửa code app.
2. Bản tiếng Anh là gốc; 6 bản còn lại cùng cấu trúc mục và số ảnh. Tên nút lấy đúng chữ trong `frontend/src/locales/<lang>/`.
3. Chỉ giữ ảnh đổi thật; ảnh chụp lại mà nội dung không đổi thì lấy lại bản cũ (`git show HEAD:<path>` ghi qua thư mục tạm).

## Hợp đồng giữa các lớp
Không đổi hợp đồng nào.

## Task frontend (react-frontend)
### F1 — Nội dung hướng dẫn và README
- **Mục tiêu**: chữ khớp app sau sprint.
- **File (sửa)**: `docs/user-guide/{de,en,ja,ru,vi,zh-CN,zh-TW}/user-guide.md`, `README.md` và 6 bản dịch.
- **Bước thực hiện**:
  1. Đọc `sprints/sprint-23/plan/{db_objects,data_filter_sort,app_update}.md` mục "Hợp đồng" và "Verify Playwright" để lấy đúng nhãn và hành vi đã làm.
  2. Thêm mục: ô lọc trên cây database; màn hình Objects (cách mở, lọc, sắp xếp, thao tác trên dòng); Filter & Sort ở tab Data (Builder với AND/OR, phần SQL, MongoDB); nút Detail của bản cập nhật; nút tiến độ trên thanh tiêu đề.
  3. Sửa chỗ mô tả cũ không còn đúng: nút View on GitHub ở Settings, thông báo đang tải bản cập nhật, cách lọc và sắp xếp tab Data.
  4. README: danh sách tính năng thêm mỗi mục trên một dòng.
  5. Đọc lại cả 7 bản sau khi sửa. Tiếng Nhật và tiếng Trung: dấu câu đặt ngoài `**`.
- **Tiêu chí xong**: 7 bản cùng số mục, số ảnh, thứ tự. Không unit test: chỉ là tài liệu.

### F2 — Ảnh và chú thích
- **Mục tiêu**: ảnh đúng giao diện mới.
- **File (sửa)**: `docs/scripts/shots.mjs`, `docs/scripts/annotations.json`, `docs/user-guide/{de,en,ja,ru,vi,zh-CN,zh-TW}/images/`; `docs/scripts/sql-demo.mjs` chỉ khi cảnh mới thiếu dữ liệu mẫu.
- **Bước thực hiện**:
  1. `shots.mjs`: thêm cảnh cây đang lọc, màn hình Objects, Filter & Sort Builder có 2 điều kiện, modal Detail, khung tiến độ trên thanh tiêu đề (bơm event như `plan/app_update.md` §Verify Playwright). Sửa selector của cảnh cũ bị đổi giao diện.
  2. Chụp cả 7 ngôn ngữ trên dữ liệu mẫu của môi trường test (image MinIO local).
  3. `annotations.json` đủ 7 ngôn ngữ; mở từng ảnh có chú thích: khung bao đúng thứ được nhắc, chữ dài (ru, de) không tràn mép.
  4. Bỏ ảnh không đổi theo Quyết định 3; xoá ảnh không còn Markdown nào dùng.
- **Phụ thuộc**: F1.
- **Tiêu chí xong**: mọi link ảnh tồn tại; không còn ảnh giao diện cũ.

### F3 — PDF và CHANGELOG
- **Mục tiêu**: 7 PDF và 7 CHANGELOG.
- **File**: `docs/user-guide/<lang>/S3Browser-user-guide.<lang>.pdf` cho 7 ngôn ngữ (dựng lại); `CHANGELOG.md` và 6 bản dịch (sửa).
- **Bước thực hiện**:
  1. Chạy `docs/scripts/build-pdf.mjs`, rồi `python docs/scripts/check-pdf.py docs/user-guide`. Script báo lỗi về font, ảnh hay mục lục → đọc `.claude/skills/pdf/SKILL.md` rồi sửa.
  2. CHANGELOG: thêm mục phiên bản theo định dạng của mục gần nhất; số phiên bản và ngày do orchestrator đưa. Mỗi yêu cầu R10, R11, R12, R14, R15 ít nhất một dòng; R1 không ghi vì không có trong app.
- **Phụ thuộc**: F2.
- **Tiêu chí xong**: `check-pdf.py` ĐẠT; 7 CHANGELOG cùng số dòng mục.

## Test
### Case mới
Không có unit test: branch chỉ có tài liệu và script chụp ảnh.

### Test hồi quy
Không có RG: không symbol nào của app bị sửa.

- Test cũ phải pass nguyên trạng: toàn bộ.
- Test cũ được phép sửa theo plan: không có.

## Checklist verifier
- [ ] `python docs/scripts/check-pdf.py docs/user-guide` ĐẠT.
- [ ] `git diff --stat` chỉ có `docs/**`, `README*.md`, `CHANGELOG*.md` và file của sprint.
- [ ] Mọi ảnh và neo trong 7 hướng dẫn và README tồn tại.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-DOC-01 | Q9 | Làm theo từng bước của các mục mới trong hướng dẫn tiếng Anh → app phản hồi đúng như chữ mô tả | auto-ui | `db` |
| VF-DOC-02 | Q9 | Xem mắt vài trang PDF có ảnh mới ở vi, ja, ru | manual | không |

## Checklist review
- 7 bản cùng cấu trúc; tên nút trùng file locale.
- Không có đường dẫn máy, endpoint, tài khoản thật trong ảnh và chữ.
- Không được đổi: code app, file locale.

## Tiêu chí xong của branch
- README, hướng dẫn, ảnh, PDF, CHANGELOG của 7 ngôn ngữ khớp app; VF-DOC-01 đạt.
