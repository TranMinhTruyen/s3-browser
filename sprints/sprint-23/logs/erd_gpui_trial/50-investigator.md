# 50 — investigator — bổ sung #9 (2026-12-30)

- Đầu vào: `49-planner.md` mục "Cần điều tra bổ sung" (5 câu). Đầu ra: `sprints/sprint-23/investigation/bs-9.md`.
- Đã làm: `graphify update .` một lần (thành công); đọc source trial, crate `jellyflow`, `jellyflow-gpui-kit`, `gpui-kit`, `@xyflow/react`. Không sửa code, không build, không test.
- Kết luận: xác nhận phát hiện của planner (Select không pan bằng chuột trái, không có setting). Lưu ý cho plan: pick trước khi đổi mode; không đổi ngược mode trước khi engine nhận PointerUp; Hand/Custom không bỏ chọn khi click nền, không chọn edge.
- Sự cố: một lệnh `grep` trên file JS nén của xyflow chạy quá lâu, bị đẩy xuống nền (task `b74y8jj65`, chỉ đọc); không có công cụ dừng task, đã thay bằng lệnh khác.
