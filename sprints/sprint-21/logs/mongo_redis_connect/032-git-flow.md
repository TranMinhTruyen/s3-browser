# 032 git-flow: commit + publish (mongo_redis_connect, R10, N15)

- Thời điểm: 2026-12-09
- Branch: SP-21/mongo_redis_connect (đúng branch, không phải master/staging/SP-21/release)
- Commit: 4054e8a feat(db): add Navicat-style Grid, Tree and JSON views for MongoDB
- Stage: `git add -A -- ':(top)frontend' ':(top)rust'` (đã được cho phép lần này). Phạm vi thay cho pathspec cũ `':/' ':(top,exclude)sprints/sprint-21' ':(top,exclude)memory'` vì pathspec cũ sẽ kéo theo `.claude/agents/verifier.md`.
- File: 37 (+5575 / -247), gồm frontend (mongoView/, JsonDocumentList, SqlResultPanel, TableDataView, useTableEdits, locales tableStructure x7, test tương ứng) và rust (ejson.rs, tests/mongo*, unit actor/ejson).
- Không stage: .claude/agents/verifier.md, sprints/sprint-21/**, memory/MEMORY.md (đi SP-21/sprint_docs theo quy trình).
- Kiểm tra trước commit: không file nào khớp pattern cấm, không file > 5 MB, không `*_test.go`.
- Push: `git push -u origin SP-21/mongo_redis_connect` OK, 86ffc11..4054e8a.
- PR: #67 (OPEN, base SP-21/release) https://github.com/TranMinhTruyen/s3-browser/pull/67. Không tạo PR mới.
- Body PR #67 chưa sửa: lệnh `gh pr edit` không nằm trong danh sách lệnh được phép của git-flow. Nếu muốn thêm mục R10 vào body thì cần người dùng tự sửa hoặc cho phép lệnh đó.
