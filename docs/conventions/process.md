# Quy trình sprint (B1–B7)

`orchestrator` đọc (`planner` đọc ở B1). `CLAUDE.md` vẫn áp dụng. Ai đọc file nào, skill, agent ngoài sprint: `agents.md`.

## Các bước
| Bước | Việc | Agent |
|---|---|---|
| B1 | Điều tra bằng graphify → `investigation.md`; planner phân tích (không tự điều tra), liệt kê câu hỏi mở | `investigator`, `planner` |
| B2 | Plan tỉ mỉ cho **cả sprint** trước mọi code/test: mọi branch, task N/B/F với chỗ cần sửa (file → symbol → thay đổi) và "Test" cho từng chỗ, rủi ro, hồi quy, case verify cho branch có UI | `planner` |
| B3 | Hỏi người dùng duyệt; không duyệt → dừng | `orchestrator` |
| B3.5 | Tạo `SP-NN/release` từ `origin/staging`, push. Tới yêu cầu nào thì tạo `SP-NN/<slug>` từ `origin/SP-NN/release` (trừ khi plan gộp); không chờ PR trước | `git-flow` |
| B4 | Từng branch một, theo thứ tự dưới, tối đa **3 vòng** (quá → dừng, hỏi). Đạt → commit, push, PR vào `SP-NN/release`, không hỏi | agent code, tester, `e2e-writer`, `verifier`, reviewer, `git-flow` |
| B5 | Báo cáo (+/- dòng, file, chỗ thiếu); cập nhật memory | `orchestrator` |
| B6 | Người dùng merge PR tính năng, test `SP-NN/release`, báo DONE → version beta, PR `SP-NN/sprint_docs`, PR `SP-NN/release` → `staging` | `orchestrator`, `git-flow` |
| B7 | Bản stable khi được yêu cầu: PR `release/v<version>` → `staging`, rồi `staging` → `master` | `orchestrator`, `git-flow` |

**Luồng branch**: tính năng PR vào `SP-NN/release`; chỉ `SP-NN/release` PR vào `staging`, sau khi người dùng báo DONE; chỉ `staging` PR vào `master`, khi người dùng xin bản stable. Người dùng merge mọi PR.

**Thứ tự trong branch** (TDD, bỏ lớp không có task; chi tiết `testing.md` §TDD): mỗi lớp = tester **đỏ** (test trước code) → agent code **xanh** (code tới khi test pass) → tester **bổ sung** chỉ khi agent code báo. Lớp theo thứ tự Rust → Go + bindings (`wails3-bindings`) → Frontend; rồi kịch bản verify (`e2e-writer`, chỉ khi `plan/<slug>.md` có bảng "Verify Playwright") → `verifier` và reviewer **song song** (cùng một tin nhắn) → một vòng sửa gộp. Mặc định tuần tự; task không chung file, không phụ thuộc nhau chạy theo nhóm song song ở "Thứ tự chạy" của `plan/<slug>.md` (mỗi task: tester đỏ rồi agent code của nó). Không chạy song song giữa các branch. `investigator`, `planner`, `e2e-writer`, `qa-tester`, `git-flow` luôn chạy một mình; `verifier` chỉ chạy cùng reviewer.

## File plan và điều tra
`plan.md` (chung, ≤ 12 KB), `plan/<slug>.md` (mỗi branch, ≤ 25 KB), `plan/history.md` (không ai đọc), `investigation.md` (≤ 30 KB) + `investigation/bs-<n>.md`. Áp dụng từ sprint-22; sprint-21 trở về trước giữ bố cục cũ (hợp đồng ở `plan.md` §4). Agent code và tester chỉ đọc "Hợp đồng giữa các lớp" và mục task trong `plan/<slug>.md`; `verifier`, reviewer đọc `plan/<slug>.md` của branch.

## Checkpoint và progress (orchestrator)
- `sprints/sprint-NN/logs/checkpoint.md` (mẫu `sprints/_template/checkpoint.md`) = chỉ trạng thái **hiện tại**: pha, "Bước hiện tại", "Bước tiếp theo", "Câu hỏi đang chờ", "Quyết định đã chốt", mỗi branch một dòng (bước đã đạt, hash "Mốc", vòng review, log mới nhất, commit, PR, "Việc mở"). Cập nhật = thay dòng, không nối lịch sử.
- `progress.md` = chỉ lịch sử (giờ, branch, bước, agent, log, kết quả một dòng); không đọc khi tiếp tục.
- Tạo cả hai một lần bằng `Write`; sau đó chỉ `Edit` (chèn trước `<!-- end -->`).
- **Mỗi kết quả agent một tin nhắn**: `Edit` checkpoint (kết quả, bước đạt, hash, lần gọi tiếp: agent, `<SEQ>`, đường dẫn log) + `Edit` `progress.md` + lần gọi `Agent` tiếp, là các tool call song song. Không `Edit` riêng trước khi gọi. Câu hỏi: ghi "Câu hỏi đang chờ" cùng tin nhắn với poll; trả lời ghi "Quyết định đã chốt" cùng việc tiếp.
- Bàn giao: truyền **đường dẫn log** + mã cần xử lý, không chép nội dung. Bên nhận đọc log tới hết `## Cần xử lý` (`## Kết quả` chỉ khi cần).
- Tiếp tục: đọc `checkpoint.md`, kiểm `git status`/`git log`/`gh pr list`, đi tiếp từ "Bước tiếp theo". Log bước đó không có hoặc chưa `XONG` → gọi lại đúng agent đó, cùng đường dẫn log, kèm "tiếp tục: xem git diff".

## Review lại chỉ trên diff mới
Vòng 1 `code-reviewer` review cả diff của branch. Trước mỗi lần gọi review, lưu snapshot n (kể cả file chưa track, trừ `sprints/`, `graphify-out/`), ghi đường dẫn vào checkpoint:
```bash
{ git diff HEAD -- . ':(exclude)sprints' ':(exclude)graphify-out'; git ls-files -o --exclude-standard -- . ':(exclude)sprints' | while read -r f; do git diff --no-index -- /dev/null "$f"; done; } > sprints/sprint-NN/logs/<slug>/review-<n>.diff
```
Vòng 2 trở đi: `code-reviewer-recheck` chỉ kiểm mã cũ và diff giữa hai snapshot.

## Chạy lại theo lớp (vòng sửa, yêu cầu nhỏ giữa branch)
- Khi agent code một lớp xanh (và tester bổ sung đạt, nếu có gọi) và khi verifier đạt, ghi hash từng lớp vào "Mốc":
  ```bash
  for l in "rust:rust" "go:internal models main.go go.mod go.sum" "fe:frontend"; do n=${l%%:*}; p=${l#*:}; printf '%s=' "$n"; { git diff HEAD -- $p; git ls-files -o --exclude-standard -- $p | while read -r f; do git diff --no-index -- /dev/null "$f"; done; } 2>/dev/null | git hash-object --stdin | cut -c1-12; done
  ```
  Hash test Go (orchestrator ghi sau `go-tester` đỏ/bổ sung, so lại sau mỗi lượt `go-backend`; khác nhau = `go-backend` đã sửa test):
  ```bash
  { git diff HEAD -- '*_test.go'; git ls-files -o --exclude-standard -- '*_test.go' | while read -r f; do git diff --no-index -- /dev/null "$f"; done; } 2>/dev/null | git hash-object --stdin | cut -c1-12
  ```
- Sửa xong tính lại: lớp đổi hash thì agent code của lớp đó chạy lại test của lớp (bước xanh); tester chỉ được gọi khi vòng sửa cần test mới (`testing.md` §TDD, vòng sửa).
- Phụ thuộc: "API cho Go" của Rust đổi → chạy lại `go-backend` (xanh, gồm test Go của `go-tester`); handler/model/event Go đổi (bindings) → coi `fe` đổi; toàn bộ vitest do `verifier` chạy.
- `verifier` và reviewer luôn chạy lại, song song.
- Yêu cầu mới làm đổi hành vi: `planner` sửa mục liên quan của `plan/<slug>.md` trước, rồi tới agent code lớp đó.

## Cập nhật graph
`investigator` chạy `graphify update .` đầu mỗi lần điều tra; `orchestrator` sau khi review một branch đạt; phiên chính sau khi sửa ngoài sprint. Không chạy hai lần cùng lúc.
