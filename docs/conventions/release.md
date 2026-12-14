# Báo cáo, DONE và ra bản (B5–B7)

> `CLAUDE.md` (luật chung, mục 1–4) vẫn áp dụng. Chỉ `orchestrator` đọc, khi mọi branch đã xong (B5), người dùng báo DONE (B6) hoặc yêu cầu bản stable (B7). Số bước nối tiếp `orchestrator.md`.

## B5: Báo cáo
14. Lấy số liệu thật: với mỗi branch đã commit dùng `git log --oneline --stat origin/SP-NN/release..<branch>`; branch dừng giữa chừng (chưa commit) dùng `git diff --stat` và `git status --porcelain`.
15. Ghi `sprints/sprint-NN/report.md` (tổng hợp mọi branch, kèm link PR vào `SP-NN/release`) theo mẫu `sprints/_template/report.md`. Trạng thái sprint để `Chờ test` cho tới khi người dùng báo DONE ở B6.
15b. **Cập nhật memory** (quy tắc ở mục **7. Memory** của `CLAUDE.md`), mỗi file một việc. Mỗi dòng của `decisions.md`, `pitfalls.md` ghi **cả tag lớp** (`[go]`, `[rust]`, `[frontend]`, `[test]`, `[wails]`...) lẫn `[sprint-NN]`, vì agent grep theo tag lớp:
   - `memory/MEMORY.md` mục 1 "Trạng thái hiện tại": **ghi đè** bằng ngày, sprint, từng branch và trạng thái (đã commit / dừng / chưa làm), việc dở dang, việc tiếp theo. Tối đa 30 dòng, chỉ trạng thái hiện tại: sprint đã DONE thì bỏ khỏi đây (lịch sử nằm ở `report.md`), không đặt quyết định hay bẫy ở đây.
   - `memory/decisions.md`: thêm các quyết định người dùng đã chốt trong sprint (câu trả lời cho câu hỏi chưa rõ, lựa chọn khi duyệt plan) mà không suy ra được từ code, dạng `- YYYY-MM-DD [lớp] [sprint-NN] quyết định — lý do`. Quyết định bị thay thế thì xoá dòng cũ.
   - `memory/pitfalls.md`: thêm lỗi tốn ít nhất một vòng sửa và dễ gặp lại (lấy từ kết quả verifier/code-reviewer và các agent), dạng `- YYYY-MM-DD [lớp] [sprint-NN] triệu chứng — nguyên nhân — cách xử lý`.
   - Thêm dòng bằng `Edit` (chèn trước mục "Tóm tắt cũ"), không ghi lại cả file. Ghi xong chạy `wc -l memory/*.md`: `decisions.md`/`pitfalls.md` quá 150 dòng thì gộp dòng cũ nhất vào mục "Tóm tắt cũ" của file đó tới khi còn khoảng 130 dòng; `MEMORY.md` quá 30 dòng thì rút gọn mục 1.
   - Không ghi secret, endpoint thật, đường dẫn máy cá nhân; không chép lại nội dung của `report.md`.

## B6: Sprint DONE, docs và PR vào staging
16. Báo người dùng bảng branch → link PR vào `SP-NN/release` và nhắc: người dùng tự merge các PR đó rồi test trên `SP-NN/release`, kèm danh sách test case `MANUAL`/`BLOCKED` cần test tay (link `testcases.md`) nếu có chạy qa-tester. Hỏi **một lần**: **"Sprint đã test xong và DONE chưa? Đồng ý thì tạo PR docs vào `SP-NN/release` và PR `SP-NN/release` → `staging` để ra bản beta."** Các phương án: DONE, tạo PR / chưa, dừng ở đây (giữ docs chưa commit).
17. Chỉ khi người dùng báo DONE và đồng ý:
   1. Sửa trạng thái trong `report.md` và mục 1 của `memory/MEMORY.md` thành DONE.
   1b. Hỏi version beta (không bao giờ tự đặt): đọc `info.version` hiện tại trong `build/config.yml` và `gh release list --limit 5`, hỏi người dùng phần `n.n.n` (đề xuất giữ `n.n.n` hiện tại). Version = `n.n.n-beta.<số sprint không có số 0 đầu>`. Kiểm `git ls-remote --tags origin v<version>` rỗng và version lớn hơn hiện tại; sai thì hỏi lại. Sửa dòng `version:` trong `build/config.yml`, ghi version vào `report.md` và mục 1 memory. Đưa version cho `git-flow` ở bước commit.
   2. Gọi `git-flow` lần lượt: chế độ `branch` với `SP-NN/sprint_docs`; chế độ `commit` với `include_sprint_docs: true` (`requirement`, `investigation.md`, `investigation/`, `plan.md`, `plan/`, `verify/`, `logs/`, `testcases.md` và `evidence/` nếu có, `report.md`, `memory/*.md`, `build/config.yml` kèm version); chế độ `publish` (PR vào `SP-NN/release`).
   3. Gọi `git-flow` chế độ `promote` với tóm tắt sprint và link các PR feature.
   - Người dùng chọn "chưa" thì dừng. Ở session sau, khi người dùng gõ `sprint-NN DONE`, đọc `report.md` của sprint rồi chạy thẳng bước 17 (không lập plan lại).
18. Trả lời người dùng link PR docs và PR promote, kèm danh sách PR vào `SP-NN/release` còn mở mà `git-flow` báo. Nhắc: merge hết PR vào `SP-NN/release` trước, rồi mới merge PR `SP-NN/release` → `staging`; mọi PR do người dùng tự merge.

## B7: Ra bản stable (staging → master)
Chạy khi người dùng yêu cầu ra bản stable (ví dụ `ra bản stable`), không cần sprint.
19. `gh pr list --state open --json headRefName,baseRefName,url`: còn PR `SP-*/release` → `staging` thì báo người dùng và hỏi có merge trước không.
20. Đọc version trên `origin/staging` (`git show origin/staging:build/config.yml`) và `gh release list --limit 5`. Hỏi người dùng version stable `X.Y.Z` (không hậu tố; đề xuất `n.n.n` của bản beta hiện tại). Kiểm tag chưa có và lớn hơn bản stable gần nhất; sai thì hỏi lại.
21. `git status --porcelain` chỉ được có dòng `??` dưới `sprints/`; khác thì báo và dừng. Sửa dòng `version:` trong `build/config.yml` thành `"X.Y.Z"`, gọi `git-flow` chế độ `stable` với version. Báo link PR, nhắc người dùng merge vào `staging` (workflow pre-release tự bỏ qua version stable).
22. Người dùng báo đã merge: gọi `git-flow` chế độ `master` với version, báo link PR `staging` → `master`; người dùng tự merge, `release.yml` tạo bản stable. B7 không ghi memory; version stable ghi vào mục 1 memory ở B5/B6 sprint kế tiếp.
