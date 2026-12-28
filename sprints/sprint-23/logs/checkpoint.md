# Checkpoint sprint-23
- Cập nhật: 2026-12-29
- Chuyển máy (2026-12-29): người dùng yêu cầu commit WIP trên SP-23/db_objects, gồm cả checkpoint, progress.md, plan.md, investigation và memory (ngoại lệ một lần so với quy tắc chỉ commit phần riêng của branch). Máy mới: fetch, switch sang SP-23/db_objects, chạy doctor, rồi `tiếp tục sprint-23`; branch đã có commit nên hash/snapshot dùng `--base 03088558`
- Giai đoạn: B4
- Branch đang làm: SP-23/db_objects (checkpoint: logs/db_objects/checkpoint.md)
- Bước hiện tại (ngoài B4): xem checkpoint branch
- Bước tiếp theo (ngoài B4): xem checkpoint branch
- Câu hỏi đang chờ (cấp sprint): không có

## Quyết định đã chốt (cấp sprint)
- Duyệt plan: có (2026-12-28). Thay đổi chưa commit ở frontend/package.json (oxlint 1.100.0) và rust/Cargo.lock (thiserror 2.0.27) đi cùng PR của SP-23/db_objects (không đưa vào exclude)
- Q6=5 mục trước, R1 sau; Q1=workspace Cargo riêng dưới tools/; Q2=đủ TDD cho bản thử; Q3=RAM không quá 50%
- Q4=chấp nhận lệch nét chữ có điều kiện (cỡ, độ đậm, vị trí, chỗ cắt khớp); Q5=agent đo, người dùng kiểm tay bộ gõ và DPI
- Q7=tách hai branch R11, R12; Q8=chọn AND hoặc OR (một nút chung); Q9=CHANGELOG + hướng dẫn, ảnh, PDF 7 ngôn ngữ; Q10=đồng ý sửa CLAUDE.md thành Wails v3.2.0
- s3b-check doctor: ĐẠT, không WARN. Sprint-22 đã vào staging (PR #88, #89 đã merge).

## Branch
| Branch | Trạng thái | Tách từ | Commit | PR |
|---|---|---|---|---|
| SP-23/db_objects | ĐANG LÀM | 03088558 | 7c8aab8c (WIP, đã push) | - |
| SP-23/data_filter_sort | CHƯA LÀM | - | - | - |
| SP-23/app_update | CHƯA LÀM | - | - | - |
| SP-23/erd_gpui_trial | CHƯA LÀM | - | - | - |
| SP-23/user_docs | CHƯA LÀM | - | - | - |
