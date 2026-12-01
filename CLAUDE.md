# S3Browser — Quy ước dùng chung

File này được Claude Code tự động load cho session chính và mọi subagent, nên chỉ giữ luật chung. Quy ước từng lớp nằm ở `docs/conventions/*.md` (mục 5). File này cùng `docs/conventions/` là **nguồn quy ước duy nhất**: các file agent trong `.claude/agents/` và skill trong `.claude/skills/` không lặp lại nội dung ở đây. Khi convention trong code thay đổi, cập nhật các file này trước.

> Mở `claude` ở thư mục gốc repo (hoặc thư mục con) thì file này, các agent và skill mới được load.

Trạng thái sprint giữa các session được import từ file dưới đây; quyết định và lỗi/bẫy nằm ở file riêng, đọc khi cần (quy tắc ở mục **7. Memory**):

@memory/MEMORY.md

## 1. Suy nghĩ trước khi code

**Đừng đưa ra các giả định. Đừng che giấu sự mơ hồ. Hãy làm rõ các đánh đổi.**
Trước khi bắt tay vào triển khai:

- Nêu rõ các giả định của bạn. Nếu không chắc chắn, hãy đặt câu hỏi.
- Nếu có nhiều cách hiểu khác nhau, hãy trình bày tất cả – đừng tự ý chọn một cách mà không trao đổi.
- Nếu có giải pháp đơn giản hơn, hãy đề xuất. Đừng ngần ngại phản biện khi cần thiết.
- Nếu có điều gì đó chưa rõ ràng, hãy dừng lại. Chỉ ra điểm gây khó hiểu và đặt câu hỏi.

## 2. Ưu tiên sự đơn giản

**Viết lượng code tối thiểu đủ để giải quyết vấn đề. Không thêm thắt những thứ mang tính dự đoán tương lai.**

- Không thêm tính năng ngoài phạm vi yêu cầu.
- Không tạo các lớp trừu tượng (abstraction) cho những đoạn code chỉ dùng một lần.
- Không thêm các tùy chọn "linh hoạt" hay "cấu hình" khi không được yêu cầu.
- Không viết code xử lý lỗi cho những tình huống không bao giờ xảy ra.
- Nếu bạn viết 200 dòng code trong khi chỉ cần 50 dòng là đủ, hãy viết lại.

Hãy tự hỏi: "Liệu một kỹ sư cấp cao có cho rằng cách làm này quá phức tạp không?" Nếu có, hãy đơn giản hóa nó.

## 3. Tổng quan

- App desktop viết bằng **Wails v3** (Go backend + React TS frontend) để duyệt và thao tác bucket/object trên **AWS S3** và **MinIO**.
- Repo: `TranMinhTruyen/s3-browser`, nhánh `staging` (phát triển) và `master` (release). Tách từ monorepo `TranMinhTruyen/kanban-board` (thư mục `App/S3Browser`) ngày 2026-11-03; số PR từ #33 trở về trước thuộc repo cũ.
- Go module tên `S3Browser`, Go 1.27. Wails `v3.1.0`, `@wailsio/runtime`.
- **Wails v3 đã stable**: luôn tra cứu https://v3.wails.io/ trước khi dùng API Wails, không dựa vào kiến thức có sẵn.

## 4. Luật bắt buộc

1. Luôn trả lời bằng **tiếng Việt**; giữ nguyên tên định danh trong code bằng tiếng Anh.
2. **Không bao giờ** chạy `git commit`, `git push`, `git switch`, `git reset`, `git checkout`, `git stash` hay lệnh nào thay đổi branch hoặc lịch sử git. **Ngoại lệ duy nhất**: agent `git-flow`, khi được `orchestrator` gọi trong quy trình sprint, được tạo `SP-NN/release` từ `origin/staging` khi bắt đầu sprint, tách feature `SP-NN/<slug>` từ `origin/SP-NN/release`, commit, rồi tự push feature và tạo PR vào `SP-NN/release`. Feature **không bao giờ** PR vào `staging`; chỉ `SP-NN/release` được PR vào `staging`, và chỉ khi người dùng báo sprint DONE và đồng ý. `master` là branch release: không agent nào được commit hay push vào `master`; code lên `master` chỉ qua PR `staging` → `master` do `git-flow` tạo (chế độ `master`) khi người dùng yêu cầu ra bản stable, người dùng tự merge. Trước đó `git-flow` (chế độ `stable`) được tạo `release/v<version>` từ `origin/staging` chỉ để đổi version và PR vào `staging`. Không agent nào được push thẳng vào `staging` hay `SP-NN/release`, force push hay merge PR. Ngoài quy trình sprint, khi được yêu cầu chỉ soạn commit message cho các thay đổi đã stage (`git diff --cached`) bằng skill `/commit-message`.
3. Không tự ý quyết định phần yêu cầu chưa rõ: ghi lại thành câu hỏi và chờ người dùng trả lời. Câu hỏi cho người dùng luôn ở dạng **poll** để người dùng chỉ cần chọn:
   - Session chính và `orchestrator` (khi chạy bằng `claude --agent orchestrator`) hỏi bằng tool `AskUserQuestion`: mỗi câu 2–4 phương án loại trừ nhau, phương án đề xuất đặt đầu và thêm `(Recommended)`, không tự thêm phương án "Khác" (tool đã có sẵn ô Other). Mỗi poll tối đa 4 câu, nhiều hơn thì chia nhiều poll liên tiếp; câu hỏi phải tự đủ nghĩa vì người dùng có thể chỉ thấy hộp poll.
   - Subagent không có tool poll: mục "Cần hỏi người dùng" hay "Câu hỏi chưa rõ" ghi mỗi câu kèm 2–4 phương án và phương án đề xuất, để bên gọi chuyển thành poll. Bên gọi cũng không có tool poll (ví dụ orchestrator chạy làm subagent) thì trả nguyên câu hỏi và phương án về cho session chính.
   - Chỉ hỏi dạng văn bản khi câu trả lời không thể là lựa chọn (ví dụ tên tự do, đoạn nội dung).
4. Không sửa tay code sinh tự động: `internal/pkg/db/sqlc/**`, `frontend/bindings/**`. Các đường dẫn này, cùng `.claude/**`, `CLAUDE.md`, `docs/conventions/**`, `go.sum`, `.env*`, bị chặn ghi trong `.claude/settings.json`; chỉ được thay đổi qua lệnh sinh code tương ứng hoặc do người dùng tự sửa.
5. Chỉ format/lint frontend bằng **biome** và **oxlint**, không dùng prettier/eslint.
6. Gặp điểm chưa rõ giữa chừng thì **dừng task đó** và báo về, không tự đoán.
7. Nếu thay đổi làm lệch quy ước trong file này hoặc `docs/conventions/`, báo cho người dùng để cập nhật (agent không tự sửa các file này).
8. Luôn viết unit test cho frontend, yêu cầu coverage C1 ≥ 95% cho mỗi file đã đổi (xem `docs/conventions/testing.md`). Test do `react-tester` viết. Mọi function đã sửa, ở cả frontend lẫn backend, phải được **test hồi quy** để chắc không làm hỏng hành vi cũ hay sinh bug mới. Backend Go dùng unit test **tạm** do `go-tester` viết: chạy xong thì xoá, không bao giờ commit file `*_test.go`.
9. Luôn cố gắng tối ưu hiệu năng để tăng trải nghiệm người dùng.
10. Code đơn giản, súc tích, dễ hiểu đừng quá dài dòng có comment cho code rõ ràng để dễ maintain sau này.

## 5. Quy ước theo lớp (`docs/conventions/`)

File này chỉ giữ luật chung. Quy ước chi tiết tách theo lớp để mỗi agent chỉ nạp phần mình cần (tiết kiệm token): **đọc file của lớp mình trước khi làm**, không đọc file lớp khác nếu task không chạm tới.

| File | Nội dung | Ai đọc |
| --- | --- | --- |
| `docs/conventions/process.md` | Quy trình B1–B7, version beta/stable, cách gọi agent ngoài sprint | `orchestrator`, `planner`, `git-flow`; session chính khi chạy sprint |
| `docs/conventions/logs.md` | Checkpoint `checkpoint.md`, nhật ký `progress.md` và log của agent trong sprint | mọi agent chạy trong sprint (trừ `investigator`, `planner`) |
| `docs/conventions/go.md` | Backend Go: chọn Go/Rust, phân lớp, Output/message, model, context/event, xác thực, DB, lệnh | `go-backend`, `go-tester`; `planner`, `code-reviewer`, `verifier` khi chạm Go |
| `docs/conventions/rust.md` | Rust native `s3b_db.dll`: cấu trúc, hợp đồng FFI, driver, lệnh | `rust-native`, `rust-tester`; `go-backend` khi sửa `modules/db`; `planner`, `code-reviewer`, `verifier` khi chạm Rust |
| `docs/conventions/frontend.md` | React: stack, IPC, store, component, rem/3 cỡ, i18n, lệnh | `react-frontend`, `react-tester`; `planner`, `code-reviewer`, `verifier` khi chạm FE |
| `docs/conventions/testing.md` | Ngưỡng coverage, test hồi quy, test Go tạm, vitest, QA/evidence | mọi tester, `verifier`, `code-reviewer`, `planner` |

Khi convention trong code thay đổi, cập nhật file lớp tương ứng (agent không tự sửa, báo người dùng theo luật 7).

## 6. Skill

Skill nằm trong `.claude/skills/<name>/SKILL.md` (bị chặn ghi, chỉ người dùng sửa).

| Skill             | Ai gọi                                                                                            | Việc làm                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `wails3-bindings` | Agent tự gọi. `go-backend` chạy cả phần sinh lẫn phần kiểm tra; `verifier` chỉ chạy phần kiểm tra | Sinh lại bindings TS, liệt kê binding thay đổi, tìm chỗ frontend import/gọi sai, chạy `tsc --noEmit` |
| `new-sprint`      | Chỉ người dùng: `/new-sprint <tên>`                                                               | Tạo `sprints/sprint-NN/requirement.md` từ `_template` với số NN kế tiếp                              |
| `commit-message`  | Chỉ người dùng: `/commit-message [gợi ý]`                                                         | Soạn message tiếng Anh theo Conventional Commits từ `git diff --cached`, không commit/push           |

## 7. Memory

- Memory lưu những gì session sau cần biết mà không suy ra được từ code, chia 3 file:
  - `memory/MEMORY.md`: trạng thái hiện tại (sprint đang dở, việc tiếp theo, việc chưa test tay). Import ở đầu `CLAUDE.md` nên mọi session và subagent đều tự đọc; giữ ngắn (tối đa **60 dòng**).
  - `memory/decisions.md`: quyết định đã chốt kèm lý do, mỗi dòng `- YYYY-MM-DD [tag] ...`.
  - `memory/pitfalls.md`: lỗi và bẫy đã gặp, cùng định dạng.
  - Hai file sau **không** tự nạp. `investigator` grep theo tag/từ khoá của yêu cầu và chép mục liên quan vào `investigation.md`; agent code và tester grep tag lớp mình (`[frontend]`, `[test]`, `[rust]`, `[sprint-NN]`, `[wails]`...) trước khi làm; `planner`, `orchestrator` đọc khi cần.
- **Chỉ `orchestrator` ghi**, ở B5 của mỗi sprint (và khi sprint dừng giữa chừng), commit trên branch `SP-NN/sprint_docs` khi sprint DONE. Agent khác và session thường chỉ đọc; thấy điều cần nhớ thì ghi vào kết quả trả về để orchestrator đưa vào memory.
- `decisions.md` và `pitfalls.md` mỗi file tối đa **150 dòng**. Vượt thì gộp các mục cũ nhất thành dòng ngắn ở mục "Tóm tắt cũ" cuối file đó cho tới khi còn khoảng 130 dòng. `MEMORY.md` vượt 60 dòng thì chuyển phần đã xong sang `report.md` của sprint hoặc xoá. Quyết định bị thay thế thì xoá dòng cũ, ghi dòng mới.
- Không ghi secret, access key, endpoint thật hay đường dẫn máy cá nhân. Không chép lại nội dung đã có trong `CLAUDE.md` hay `report.md`.
- Memory có thể lỗi thời: khi mâu thuẫn với code, `CLAUDE.md` hoặc `docs/conventions/` thì tin code và quy ước, rồi báo để sửa memory.

## 8. graphify

Project có knowledge graph ở `graphify-out/`, gồm các node trung tâm (god node), cấu trúc cụm (community) và quan hệ giữa các file.

Quy tắc:

- Khi đã có `graphify-out/graph.json`: với câu hỏi về codebase, chạy `graphify query "<câu hỏi>"` trước lần grep, tìm kiếm hay đọc file nguồn đầu tiên, và ghi quy tắc này vào prompt của mọi subagent có duyệt code. Chỉ đọc file gốc ở những dòng mà graph hoặc lần đọc trước đã chỉ ra. Dùng `graphify path "<A>" "<B>"` để xem quan hệ giữa hai thành phần và `graphify explain "<khái niệm>"` cho một khái niệm cụ thể. Các lệnh này trả về subgraph thu hẹp, thường nhỏ hơn nhiều so với `GRAPH_REPORT.md` hay output grep thô.
- Nếu có `graphify-out/wiki/index.md` thì dùng nó để định hướng tổng quát thay vì duyệt source thô.
- Chỉ đọc `graphify-out/GRAPH_REPORT.md` khi cần review kiến trúc tổng thể hoặc khi query/path/explain không cho đủ ngữ cảnh.
- Sau khi sửa code, chạy `graphify update .` để graph luôn mới (chỉ phân tích AST, không tốn phí API).
- `graphify-out/graph.json` đã commit bị ghi lại toàn bộ mỗi lần build, nên diff lớn ở file này trong PR là bình thường. Không coi đó là thay đổi thừa, không đề xuất bỏ bước build lại graph hay hook của nó.
