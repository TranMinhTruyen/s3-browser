# Agent: ai đọc gì, ngoài sprint

Phiên ngoài sprint (`claude --agent <agent>`) đọc. `CLAUDE.md` vẫn áp dụng.

## File
| File | Nội dung | Ai đọc |
|---|---|---|
| `agents.md` | Bảng này, skill, agent ngoài sprint | phiên chính |
| `process.md` | Các bước, luồng branch, checkpoint, chạy lại | `orchestrator`; `planner` (B1: §Các bước, §File plan và điều tra) |
| `logs.md` | Mẫu log agent, "Báo cho planner" | mọi agent sprint trừ `investigator`, `planner`, `git-flow` |
| `go.md` | Lớp Go | `go-backend`, `go-tester`; `planner`, reviewer khi chạm Go |
| `rust.md` | DLL Rust, FFI | `rust-native`, `rust-tester`; `go-backend` khi chạm `modules/db`; `planner`, reviewer khi chạm Rust |
| `frontend.md` | Luật code React | `react-frontend`; `react-tester` (§Stack, §IPC, §Store); `planner`, reviewer khi chạm FE |
| `frontend-ui.md` | Kích thước (rem, 3 cỡ UI), design system, modal | `react-frontend`, `rust-ui`; `planner`, reviewer khi chạm UI |
| `testing.md` | TDD, coverage, hồi quy, lệnh/đọc kết quả, test Go, vitest | tester (bỏ §TDD: agent code), `verifier`, reviewer; agent code chỉ §TDD và §TDD: agent code (`go-backend` thêm §Go) |
| `verify-e2e.md` | Chạy Playwright, khi nào cần Verify Playwright, cách chạy và chấm, test case/evidence QA | `verifier` (bước Playwright), `qa-tester` |
| `e2e-spec.md` | Cách viết scenario và spec Verify Playwright (nhóm file, mã case, ảnh chụp, desktop, giả lập kéo thả) | `e2e-writer` |
| `planning.md` | File plan, chuẩn task, branch, nhóm chạy, tự kiểm | `planner` (Pha 2) |
| `review.md` | Checklist review, mức độ, mẫu kết quả, giới hạn đơn giản | `code-reviewer`, `code-reviewer-recheck`; agent code chỉ §Giới hạn đơn giản |
| `release.md` | B5–B7, version, luật ghi memory | `orchestrator` |
| `orchestrator-plan.md` | B1–B3.6 của `orchestrator` | `orchestrator`, trước khi plan được duyệt |
| `git-flow-modes.md` | Chế độ `release`, `promote`, `stable`, `master` của `git-flow` | `git-flow` |

Skill (`.claude/skills/<name>/SKILL.md`): `wails3-bindings` (tài liệu nền; chạy bằng `s3b-check bindings`: `go-backend` mặc định, `verifier`/`react-frontend` `--check`), `grilling` (`planner` Pha 1; người dùng có thể gọi), `new-sprint`, `commit-message`, `graphify` (chỉ người dùng; `git-flow` đọc `commit-message` §Quy tắc message), `xlsx` (bản dịch rút gọn từ `anthropics/skills`, Apache 2.0: `qa-tester` khi người dùng đưa Excel mẫu; phiên chính khi làm việc với file Excel), `pdf` (bản dịch rút gọn từ `anthropics/skills`, Apache 2.0: agent của branch tài liệu khi `docs/scripts/check-pdf.py` báo lỗi PDF; phiên chính đọc, gộp, tách PDF). Hai skill này cần Python; không agent nào tự `pip install`. `systematic-debugging` (bản dịch rút gọn từ `obra/superpowers`, MIT: agent code ở vòng sửa có lỗi FAIL hay bug; `investigator` khi yêu cầu là bug; phiên chính khi tìm lỗi ngoài sprint).

## Ngoài sprint (`claude --agent <agent>`; `claude` không tham số mở orchestrator)
Repo: PR #33 trở về trước thuộc monorepo cũ `kanban-board`. `s3b-check`: `verify`, `review-pack`, `desktop` (mở bản desktop portable, chạy Playwright qua CDP, tắt app), `drop` (kéo thả file thật), `hash`, `snapshot` (cho orchestrator), `guard` (hook chặn sửa test sai phía), `syntax` (hook báo lỗi cú pháp sau mỗi lần sửa).
- Sprint: `claude` (orchestrator là agent mặc định trong `.claude/settings.json`) hoặc `claude --agent orchestrator`. Yêu cầu nằm trong `sprints/sprint-NN/` (xem `sprints/README.md`), tạo bằng `/new-sprint <name>`.
- Sửa nhỏ: `claude --agent rust-native`, `go-backend`, `react-frontend` hoặc `rust-ui` (UI Rust bản thử: egui, GPUI Kit). Hồi quy backend sau sửa nhỏ: `go-tester` với file/hàm (test để lại trong repo, commit cùng bản sửa).
- Bổ sung test FE: `react-tester` với một thư mục, vd `dùng react-tester viết test cho frontend/src/pages/bucket`.
- Test case/evidence: **chỉ khi người dùng yêu cầu**, gọi `qa-tester` với tính năng (hoặc sprint/branch) và thư mục kết quả.
- PR cần `gh` đã cài và đăng nhập (`gh auth login`).
