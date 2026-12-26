# react-frontend — SP-22/mongo_documents — UI-16 (bổ sung 2 ngoại lệ góc bo) — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: 098-react-frontend (lưu ý Q41/Q42 đã có câu trả lời)
- Tiếp tục từ: không có

## Cần xử lý
Không có.

## Thiết kế
Không có (chỉ sửa tài liệu).

## Kết quả
- `docs/conventions/frontend-ui.md` §Design system, gạch đầu dòng "Góc bo chuẩn": ghi 2 ngoại lệ giữ như hiện nay: viên thuốc gồm nút trong hộp thoại, nút trong Settings (`ds-pill`) và ô tìm kiếm; ô rất nhỏ cao khoảng 22px trở xuống (vd checkbox).
- Ô tìm kiếm không dùng class `ds-pill` mà dùng `radius="xl"` (`components/inputs/SearchInput.tsx:51`), nên tài liệu ghi đúng theo code.
- `git diff --numstat HEAD` của file = 1 thêm, 0 xoá (cả dòng luật của log 098); không đổi phần khác.
- Không chạy test/verify: không đổi code.
