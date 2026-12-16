# Quy trình sprint (B1–B7)

> Tách từ `CLAUDE.md`. `CLAUDE.md` (luật chung, mục 1–4) vẫn áp dụng; file này chỉ nạp khi agent cần lớp này.

| Bước | Nội dung | Agent phụ trách |
| --- | --- | --- |
| B1 | Điều tra code bằng graphify (file cần sửa, nơi gọi, test sẵn có) ghi `investigation.md`; planner phân tích yêu cầu từ báo cáo đó (không tự điều tra), liệt kê câu hỏi chưa rõ | `investigator`, `planner` |
| B2 | Lập plan, chia task native/backend/frontend, liệt kê rủi ro, bảng case verify cho **mọi branch** | `planner` |
| B3 | Hỏi người dùng có triển khai không; chưa được đồng ý thì dừng | `orchestrator` |
| B3.5 | Tạo `SP-NN/release` từ `origin/staging` (push lên remote). Mỗi yêu cầu một branch `SP-NN/<slug>` tách từ `origin/SP-NN/release` khi tới lượt (trừ khi plan gộp), không chờ PR trước merge | `git-flow` |
| B4 | Làm **lần lượt từng branch**, theo "Thứ tự trong một branch" dưới đây. Lặp lại **tối đa 3 vòng**; quá 3 vòng thì dừng và hỏi người dùng. Đạt thì commit, push và tạo PR vào `SP-NN/release` (không hỏi) | `rust-native`, `rust-tester`, `go-backend`, `go-tester`, `react-frontend`, `react-tester`, `e2e-writer`, `verifier`, `code-reviewer`, `git-flow` |
| B5 | Báo cáo: số dòng thêm/xoá, file sửa, file mới, phần chưa làm được; cập nhật `memory/MEMORY.md`, `decisions.md`, `pitfalls.md` | `orchestrator` |
| B6 | Người dùng merge PR feature, test trên `SP-NN/release` rồi báo DONE. Khi đó: hỏi người dùng version beta và sửa `build/config.yml`, branch `SP-NN/sprint_docs` (requirement, investigation, plan, verify, logs, testcases và evidence nếu có, report, memory, `build/config.yml`) PR vào `SP-NN/release`, và PR `SP-NN/release` → `staging` để ra bản beta (người dùng tự merge) | `orchestrator`, `git-flow` |

- **Thứ tự trong một branch** (bỏ lớp không có task): Rust → Rust test → Go → bindings (skill `wails3-bindings`) → Go test hồi quy (tạm, xoá sau khi chạy) → Frontend → FE test → kịch bản verify Playwright (`e2e-writer`, dùng selector từ UI đã code xong) → verify (`s3b-check` + kịch bản đó) → review. Mặc định tuần tự; task không chung file và không phụ thuộc nhau chạy song song theo nhóm ở mục "Thứ tự chạy" của `plan/<slug>.md` (mỗi agent code kèm tester của nó).
- **Version** nằm ở `info.version` trong `build/config.yml`; workflow bỏ qua nếu tag `v<version>` đã có, nên mỗi lần ra bản phải đổi version và **luôn hỏi người dùng**, không tự đặt:
  - Beta (PR `SP-NN/release` → `staging`, B6): `n.n.n-beta.<số sprint>`, `n.n.n` do người dùng chọn, số sprint không có số 0 đứng đầu (sprint-07 → `beta.7`), ví dụ `0.1.0-beta.16`. Commit cùng `SP-NN/sprint_docs`.
  - Stable (PR `staging` → `master`, B7): `n.n.n` không hậu tố, ví dụ `1.0.0`, `1.0.1`. Commit trên `release/v<version>` tách từ `origin/staging`, PR vào `staging`; người dùng merge xong mới tạo PR `staging` → `master`.
  - Version mới phải lớn hơn version hiện tại và chưa có tag (`git ls-remote --tags origin v<version>` rỗng).
- B7 (ra bản stable, khi người dùng yêu cầu): chạy `claude --agent orchestrator` rồi gõ `ra bản stable`; orchestrator hỏi version, sửa `build/config.yml`, gọi `git-flow` chế độ `stable` rồi `master`.
- **Plan tách theo branch** để mỗi agent chỉ đọc phần của mình:
  - `sprints/sprint-NN/plan.md` (chung, tối đa 12 KB): tóm tắt, câu hỏi/trả lời, quyết định và hợp đồng **dùng chung từ 2 branch trở lên**, bảng branch, rủi ro. Mẫu: `sprints/_template/plan.md`.
  - `sprints/sprint-NN/plan/<slug>.md` (một file cho mỗi branch, tối đa 25 KB): hiện trạng, quyết định, **hợp đồng giữa các lớp** (JSON Rust↔Go, API Go↔FE, message code, event, key i18n), task N/B/F từng bước, test, kịch bản hồi quy RG, bảng case verify, checklist verifier và review, tiêu chí xong. Mẫu: `sprints/_template/plan-branch.md`.
  - `sprints/sprint-NN/plan/history.md`: lịch sử thay đổi plan, chỉ để tra, không agent nào phải đọc.
  - Điều tra: `investigation.md` tối đa 30 KB; điều tra bổ sung ghi file riêng `investigation/bs-<n>.md`.
  - **Áp dụng từ sprint-22.** Sprint-21 trở về trước giữ cấu trúc cũ (hợp đồng ở `plan.md` §4, quyết định ở §3, lịch sử ở §10), không chuyển đổi.
  - Agent code và tester chỉ đọc mục "Hợp đồng giữa các lớp" và mục task của mình trong `plan/<slug>.md` (orchestrator đưa đường dẫn cùng mã task); đầu file trỏ tới `plan.md` mục 4 thì đọc thêm đúng mục con đó. `verifier`, `code-reviewer` đọc `plan/<slug>.md` của branch đang kiểm.
- **Review lại chỉ theo diff mới**: vòng 1 `code-reviewer` review toàn bộ diff của branch. Trước mỗi lần gọi `code-reviewer`, orchestrator lưu snapshot diff của branch (n = số vòng, gồm cả file mới chưa track, bỏ `sprints/` và `graphify-out/`) và ghi đường dẫn vào `checkpoint.md`:
  ```bash
  { git diff HEAD -- . ':(exclude)sprints' ':(exclude)graphify-out'; git ls-files -o --exclude-standard -- . ':(exclude)sprints' | while read -r f; do git diff --no-index -- /dev/null "$f"; done; } > sprints/sprint-NN/logs/<slug>/review-<n>.diff
  ```
  Từ vòng 2, reviewer chỉ kiểm: (a) từng mã phát hiện của vòng trước đã sửa đúng chưa, (b) phần đổi giữa hai snapshot (`git diff --no-index review-<n-1>.diff review-<n>.diff` hoặc so hunk), kèm nơi gọi của symbol vừa đổi; không review lại phần không đổi.
- **Checkpoint** (`sprints/sprint-NN/logs/checkpoint.md`, một file mỗi sprint, mẫu `sprints/_template/checkpoint.md`): trạng thái **hiện tại** của sprint (giai đoạn, bước đang chạy và bước tiếp theo, câu hỏi đang chờ, quyết định đã chốt, mỗi branch một dòng: bước đã đạt, mốc hash lớp, vòng review, log mới nhất, commit, PR, việc mở). Chạy lại hoặc làm nhiệm vụ con chỉ cần đọc file này và đúng log nó trỏ tới, không đi lại cả quy trình. `progress.md` chỉ còn nhật ký lịch sử, khi chạy lại không đọc.
- **Chạy lại theo lớp** (nhiệm vụ con: vòng sửa lỗi sau verifier/review, hoặc người dùng yêu cầu sửa nhỏ giữa branch):
  - Mỗi khi tester của một lớp PASS và khi verifier đạt, orchestrator tính **mốc hash** diff từng lớp và ghi vào cột "Mốc" của branch trong checkpoint:
    ```bash
    for l in "rust:rust" "go:internal models main.go go.mod go.sum" "fe:frontend"; do n=${l%%:*}; p=${l#*:}; printf '%s=' "$n"; { git diff HEAD -- $p; git ls-files -o --exclude-standard -- $p | while read -r f; do git diff --no-index -- /dev/null "$f"; done; } 2>/dev/null | git hash-object --stdin | cut -c1-12; done
    ```
  - Sau khi agent code sửa xong, tính lại và so với mốc: lớp có hash khác thì chạy lại tester của lớp đó; lớp giữ nguyên hash thì giữ trạng thái đạt, không gọi lại.
  - Phụ thuộc giữa lớp: Rust đổi mà `rust-native` báo hợp đồng "API cho Go" đổi thì chạy lại `go-backend` (cập nhật phía Go) và `go-tester`; Go đổi handler/model/event (bindings đổi, `frontend/bindings` không nằm trong hash) thì coi lớp `fe` đã đổi và chạy lại `react-tester`.
  - `verifier` và `code-reviewer` (vòng sau chỉ review diff mới) **luôn** chạy lại.
  - Yêu cầu mới của người dùng làm đổi hành vi: `planner` cập nhật đúng mục trong `plan/<slug>.md` trước (không lập lại plan), rồi giao agent code của lớp bị chạm và áp dụng các quy tắc trên.
- Yêu cầu lấy từ thư mục `sprints/sprint-NN/` (xem `sprints/README.md`), tạo bằng skill `/new-sprint <tên>`.
- Làm theo sprint: chạy `claude --agent orchestrator`. Orchestrator **không** phải agent mặc định.
- Sửa nhỏ: mở `claude` bình thường và gọi thẳng `rust-native`, `go-backend` hoặc `react-frontend`.
- Viết bù test cho code cũ: mở `claude` bình thường và gọi thẳng `react-tester` kèm thư mục cần test (ví dụ `dùng react-tester viết test cho frontend/src/pages/bucket`).
- Viết test case / lấy evidence (trong hay ngoài sprint): **chỉ khi người dùng yêu cầu**, gọi thẳng `qa-tester` kèm mô tả tính năng (hoặc sprint, branch) và thư mục ghi kết quả. Quy trình sprint không tự gọi `qa-tester`.
- Kiểm hồi quy backend sau khi sửa nhỏ: gọi thẳng `go-tester` kèm file/function Go đã sửa (test tạm, tự xoá sau khi chạy).
- Chỉ chạy song song agent code (kèm tester của nó) trong cùng một branch, theo nhóm song song đã ghi trong plan đã duyệt (điều kiện ở mục "Nhóm chạy" của `docs/conventions/planning.md`). Không chạy song song giữa các branch; `investigator`, `planner`, `e2e-writer`, `verifier`, `code-reviewer`, `qa-tester`, `git-flow` luôn chạy một mình.
- **Cập nhật graph**: trong sprint `investigator` chạy `graphify update .` ở đầu mỗi lần điều tra, `orchestrator` chạy sau khi review của branch đạt; ngoài sprint session chính chạy sau khi sửa code. Subagent khác không chạy, và không chạy hai lệnh cùng lúc (sẽ ghi đè nhau).
- Tạo PR cần `gh` CLI đã cài và đăng nhập (`gh auth login`) trên máy.
