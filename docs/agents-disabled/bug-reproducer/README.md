# Tái hiện bug (tạm tắt 2026-12-24)

Thư mục này không được Claude Code nạp. Nó giữ phần tái hiện bug của CHANGES mục 27 để bật lại khi cần:

- `bug-reproducer.md`: agent tái hiện bug (B1, trước plan).
- `enable.patch`: đưa lại các đoạn đã gỡ ở verifier (`e2e-trước-sửa`), e2e-writer (case `REPRO-`), qa-tester (chế độ `bug`), orchestrator (5d, 13b, danh sách agent), planner (bước 12), `process.md`, `orchestrator-plan.md` (1d), `planning.md`, `verify-e2e.md` (§Tái hiện bug), `agents.md`, `memory/decisions.md`.

Bật lại (ở gốc repo):

```bash
git apply docs/agents-disabled/bug-reproducer/enable.patch
git mv docs/agents-disabled/bug-reproducer/bug-reproducer.md .claude/agents/bug-reproducer.md
```

`git apply` báo lỗi nghĩa là các file trên đã đổi sau ngày tắt: mở patch và thêm tay từng đoạn.
