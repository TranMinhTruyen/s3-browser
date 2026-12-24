# planner — SP-22/mongo_documents — V3 (danh sách test cũ được sửa) — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/075-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
- verifier: chấm lại dòng "Test cũ không bị sửa" cho `TabScroller.test.tsx` theo plan mới. V1, V2 của log 075 thuộc e2e-writer, không xử lý ở đây.

## Kết quả
- `plan/mongo_documents.md` §Test, "Test cũ được phép sửa theo plan": thêm dòng UI-10 (Q30) `TabScroller.test.tsx:70-83,177-217`, đã sửa xong. Số dòng theo file hiện tại.
- Đối chiếu diff với `origin/staging`: đúng 11 dòng cũ, gồm 3 dòng trong `setup()` và 8 dòng trong 3 test nêu ở log 051.
- `plan/history.md`: thêm một dòng ghi lý do và tên 3 test.
- Không đổi task, hành vi, hợp đồng, RG hay VF.
- Kích thước: `plan/mongo_documents.md` 25575 B (trần 25600 B). Lần sửa sau phải rút gọn trước khi thêm.
- Chưa chạy test nào.
