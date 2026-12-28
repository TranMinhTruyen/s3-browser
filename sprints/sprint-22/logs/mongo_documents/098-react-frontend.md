# react-frontend — SP-22/mongo_documents — UI-16 (ghi quy ước góc bo) — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- planner/orchestrator (lưu ý, không chặn): luật mới ghi "viên thuốc giữ nguyên" theo quyết định ở `memory/decisions.md` (UI-16). Q41 (nút/ô tìm viên thuốc) và Q42 (ô nhỏ) ở log 097 chưa thấy câu trả lời; nếu người dùng chọn đổi viên thuốc hoặc cho ô nhỏ bo nhỏ hơn thì phải sửa lại dòng luật này.

## Thiết kế
Không có (chỉ sửa tài liệu).

## Kết quả
- `docs/conventions/frontend-ui.md` §Design system: thêm 1 gạch đầu dòng ngay sau dòng "Màu/bo góc lấy từ token `--ds-*`"; `git diff --numstat HEAD` = 1 thêm, 0 xoá.
- Giá trị ghi: `var(--mantine-radius-md)` = 0.6875rem (9.625/11/12.375px ở Nhỏ/Vừa/Lớn). Nguồn: `chromeTab.module.css:172`, `SortableTab.module.css:15`, `design.css:133`. Chưa có token `--ds-*` cho giá trị này.
- Code chưa đổi theo luật: `design.css:136` `--mantine-radius-default` vẫn là `--ds-radius-sm` (0.5rem).
- Không chạy test/verify: không đổi code.
