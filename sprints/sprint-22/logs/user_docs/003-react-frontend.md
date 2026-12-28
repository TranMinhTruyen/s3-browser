# react-frontend — SP-22/user_docs — F3 (R7) — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: 002-react-frontend.md (ảnh mới đã đưa vào PDF)
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
Chỉ tài liệu: chèn mục `1.1.0-beta.22` (2026-12-28) lên trước `1.1.0-beta.21` trong 7 CHANGELOG, dựng lại 7 PDF bằng `bun run --cwd docs build:pdf`. Không đổi code, locale, `build/config.yml`.

## Kết quả
- 7 CHANGELOG: mỗi bản 4 nhóm, 22 dòng (4 thêm, 8 đổi, 8 sửa, 2 vấn đề đã biết); giữ LF. Phủ R1-R4, R8, R9, R13, R16. Nhãn UI lấy theo file locale.
- 7 PDF dựng lại: en 48, vi 47, ja 49, zh-CN 43, zh-TW 44, ru 52, de 50 trang.
- `check-pdf.py docs/user-guide`: ĐẠT. Mỗi bản 38 mục, 46/46 ảnh. `pdfplumber` chưa cài trên máy nên chạy trong venv tạm ở scratchpad.
- Đã xem bằng mắt mọi trang của 7 PDF (ảnh thu nhỏ) và vài trang phóng to: mục lục, chữ Nhật, Trung, Nga, Việt, ảnh, bảng, chữ đậm hiển thị đúng.
- Cảnh báo còn lại của check-pdf (không phải hồi quy của task): 7 bản không có bookmark; PDF `vi` có ký tự không map Unicode (tìm, copy chữ có thể sai), bản PDF trước đó ở HEAD cũng bị.
- Ngoài phạm vi, chưa sửa: `user-guide.md` cả 7 ngôn ngữ vẫn ghi phiên bản `0.0.1-beta.1` (dòng 3 và ghi chú bản beta), có từ trước sprint.
- Không chạy test, `s3b-check verify`: chỉ đổi tài liệu.
