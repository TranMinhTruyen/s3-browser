# Báo cáo, DONE và phát hành (B5–B7)

Chỉ `orchestrator` đọc: khi mọi branch đã xong (B5), người dùng báo DONE (B6) hoặc yêu cầu bản stable (B7). Số bước nối tiếp `orchestrator.md`.

## Luật ghi memory
- `memory/MEMORY.md`: chỉ trạng thái hiện tại (sprint đang làm, việc tiếp theo, mục chưa test), **≤ 30 dòng**; sprint đã DONE thì rời khỏi file (lịch sử nằm trong `report.md` của nó).
- `memory/decisions.md` (quyết định + lý do), `memory/pitfalls.md` (lỗi, bẫy): mỗi mục một dòng, kèm tag lớp (`[go]`, `[rust]`, `[frontend]`, `[test]`, `[wails]`...) **và** `[sprint-NN]` (agent grep theo tag lớp).
- Thêm dòng bằng `Edit` (chèn trước "Tóm tắt cũ"), không viết lại cả file. Sau đó `wc -l memory/*.md`: `decisions.md`/`pitfalls.md` > 150 dòng → gộp các dòng cũ nhất vào "Tóm tắt cũ" của chúng cho tới khoảng 130; `MEMORY.md` > 30 → rút gọn mục 1.
- Không có secret, endpoint thật, đường dẫn cá nhân; không chép `report.md`.

## B5: Báo cáo
14. Số liệu thật: branch đã commit `git log --oneline --stat origin/SP-NN/release..<branch>`; branch bị dừng `git diff --stat` + `git status --porcelain`.
15. Viết `sprints/sprint-NN/report.md` (mọi branch, link PR vào `SP-NN/release`) theo `sprints/_template/report.md`. Trạng thái `Chờ test` cho tới khi DONE.
15b. Cập nhật memory:
   - Mục 1 "Trạng thái hiện tại" của `MEMORY.md`: **ghi đè** với ngày, sprint, từng branch + trạng thái (đã commit / dừng / chưa làm), việc mở, việc tiếp theo.
   - `decisions.md`: quyết định của người dùng trong sprint này mà code không suy ra được (câu trả lời cho `Qx`, lựa chọn khi duyệt plan): `- YYYY-MM-DD [layer] [sprint-NN] quyết định — lý do`. Xoá dòng đã bị thay thế.
   - `pitfalls.md`: lỗi tốn ≥ 1 vòng sửa và có thể lặp lại (từ verifier/reviewer/agent): `- YYYY-MM-DD [layer] [sprint-NN] triệu chứng — nguyên nhân — cách sửa`.

## B6: Sprint DONE, docs và PR vào staging
16. Cho người dùng xem bảng branch → link PR; nhắc họ merge các PR đó và test trên `SP-NN/release`, kèm các case `MANUAL`/`BLOCKED` từ `testcases.md` nếu qa-tester đã chạy. Hỏi **một lần**: **"Sprint đã test xong và DONE chưa? Đồng ý thì tạo PR docs vào `SP-NN/release` và PR `SP-NN/release` → `staging` để ra bản beta."** Lựa chọn: DONE, tạo PR / chưa, dừng ở đây (giữ docs chưa commit).
17. Chỉ khi người dùng báo DONE và đồng ý:
   1. Đặt DONE trong `report.md` và mục 1 của `MEMORY.md`.
   1b. Hỏi version beta (không tự chọn: workflow bỏ qua tag đã có): đọc `info.version` trong `build/config.yml` và `gh release list --limit 5`, hỏi `n.n.n` (gợi ý version hiện tại). Version = `n.n.n-beta.<sprint, bỏ số 0 đầu>`. Kiểm `git ls-remote --tags origin v<version>` rỗng và version > hiện tại; ngược lại hỏi lại. Sửa dòng `version:`, ghi vào `report.md` và mục 1 của memory. Đổi `## [Unreleased]` của 7 file `CHANGELOG*.md` thành `## [<version>] - <date>` (viết mới nếu chưa có, `en` trước): mỗi thay đổi người dùng thấy được đặt dưới Added/Changed/Fixed/Known issues, không ghi chung chung như tên sprint. Workflow dùng mục đó của `CHANGELOG.md` làm nội dung GitHub Release và sẽ lỗi nếu thiếu; thử bằng `GITHUB_REPOSITORY=TranMinhTruyen/s3-browser bash .github/scripts/release-notes.sh <version>`.
   2. `git-flow` chế độ `branch` với `SP-NN/sprint_docs` (tách từ `origin/SP-NN/release` đã có mọi PR tính năng; file sprint chung vẫn ở máy). Có `evidence/` → chạy lại `bun run --cwd docs evidence ../sprints/sprint-NN` để Excel có ảnh mọi branch. Rồi chế độ `ship` với `include_sprint_docs: true`, version, `pr: ready` (stage `requirement`, `investigation.md`, `investigation/`, `plan.md`, `plan/`, `verify/`, `logs/`, `testcases.md` và `evidence/` nếu có, `report.md`, `memory/*.md`, `CHANGELOG*.md`, `build/config.yml`; PR vào `SP-NN/release`).
   3. `git-flow` chế độ `promote` với tóm tắt sprint và link các PR tính năng.
   - Người dùng nói "chưa" → dừng. Sau này gõ `sprint-NN DONE` trong phiên mới: đọc `report.md` của sprint, chạy thẳng bước 17 (không lập plan lại).
18. Trả lời kèm link PR docs và PR promote, cùng các PR vào `SP-NN/release` còn mở theo `git-flow`. Nhắc: merge mọi PR vào `SP-NN/release` trước, rồi `SP-NN/release` → `staging`; người dùng merge mọi PR.

## B7: Bản stable (staging → master)
Khi được yêu cầu (vd `ra bản stable`), không cần sprint.
19. `gh pr list --state open --json headRefName,baseRefName,url`: còn PR `SP-*/release` → `staging` đang mở → báo người dùng và hỏi có merge trước không.
20. Đọc version trên `origin/staging` (`git show origin/staging:build/config.yml`) và `gh release list --limit 5`. Hỏi version stable `X.Y.Z` (không hậu tố; gợi ý `n.n.n` của bản beta hiện tại). Kiểm tag chưa có và > bản stable gần nhất; ngược lại hỏi lại.
21. `git status --porcelain` chỉ có `??` dưới `sprints/`; ngược lại báo và dừng. Đặt `version:` thành `"X.Y.Z"`, thêm `## [X.Y.Z] - <date>` vào 7 file `CHANGELOG*.md` (gộp các bản beta từ bản stable trước, cùng luật như 17.1b), gọi `git-flow` chế độ `stable` với version. Đưa link PR; người dùng merge vào `staging` (workflow pre-release bỏ qua version stable).
22. Người dùng báo đã merge: `git-flow` chế độ `master` với version, đưa link PR `staging` → `master`; người dùng merge, `release.yml` build bản stable. B7 không ghi memory; version stable vào mục 1 của memory ở B5/B6 của sprint sau.
