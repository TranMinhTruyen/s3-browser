# planner — SP-23/erd_gpui_trial — menu ERD Rust và đo mượt hơn React — 2026-12-29

- Trạng thái: XONG
- Yêu cầu: ghi vào plan (A) menu mở ERD Rust với schema thật, (B) cách đo và ngưỡng "mượt hơn React"
- Log đã đọc: 19-planner.md, 21-rust-ui.md, 23-planner.md; `investigation/bs-5.md`, `investigation/bs-6.md`

## Đã chốt trong plan
- Menu (Q21–Q24 = A): task U12, B1, F1; message `DBE034`; RG-U12-01, RG-B1-01, RG-F1-01, RG-F1-02; VF-ERG-01 (auto-ui), VF-ERG-02 và VF-ERG-03 (kiểm tay).
- Đo (Q25 = A, Q26 = B, Q27 = A): U11 bước 6a–6d, 7, 8; RG-U11-01.
- Ngưỡng (Quyết định 13): tổng khung lỡ nhịp ít hơn React; trung bình không cao hơn React; draw lâu nhất của bản thử ≤ 8,3 ms.
- Planner diễn giải, người dùng chưa được hỏi riêng: React lỡ 0 khung thì bản thử cũng phải 0.
- Thứ tự: U11 → U12 → B1 → F1 → U5–U10. U11 kéo dài thì menu cũng chờ.

## Căn cứ
- Cổng 1 còn 3 ô trượt sau U11 bước 4 (21-rust-ui.md): zoom 0,1 kéo bảng; zoom 1 zoom; zoom 1 kéo bảng.
- Cùng vị trí bảng chưa đủ để hai bên vẽ cùng số bảng (bs-6): plan xử lý thêm bề rộng canvas và cách chọn bảng giữa.
- Pan 1000 bảng zoom 1 dao động (30,5 / 30,2 / 16,7 ms): bước 8 có phần tìm nguyên nhân.

## Chưa xác minh
- PresentMon ghi được khung của WebView2 và của bản thử trên máy này hay không.
- Đọc được vị trí bảng của React trong bản build production hay không.
- ELK cho cùng vị trí giữa các lần mở app hay không.
- `wails3 dev` có đóng process con khi dừng hay không.

## File đã ghi
- `sprints/sprint-23/plan.md`
- `sprints/sprint-23/plan/erd_gpui_trial.md`
- `sprints/sprint-23/plan/history.md`

## Cần xử lý
- Người dùng: tải PresentMon bản console (GameTechDev/PresentMon, mục Releases) đặt vào `tools/erd-gpui-trial/out/tools/PresentMon.exe`; báo thiếu quyền thì chạy bằng quyền admin hoặc vào nhóm "Performance Log Users".
- Orchestrator: giao `rust-tester` viết test U11 bước 6a, rồi `rust-ui` làm 6a–6d.
