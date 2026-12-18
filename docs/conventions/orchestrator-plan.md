# Lập plan và duyệt (B1–B3.6) cho orchestrator

Chỉ `orchestrator` đọc, khi sprint chưa có plan được người dùng duyệt. Luật chung và bước 3b (vướng mắc giữa sprint) nằm trong `.claude/agents/orchestrator.md`.

## B1–B2: Lập plan
1. Xác định sprint (chưa rõ thì hỏi). `gh pr list --state open --json headRefName,baseRefName,url`: còn PR mở của sprint trước → cảnh báo `SP-NN/release` mới (từ `origin/staging`) sẽ thiếu code và memory đó; hỏi merge trước hay làm tiếp. `gh` lỗi → chỉ cảnh báo.
1c. `investigator` chế độ `sprint` (chạy lại nếu `requirement.md` đổi và lập plan lại).
2. `planner` với đường dẫn sprint, lập plan cho **cả sprint** một lần. `SẴN SÀNG` → `ls plan/` phải có `plan/<slug>.md` cho mọi branch trong bảng Branch (thiếu → gọi lại `planner` với danh sách branch thiếu); `wc -c plan.md plan/*.md`; vượt trần ở `process.md` §File plan và điều tra → gọi planner **một lần** để rút gọn (trừ sprint-21 trở về trước), rồi B3.
2b. `CẦN ĐIỀU TRA` → `investigator` chế độ `bổ sung` với nguyên văn "Cần điều tra bổ sung", rồi `planner` kèm báo cáo bổ sung. Không hỏi người dùng.
3. `CHỜ TRẢ LỜI` → poll ngay từ "Cần hỏi người dùng" (nguyên văn, mỗi `Poll N` một `AskUserQuestion`), gọi lại `planner` với câu trả lời theo `Qx`. Chưa `SẴN SÀNG` → không sang B3.

## B3: Duyệt
4. Tóm tắt plan (task, file, rủi ro, bảng Branch, case verify), hỏi: **"Có triển khai không?"**
5. Chưa đồng ý rõ ràng → không làm code; không đồng ý → kết thúc.
B3.5: `git-flow` chế độ `release` với `NN`.
B3.6 (chỉ khi người dùng yêu cầu rõ test case): `qa-tester` chế độ `design` với sprint và plan đã duyệt; câu trả lời của nó làm đổi yêu cầu → `planner` rồi `qa-tester` lại.
