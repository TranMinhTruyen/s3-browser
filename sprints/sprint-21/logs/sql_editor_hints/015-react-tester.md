# react-tester — SP-21/sql_editor_hints — B1, B2, C1, T1 (F12) — vòng 2 — 2026-12-14
- Trạng thái: XONG (3 file đạt coverage; verify tool FAIL do 2 test timeout ngoài phạm vi khi chạy toàn bộ dưới tải)
- Test: SqlTabDetail.test.tsx (B1 a, b; T1 load more; RG-F12-06), dbTreeStore.test.ts (B2; RG-F11-03), redisCommands.test.ts (C1: 93 tên + 3 dòng nguyên văn)
- B1 đã thử với code cũ (tạm thay effect rồi khôi phục): cả 2 test B1 fail; code mới pass
- Coverage: SqlTabDetail.tsx 98.78% / 100%; dbTreeStore.ts 98.87% / 100%; redisCommands.ts là dữ liệu, được test trực tiếp
- vitest toàn bộ chạy riêng: 211 file, 5104 test PASS; qua s3b-check: lần 2 fail 2 test timeout 5000ms (ConnectModal.auth, DbProfileModal) không thuộc phạm vi
<!-- end -->
