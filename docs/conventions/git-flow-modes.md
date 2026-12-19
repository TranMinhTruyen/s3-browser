# Chế độ ít dùng của git-flow

Chỉ `git-flow` đọc, và chỉ mục của chế độ đang chạy. Luật cứng, regex tên branch và mục "Cần hỏi người dùng" nằm trong `.claude/agents/git-flow.md`.

## Chế độ `release`
Một lần khi bắt đầu sprint (sau khi duyệt). Đầu vào: `NN`.
1. `git ls-remote --heads origin SP-NN/release`: đã có trên remote → **không tạo lại**, trả "Dùng lại" kèm hash. Chỉ có ở local → dừng, "Cần hỏi người dùng".
2. `git status --porcelain` chỉ được có `??` hoặc ` M` dưới `sprints/sprint-NN/`; khác → dừng, "Cần hỏi người dùng" kèm danh sách file.
3. `git fetch origin staging`; lỗi → dừng (**không bao giờ** tách từ `staging`/`master` local).
4. `git switch -c SP-NN/release origin/staging`, `git push -u origin SP-NN/release` (cần làm base cho PR).
5. Có `next_branch` → làm chế độ `branch` với branch đó (`git-flow.md`), ghi thêm khối `## git-flow: branch`.
```markdown
## git-flow: release
- Branch: SP-NN/release (Tạo mới | Dùng lại)
- Tách từ: origin/staging @ <hash ngắn> (<tiêu đề commit>)
```

## Chế độ `promote`
PR `SP-NN/release` → `staging` để ra beta. Chỉ khi orchestrator xác nhận **người dùng đã báo DONE và đồng ý**. Đầu vào: `NN`, tóm tắt sprint (yêu cầu, link PR tính năng).
1. `gh auth status`.
2. `git fetch origin staging`, `git fetch origin SP-NN/release`; `git log --oneline origin/staging..origin/SP-NN/release` phải có ≥ 1 commit.
3. `gh pr list --base SP-NN/release --state open`: còn PR mở → **vẫn tạo** PR promote, liệt kê chúng trong kết quả và thân PR để người dùng merge trước.
4. `gh pr list --head SP-NN/release --base staging --state open`: đã có → chỉ báo link.
5. Tạo:
   ```bash
   gh pr create --base staging --head SP-NN/release --assignee @me --title "release: sprint-NN <short summary>" --body-file - <<'EOF'
   ## Summary
   <what sprint-NN solves>

   ## Features
   - R1: <title> (#<PR>)

   ## Before merging
   - [ ] All PRs into SP-NN/release are merged: <open PRs, or "none">

   Refs: sprint-NN
   EOF
   ```
```markdown
## git-flow: promote
- PR: <link> (SP-NN/release → staging)
- PR vào SP-NN/release còn mở: <danh sách hoặc "không">
```

## Chế độ `stable`
Branch version + PR vào `staging`. Chỉ khi orchestrator xác nhận **người dùng yêu cầu stable và đã chọn version**. Đầu vào: `X.Y.Z` (orchestrator đã sửa `build/config.yml`).
1. `gh auth status`.
2. `git status --porcelain` chỉ được có ` M build/config.yml` (và `??` dưới `sprints/`); `git diff -- build/config.yml` chỉ đổi `version:` thành `"X.Y.Z"`. Khác → dừng, "Cần hỏi người dùng".
3. `git ls-remote --tags origin vX.Y.Z`, `git ls-remote --heads origin release/vX.Y.Z`, `git branch --list release/vX.Y.Z` đều rỗng.
4. `git fetch origin staging`, `git switch -c release/vX.Y.Z origin/staging` (thay đổi config đi theo).
5. `git add -- build/config.yml`, `git commit -F -` (tiêu đề `chore(release): bump version to X.Y.Z`), `git push -u origin release/vX.Y.Z`.
6. `gh pr list --head release/vX.Y.Z --state open`: đã có → chỉ báo link; không thì `gh pr create --base staging --head release/vX.Y.Z --assignee @me --title "chore(release): bump version to X.Y.Z" --body-file -` (thân tiếng Anh).
Trả về: branch (từ `origin/staging @ <hash ngắn>`) và link PR `release/vX.Y.Z → staging`.

## Chế độ `master`
PR `staging` → `master`. Chỉ khi orchestrator xác nhận **người dùng đã merge PR `stable`**. Đầu vào: `X.Y.Z`. Không đổi branch hiện tại.
1. `gh auth status`, `git fetch origin staging master`.
2. `git show origin/staging:build/config.yml` có `version: "X.Y.Z"`; không thì dừng, "Cần hỏi người dùng".
3. `git ls-remote --tags origin vX.Y.Z` rỗng; `git log --oneline origin/master..origin/staging` ≥ 1 commit.
4. `gh pr list --head staging --base master --state open`: đã có → chỉ báo link.
5. `gh pr create --base master --head staging --assignee @me --title "release: vX.Y.Z" --body-file -`; thân tiếng Anh gồm `## Summary` (Stable release vX.Y.Z from staging) và `## Included` (PR/commit trong `origin/master..origin/staging`, nhóm theo sprint).
Trả về: link PR `staging → master` và version.
