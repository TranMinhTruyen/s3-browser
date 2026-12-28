# code-reviewer-recheck — SP-22/mongo_documents — UI-16, F16, RG-F16-01 — vòng 5 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/104-react-frontend.md, sprints/sprint-22/logs/mongo_documents/096-code-reviewer.md
- Tiếp tục từ: không có

## Cần xử lý

**0. Kết quả review lại (log 096)**
- Q2: chưa sửa ([SortableTab.module.css:2](frontend/src/components/tabs/SortableTab.module.css#L2) còn "ERD:tab"); để ngỏ, chấp nhận vì `low` không chặn
- Q3: chưa sửa (`biome.json` còn schema 2.6.11); để ngỏ, chấp nhận vì `low` không chặn
- Q4: chưa sửa (`SortableTabRow.tsx` không đổi giữa hai snapshot); để ngỏ, chấp nhận vì `low` không chặn

**1. Phát hiện mới** (chỉ `low`)
- C2 [low] [frontend-ui.md:21](docs/conventions/frontend-ui.md#L21): câu mới ghi "mọi nút trong hộp thoại và Settings (`ds-pill`)", nhưng nút icon trong hộp thoại vẫn là hộp bo `md`/`sm` (nút đóng ở `ModalHeader`, nút mở thư mục ở `FilePathField.tsx` và `DbProfileModal.tsx`, nút copy ở `AuthOidcFields.tsx`); Q44 và F16 bước 6 chỉ chuyển 4 nút có chữ → đổi thành "mọi nút có chữ trong hộp thoại và Settings". Câu hiện tại đúng nguyên văn F16 bước 7 nên đây là chỗ sửa câu chữ của plan; nếu muốn cả nút icon thành tròn thì là yêu cầu mới, phải hỏi người dùng. Agent: `react-frontend`

**2. Kế hoạch sửa**
Không bắt buộc.
Bỏ qua được (low, không chặn): Q2, Q3, Q4, C2.

## Kết quả

Phạm vi: phần khác nhau giữa `review-5.diff` và `review-6.diff`. `git diff --no-index --stat` ra 535 dòng (kể cả dòng ngữ cảnh, header); dòng đổi thật khoảng 353, phần lớn là test, production khoảng 40 dòng CSS và `className`, không đổi chữ ký, IPC, nhánh lỗi hay đường nóng, nên review theo diff mới.

| Mục | Kết quả |
|---|---|
| F16 bước 1 (token) | đạt: không còn `--ds-radius-lg`; `md`, `lg`, `default` cùng `--ds-radius-md` |
| F16 bước 2 (ô nhỏ) | đạt: bộ chọn khớp các ô cao tới 22px đang dùng; `CloseButton`, `Checkbox`, `ActionIcon` của Mantine 9.9.1 đọc `--mantine-radius-default` trên chính phần tử; không có `compact-xs`, `Code` inline hay `Pagination` |
| F16 bước 3–5 | đạt: khối code, ERD, tooltip editor, panel tìm, modal khoá ngoại, nút trong toast |
| F16 bước 6 | đạt: 4 nút chỉ thêm `className`; không còn nút có chữ nào trong modal, Settings thiếu `ds-pill` |
| F16 bước 7 | đúng câu của plan (xem C2) |
| Nơi dùng `--mantine-radius-default` sẵn có | `chromeTab.module.css`, `DbProfiles.module.css` đổi theo cùng mặc định, khớp góc `Paper` |
| RG-F16-01 | viên thuốc, ô tìm, `.ds-float` giữ như cũ; có test |
| Giới hạn đơn giản, Thiết kế (log 104) | đạt: không thêm hàm, prop, phần tử |

- Không chạy lệnh kiểm nào (`verifier` chạy song song); đối chiếu bằng đọc code và CSS của Mantine trong `node_modules`.
- Spec verify nằm dưới `sprints/**` nên không review.
- Chưa kiểm: hình ảnh thật ở 3 cỡ và 2 theme (log 104 ghi chưa xem tay, log 105 ghi VF-MGD-18 chưa chạy). Cần chạy VF-MGD-18 trước khi coi UI-16 là xong.

**3. Kết thúc**
- **Vấn đề có sẵn:** không có.
- **Cần cập nhật CLAUDE.md:** không.
- **Kết luận:** ĐẠT
