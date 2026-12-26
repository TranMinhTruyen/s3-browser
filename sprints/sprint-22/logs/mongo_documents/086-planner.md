# planner — SP-22/mongo_documents — UI-14, UI-15 — vòng 3 — 2026-12-24
- Trạng thái: SẴN SÀNG
- Phản hồi log: 085-planner.md (Q37–Q40 đã trả lời)
- Tiếp tục từ: 085-planner.md

## Cần xử lý
- react-tester: viết test đỏ của F14 và F15 trong một lần gọi (`plan/mongo_documents.md` §Case mới, §Test hồi quy).
- react-frontend: sau đó làm F14 rồi F15 trong một lần gọi.
- e2e-writer: VF-MGD-16, VF-MGD-17; sửa bước cũ của VF-MGD-14, 15 còn trông vào ngưỡng 90% hay ảnh kéo bo tròn.
- orchestrator: sau verifier và review, nhờ người dùng kiểm tay trên app desktop (§Người dùng kiểm tay). Còn giật hoặc sập → gọi investigator đo trên WebView2.

## Kết quả
- F14 (UI-14): tab đang kéo dùng kiểu tab đang chọn, kéo là chọn luôn, dừng ở mép dải. Giới hạn đặt ở `DndContext` vì dnd-kit tính đích thả theo modifier của nó.
- F15 (UI-15): nhường khi phủ một nửa, trả chỗ phải kéo ngược thêm khoảng 1/10 bề ngang tab, thả thì trượt 150 ms, giảm chuyển động thì vào ngay.
- Thêm RG-F14-01, RG-F15-01, PERF-F15-01, VF-MGD-16, VF-MGD-17; ghi các dòng test cũ được phép sửa.
- Phần đã xong được rút gọn để giữ trần; nội dung nguyên văn: `plan/history.md` §Nội dung đã xong và commit `39bab9dc`.
- Chưa kiểm: chưa chạy test hay build nào. Hành vi dnd-kit suy từ đọc mã nguồn; test ảnh kéo cũ có thể phải chờ tới 200 ms sau khi thả (plan đã cho phép). Giật và sập chưa kiểm trên WebView2.
- File đã sửa: `plan.md`, `plan/mongo_documents.md`, `plan/history.md`.
