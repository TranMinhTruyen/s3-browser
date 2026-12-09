# 031 git-flow: commit (mongo_redis_connect, R10)

- Thời điểm: 2026-12-09
- Branch: SP-21/mongo_redis_connect (đúng branch)
- Kết quả: DỪNG trước khi stage. Lệnh `git add -A -- ':/' ':(top,exclude)sprints/sprint-21' ':(top,exclude)memory'` bị từ chối bởi auto-mode permission. Chưa có commit, chưa push, chưa đụng PR. Index sạch, HEAD vẫn 86ffc11.
- Phạm vi: branch feature chỉ stage frontend/, rust/ và phần ngoài sprint/memory. sprints/sprint-21/** và memory/MEMORY.md chỉ commit ở SP-21/sprint_docs theo quy trình, nên yêu cầu đưa chúng vào branch này chưa thực hiện được.
- Không đụng .claude/agents/verifier.md (thay đổi riêng của người dùng).
- Cần người dùng: cấp quyền cho lệnh git add theo pathspec trên rồi gọi lại commit.
