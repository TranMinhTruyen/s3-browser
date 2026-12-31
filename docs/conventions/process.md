# Quy trình sprint (B1–B7)

`orchestrator` đọc (`planner` đọc ở B1). `CLAUDE.md` vẫn áp dụng. Ai đọc file nào, skill, agent ngoài sprint: `agents.md`.

## Các bước
| Bước | Việc | Agent |
|---|---|---|
| B1 | Điều tra bằng graphify → `investigation.md`; planner phân tích (không tự điều tra), liệt kê câu hỏi mở | `investigator`, `planner` |
| B2 | Plan tỉ mỉ cho **cả sprint** trước mọi code/test: mọi branch, task N/B/F/U với chỗ cần sửa (file → symbol → thay đổi) và "Test" cho từng chỗ, rủi ro, hồi quy, case verify cho branch có UI | `planner` |
| B3 | Hỏi người dùng duyệt; không duyệt → dừng | `orchestrator` |
| B3.5 | Tạo `SP-NN/release` từ `origin/staging`, push, và branch đầu. Mọi branch tính năng tách từ cùng một gốc cố định: commit của `staging` mà release tách ra (`git merge-base origin/SP-NN/release origin/staging`). Branch sau tạo ngay khi ship branch trước; không chờ merge PR. Ngoại lệ: branch tài liệu người dùng (cuối cùng) tách từ `origin/SP-NN/release` sau khi người dùng đã merge mọi PR tính năng (`planning.md` §Tài liệu người dùng) | `git-flow` |
| B4 | Từng branch một, theo thứ tự dưới, tối đa **3 vòng** (quá → dừng, hỏi). Đạt → commit, push, PR vào `SP-NN/release`, không hỏi | agent code, tester, `e2e-writer`, `verifier`, reviewer, `git-flow` |
| B5 | Báo cáo (+/- dòng, file, chỗ thiếu); cập nhật memory | `orchestrator` |
| B6 | Người dùng merge mọi PR tính năng (thứ tự nào cũng được), test `SP-NN/release`, báo DONE → version beta, PR `SP-NN/sprint_docs`, PR `SP-NN/release` → `staging` | `orchestrator`, `git-flow` |
| B7 | Bản stable khi được yêu cầu: PR `release/v<version>` → `staging`, rồi `staging` → `master` | `orchestrator`, `git-flow` |

**Luồng branch**: tính năng PR vào `SP-NN/release`; chỉ `SP-NN/release` PR vào `staging`, sau khi người dùng báo DONE; chỉ `staging` PR vào `master`, khi người dùng xin bản stable. Người dùng merge mọi PR.

**Thứ tự trong branch** (TDD, bỏ lớp không có task; chi tiết `testing.md` §TDD): tester **viết trước** của mọi lớp chạy song song ngay sau khi tạo branch, chỉ dựa vào plan (test trước mọi code) → mỗi lớp agent code **làm test pass** (code tới khi test pass) → tester **bổ sung** chỉ khi agent code báo. Agent code theo thứ tự Rust → Go + bindings (`wails3-bindings`) → Frontend; rồi kịch bản verify (`e2e-writer`, chỉ khi `plan/<slug>.md` có bảng "Verify Playwright") → `verifier` và reviewer **song song** (cùng một tin nhắn) → một vòng sửa gộp. Mặc định tuần tự; task không chung file, không phụ thuộc nhau chạy theo nhóm song song ở "Thứ tự chạy" của `plan/<slug>.md` (mỗi task: tester viết trước rồi agent code của nó). Không chạy song song giữa các branch. `investigator`, `planner`, `qa-tester`, `git-flow` luôn chạy một mình; `e2e-writer` chỉ chạy cùng tester bổ sung FE; tester viết trước chỉ chạy cùng tester viết trước khác; `verifier` chỉ chạy cùng reviewer.

## File plan và điều tra
`plan.md` (chung, ≤ 12 KB), `plan/<slug>.md` (mỗi branch, ≤ 25 KB), `plan/<slug>/<mã>.md` (mỗi task khi plan branch đã tách, ≤ 12 KB, `planning.md` §Plan lớn), `plan/history.md` (không ai đọc), `investigation.md` (≤ 30 KB) + `investigation/bs-<n>.md`. Áp dụng từ sprint-22; sprint-21 trở về trước giữ bố cục cũ (hợp đồng ở `plan.md` §4). Agent code và tester chỉ đọc "Hợp đồng giữa các lớp" và mục task trong `plan/<slug>.md` (plan đã tách: file task của mình); `verifier`, reviewer đọc `plan/<slug>.md` của branch.

## Checkpoint và progress (orchestrator)
- Checkpoint chỉ giữ trạng thái **hiện tại**, cập nhật = thay dòng, không nối lịch sử. Hai cấp, để file nhỏ:
  - Sprint `sprints/sprint-NN/logs/checkpoint.md` (mẫu `sprints/_template/checkpoint.md`): pha, branch đang làm, bước hiện tại/tiếp theo **ngoài B4**, câu hỏi và quyết định cấp sprint, bảng Branch (trạng thái, Tách từ, commit, PR). Chỉ sửa khi đổi pha, bắt đầu hoặc ship một branch. Ở lại máy, vào `SP-NN/sprint_docs`.
  - Branch `sprints/sprint-NN/logs/<slug>/checkpoint.md` (mẫu `sprints/_template/checkpoint-branch.md`): Tách từ, bước hiện tại/tiếp theo, câu hỏi và quyết định của branch, bước đã đạt, hash "Mốc", vòng review, log mới nhất, "Việc mở". Tạo ở 5a, đi cùng PR của branch.
- `progress.md` = chỉ lịch sử (giờ, branch, bước, agent, log, kết quả một dòng); không đọc khi tiếp tục.
- Mỗi file tạo một lần bằng `Write`; sau đó chỉ `Edit` (chèn trước `<!-- end -->`).
- **Mỗi kết quả agent một tin nhắn**: `Edit` checkpoint của branch (ngoài B4: checkpoint sprint) (kết quả, bước đạt, hash, lần gọi tiếp: agent, `<SEQ>`, đường dẫn log) + `Edit` `progress.md` + lần gọi `Agent` tiếp, là các tool call song song. Không `Edit` riêng trước khi gọi. Câu hỏi: ghi "Câu hỏi đang chờ" cùng tin nhắn với poll; trả lời ghi "Quyết định đã chốt" cùng việc tiếp.
- Bàn giao: truyền **đường dẫn log** + mã cần xử lý, không chép nội dung. Bên nhận đọc log tới hết `## Cần xử lý` (`## Kết quả` chỉ khi cần).
- Tiếp tục: đọc checkpoint sprint, rồi checkpoint của "Branch đang làm" (nếu có), kiểm `git status`/`git log`/`gh pr list`, đi tiếp từ "Bước tiếp theo". Log bước đó không có hoặc chưa `XONG` → gọi lại đúng agent đó, cùng đường dẫn log, kèm "tiếp tục: xem git diff".

## Review lại chỉ trên diff mới
Vòng 1 `code-reviewer` review cả diff của branch. Trước mỗi lần gọi review, lưu snapshot n bằng `s3b-check snapshot sprints/sprint-NN/logs/<slug>/review-<n>.diff` (kể cả file chưa track, trừ `sprints/`, `graphify-out/`), ghi đường dẫn vào checkpoint.
Vòng 2 trở đi: `code-reviewer-recheck` chỉ kiểm mã cũ và diff giữa hai snapshot.

## Chạy lại theo lớp (vòng sửa, yêu cầu nhỏ giữa branch)
- Khi agent code một lớp đã làm test pass (và tester bổ sung đạt, nếu có gọi) và khi verifier đạt, chạy `s3b-check hash` và ghi `rust`, `go`, `fe` vào "Mốc". `gotest`, `fetest`, `rusttest` là hash test từng lớp: ghi sau mỗi lượt tester, so ở lần `hash` sau lượt agent code; khác nhau = agent code đã đổi test bằng lệnh Bash (Edit/Write đã bị hook `s3b-check guard` chặn).
- Sửa xong tính lại: lớp đổi hash thì agent code của lớp đó chạy lại test của lớp (bước làm test pass); tester chỉ được gọi khi vòng sửa cần test mới (`testing.md` §TDD, vòng sửa).
- Phụ thuộc: "API cho Go" của Rust đổi → chạy lại `go-backend` (làm test pass, gồm test Go của `go-tester`); handler/model/event Go đổi (bindings) → coi `fe` đổi; toàn bộ vitest do `verifier` chạy.
- `verifier` và reviewer luôn chạy lại, song song.
- **Phạm vi verifier chạy lại** (lần verify đầu của branch chạy đầy đủ; từ sau đó chỉ phần đã sửa và phần bị ảnh hưởng):
  - Lớp: lớp đổi hash (`rust`, `go`, `fe`, `ui` = crate UI Rust; hoặc `gotest`, `fetest`, `rusttest` đổi), lớp phụ thuộc theo dòng "Phụ thuộc" ở trên, và lớp của dòng FAIL chưa đạt lại. Trong một lớp vẫn chạy hết test của lớp.
  - Playwright: case `KHÔNG ĐẠT`/`BLOCKED`, case đi qua phần code vừa sửa, và case chưa từng chạy.
  - Bên gọi ghi trong prompt `verifier`: "chạy lại", lớp, file đã đổi từ lần verify trước, log verify trước. Phần không chạy lại giữ kết quả cũ.
- Yêu cầu mới làm đổi hành vi: `planner` sửa mục liên quan của `plan/<slug>.md` trước, rồi tới agent code lớp đó.

## Cập nhật graph
`investigator` chạy `graphify update .` đầu mỗi lần điều tra; `orchestrator` sau khi review một branch đạt; phiên chính sau khi sửa ngoài sprint. Không chạy hai lần cùng lúc.

## Evidence và ship một phần (orchestrator, chỉ khi cần)
- **Evidence** (bước 10b, chỉ khi người dùng yêu cầu rõ cho branch và không còn phát hiện từ medium trở lên): `qa-tester` chế độ `run` (sprint, branch, mã yêu cầu, log verifier và tester). `FAIL` → bước 11; `BLOCKED` → báo người dùng; `MANUAL` → vào báo cáo. qa-tester chỉ được thêm file dưới `sprints/sprint-NN/`.
- **Ship một phần** (sau 3 vòng vẫn lỗi, hoặc làm được một phần): hỏi (a) PR **draft** (`pr: draft`); (b) commit local, không push (`pr: none`) (cả hai đưa `sprints/sprint-NN` và `memory` vào `exclude`, nên branch kế tạo được ngay bằng chế độ `branch`, không chờ merge); (c) dừng sprint, giữ thay đổi chưa commit (branch sau không chạy được trên cây bẩn; vẫn ghi `report.md` và memory theo `release.md` bước 15b, không commit).
