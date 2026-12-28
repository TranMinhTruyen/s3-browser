# Checkpoint SP-22/user_docs
- Cập nhật: 2026-12-28
- Tách từ: c5db8157 (origin/SP-22/release; dùng làm `--base` khi branch đã có commit)
- Bước hiện tại: 9 + 10 — verifier (log 005) + code-reviewer (log 006), snapshot review-1.diff
- Bước tiếp theo: 5c — git-flow ship, PR ready vào SP-22/release; yêu cầu R7 (F1–F3); kiểm tra: verifier 008 ĐẠT (VF-DOC-01 ĐẠT, check-pdf PASS, VF-DOC-02 MANUAL), reviewer 006 ĐẠT (Q1, Q2 low); memory: đã ghi Q1, Q2
- Câu hỏi đang chờ: không có (người dùng 2026-12-28: commit cả 10 ảnh trùng mẫu `*secret*`/`*credentials*`, là ảnh tài liệu/verify)
- Bước đã đạt: F, E, V, R
- Mốc (hash lớp): chưa có
- Vòng review: 1/3
- Log mới nhất: không có

## Quyết định của branch
- CHANGELOG: version 1.1.0-beta.22, ngày 2026-12-28

## Việc mở
- Ship: đưa vào `exclude` các file sửa ngoài branch (xuất hiện khi F1 chạy): `.claude/agents/{git-flow,orchestrator}.md`, `docs/agents-disabled/**`, `docs/conventions/**`, `tools/s3b-check/**`
- Cho báo cáo (ngoài R7): 7 user-guide.md còn ghi version 0.0.1-beta.1 (có từ trước); PDF không có bookmark, PDF vi có ký tự không map Unicode (có từ trước); ảnh ru 03-connect-modal chú thích hơi đè mép; ERD vẫn có MiniMap kiểu mới (plan ghi "đã bỏ")
<!-- end -->
