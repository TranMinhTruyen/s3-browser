# Lập plan và duyệt (B1–B3.6) cho orchestrator

Chỉ `orchestrator` đọc, khi sprint chưa có plan được người dùng duyệt. Luật chung nằm trong `.claude/agents/orchestrator.md`; §3b đọc khi có vướng mắc giữa sprint.

**Plan trước mọi thứ**: `planner` lập plan tỉ mỉ cho **cả sprint** (`plan.md` và `plan/<slug>.md` của mọi branch trong bảng Branch, mỗi task có chỗ cần sửa và "Test" cho từng chỗ) trước khi bất kỳ tester, agent code, `e2e-writer` hay `git-flow` chế độ `branch` chạy. Chỉ `investigator` đi trước để lấy dữ liệu code. Chưa đủ plan cho mọi branch, hoặc người dùng chưa duyệt → không sang B4.

## B1–B2: Lập plan
Đầu mỗi sprint: `go tool wails3 task tools:s3b-check` (build lại s3b-check khi code nó đổi, không đổi thì bỏ qua), rồi `s3b-check doctor` (Go so go.mod, golangci-lint, wails3, Rust + target msvc, bun, node_modules, Chromium, Docker, graphify); lỗi hay FAIL → dừng, báo người dùng dòng FAIL.
Sprint mới: tạo `logs/checkpoint.md`, `logs/progress.md` từ `sprints/_template/{checkpoint,progress}.md`, mỗi file một `Write`, sau đó chỉ `Edit`. Checkpoint của từng branch tạo ở 5a (`process.md` §Checkpoint).
1. Xác định sprint (chưa rõ thì hỏi). `gh pr list --state open --json headRefName,baseRefName,url`: còn PR mở của sprint trước → cảnh báo `SP-NN/release` mới (từ `origin/staging`) sẽ thiếu code và memory đó; hỏi merge trước hay làm tiếp. `gh` lỗi → chỉ cảnh báo.
1c. `investigator` chế độ `sprint` (chạy lại nếu `requirement.md` đổi và lập plan lại).
2. `planner` với đường dẫn sprint, lập plan cho **cả sprint** một lần. `SẴN SÀNG` → `ls plan/` phải có `plan/<slug>.md` cho mọi branch trong bảng Branch (thiếu → gọi lại `planner` với danh sách branch thiếu); `wc -c plan.md plan/*.md plan/*/*.md`; vượt trần ở `process.md` §File plan và điều tra → gọi planner **một lần** để rút gọn (trừ sprint-21 trở về trước), rồi B3.
2b. `CẦN ĐIỀU TRA` → `investigator` chế độ `bổ sung` với nguyên văn "Cần điều tra bổ sung", rồi `planner` kèm báo cáo bổ sung. Không hỏi người dùng.
3. `CHỜ TRẢ LỜI` → poll ngay từ "Cần hỏi người dùng" (nguyên văn, mỗi `Poll N` một `AskUserQuestion`), gọi lại `planner` với câu trả lời theo `Qx`. Chưa `SẴN SÀNG` → không sang B3.

## B3: Duyệt
4. Tóm tắt plan (task, file, rủi ro, bảng Branch, case verify), hỏi: **"Có triển khai không?"**
5. Chưa đồng ý rõ ràng → không làm code; không đồng ý → kết thúc.
B3.5: `git-flow` chế độ `release` với `NN` và `next_branch` = branch đầu của bảng Branch.
B3.6 (chỉ khi người dùng yêu cầu rõ test case): `qa-tester` chế độ `design` với sprint và plan đã duyệt; câu trả lời của nó làm đổi yêu cầu → `planner` rồi `qa-tester` lại.

## 3b. Vướng mắc giữa sprint
"Báo cho planner", câu hỏi về plan của tester: `investigator` chế độ `bổ sung` với log vướng mắc, rồi `planner` với log đó. `SẴN SÀNG` → giao lại đúng agent đó (reviewer báo → agent code của lớp) với task đã cập nhật; `CHỜ TRẢ LỜI` → poll nguyên văn, gọi lại `planner` theo `Qx`; `CẦN ĐIỀU TRA` → `investigator` rồi `planner`. Không tự trả lời thay plan.
