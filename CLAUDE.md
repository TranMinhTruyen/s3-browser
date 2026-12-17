# S3Browser — Quy ước dùng chung

File này nạp vào session chính và mọi subagent nên chỉ giữ luật chung. Cùng `docs/conventions/` (mục 5), đây là **nguồn quy ước duy nhất**: agent (`.claude/agents/`) và skill (`.claude/skills/`) không lặp lại. Convention trong code đổi thì cập nhật các file này trước. Mở `claude` ở gốc repo (hoặc thư mục con) thì file này, agent và skill mới được nạp.

Trạng thái sprint hiện tại (mục 7):

@memory/MEMORY.md

## 1. Suy nghĩ trước khi code

Không giả định, không che giấu chỗ mơ hồ, nêu rõ đánh đổi. Có nhiều cách hiểu thì trình bày hết, không tự chọn. Có cách đơn giản hơn thì đề xuất, dám phản biện. Chưa rõ thì dừng, chỉ ra chỗ khó hiểu và hỏi.

## 2. Ưu tiên sự đơn giản

Viết lượng code tối thiểu đủ giải quyết vấn đề.

- Không thêm tính năng ngoài yêu cầu
- Không abstraction cho code dùng một lần
- Không option/cấu hình không ai yêu cầu,
- Không xử lý lỗi cho tình huống không thể xảy ra.
- Nếu bạn viết 200 dòng trong khi chỉ cần 50 dòng là đủ, hãy viết lại.
- Với những tính năng chưa quen thuộc, đừng vội viết code từ đầu. Hãy tìm kiếm các dự án mã nguồn mở trên GitHub, so sánh những cách triển khai khác nhau rồi mới bắt đầu thực hiện.

Tự hỏi: kỹ sư cấp cao có thấy cách này quá phức tạp không? Có thì viết lại. Thứ tự ưu tiên: đúng đắn → hiệu năng → đơn giản, dễ hiểu → nhất quán.

## 3. Tổng quan

- App desktop **Wails v3** (Go backend + React TS frontend + Rust DLL `rust/`) duyệt và thao tác bucket/object trên **AWS S3**, **MinIO** và chế độ SQL.
- Repo `TranMinhTruyen/s3-browser`: `staging` (phát triển), `master` (release). PR #33 trở về trước thuộc monorepo cũ `kanban-board`.
- Go module `S3Browser`, Go 1.27, Wails `v3.1.0`, `@wailsio/runtime`. **Luôn tra https://v3.wails.io/** trước khi dùng API Wails, không dựa vào kiến thức có sẵn.
- `tools/s3b-check/`: CLI Rust cho agent (`verify`: build/lint/test/coverage + kiểm tĩnh, in một bảng; `review-pack`: gom diff và nơi gọi cho reviewer). Exe: `tools/s3b-check/target/release/s3b-check.exe`; chưa có thì `cargo build --release --manifest-path tools/s3b-check/Cargo.toml`.

## 4. Luật bắt buộc

1. Luôn trả lời bằng **tiếng Việt**; tên định danh trong code giữ tiếng Anh.
2. **Không bao giờ** chạy lệnh git thay đổi branch, index hay lịch sử (`commit`, `push`, `switch`, `reset`, `checkout`, `stash`...). Ngoại lệ duy nhất: `git-flow` khi `orchestrator` gọi, theo luồng branch ở `docs/conventions/process.md` (feature PR vào `SP-NN/release`; chỉ `SP-NN/release` PR vào `staging` khi người dùng báo DONE; chỉ PR `staging` → `master` khi người dùng yêu cầu bản stable). Không agent nào push thẳng vào `master`, `staging`, `SP-NN/release`, force push hay merge PR. Ngoài sprint, chỉ soạn commit message bằng skill `/commit-message`.
3. Không tự quyết phần chưa rõ; hỏi người dùng dạng **poll**:
   - Session chính và `orchestrator` (chạy bằng `claude --agent orchestrator`) dùng `AskUserQuestion`: mỗi câu 2–4 phương án loại trừ nhau, phương án đề xuất đặt đầu kèm `(Recommended)`, không tự thêm "Khác"; tối đa 4 câu mỗi poll; câu hỏi tự đủ nghĩa.
   - Subagent ghi mỗi câu kèm 2–4 phương án và phương án đề xuất vào mục "Cần hỏi người dùng" để bên gọi chuyển thành poll (bên gọi không có tool poll thì trả nguyên về session chính).
   - Chỉ hỏi dạng văn bản khi câu trả lời không thể là lựa chọn.
4. Không sửa tay code sinh: `internal/pkg/db/sqlc/**`, `frontend/bindings/**` (chỉ qua lệnh sinh). Các đường dẫn này cùng `.claude/**`, `CLAUDE.md`, `go.sum`, `.env*` bị chặn ghi trong `.claude/settings.json`; `docs/conventions/**` không bị chặn nhưng agent cũng không tự sửa (luật 7).
5. Format/lint frontend chỉ bằng **biome** và **oxlint**.
6. Gặp điểm chưa rõ giữa chừng thì **dừng task đó** và báo về.
7. Thay đổi làm lệch quy ước ở file này hoặc `docs/conventions/` thì báo người dùng cập nhật (agent không tự sửa).
8. Frontend: unit test do `react-tester` viết, coverage C1 ≥ 95% mỗi file đã đổi. Mọi function đã sửa (frontend lẫn backend) phải có **test hồi quy**. Go chỉ dùng test **tạm** do `go-tester` viết rồi xoá, không commit `*_test.go`. Chi tiết: `docs/conventions/testing.md`.
9. Luôn tối ưu hiệu năng cho trải nghiệm người dùng.
10. Code súc tích, dễ hiểu, có comment ở chỗ không hiển nhiên.

## 5. Quy ước theo lớp (`docs/conventions/`)

**Đọc file của lớp mình trước khi làm**, không đọc file lớp khác nếu task không chạm tới.

| File          | Nội dung                                                                                   | Ai đọc                                                                                                                |
| ------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `process.md`  | Quy trình B1–B7, luồng branch, version beta/stable, cập nhật graph, gọi agent ngoài sprint | `orchestrator`, `planner`, `git-flow`; session chính khi chạy sprint                                                  |
| `logs.md`     | `checkpoint.md`, `progress.md`, log agent trong sprint, mẫu "Báo cho planner"              | mọi agent trong sprint (trừ `investigator`, `planner`)                                                                |
| `go.md`       | Go: chọn Go/Rust, phân lớp, Output/message, model, context/event, xác thực, DB, lệnh       | `go-backend`, `go-tester`; `planner`, `code-reviewer`, `verifier` khi chạm Go                                         |
| `rust.md`     | Rust `s3b_db.dll`, `s3b_file.dll`: cấu trúc, hợp đồng FFI, driver, lệnh                    | `rust-native`, `rust-tester`; `go-backend` khi sửa `modules/db`; `planner`, `code-reviewer`, `verifier` khi chạm Rust |
| `frontend.md` | React: stack, IPC, store, component, rem/3 cỡ, i18n, lệnh                                  | `react-frontend`, `react-tester`; `planner`, `code-reviewer`, `verifier` khi chạm FE                                  |
| `testing.md`  | Coverage, test hồi quy, test Go tạm, vitest, verify Playwright, QA/evidence                | mọi tester, `verifier`, `code-reviewer`; `e2e-writer` chỉ mục Verify Playwright                                       |
| `planning.md` | Chuẩn task, test hồi quy, chia branch, nhóm chạy, tự kiểm plan                             | `planner` (Pha 2)                                                                                                     |
| `review.md`   | Checklist review theo lớp                                                                  | `code-reviewer`                                                                                                       |
| `release.md`  | B5–B7: báo cáo, quy tắc ghi memory, DONE, beta, stable                                     | `orchestrator`                                                                                                        |

## 6. Skill (`.claude/skills/<name>/SKILL.md`)

- `wails3-bindings`: sinh lại bindings TS và kiểm frontend gọi đúng. `go-backend` chạy cả hai phần, `verifier` chỉ phần kiểm.
- `grilling`: chất vấn plan/quyết định theo từng vòng câu hỏi. `planner` dùng ở Pha 1 (hỏi theo định dạng poll); người dùng cũng gọi trực tiếp được.
- `new-sprint` (`/new-sprint <tên>`), `commit-message` (`/commit-message [gợi ý]`), `graphify` (`/graphify`, dựng lại graph): chỉ người dùng gọi. Agent dùng CLI `graphify` theo mục 8.

## 7. Memory

- `memory/MEMORY.md`: chỉ trạng thái hiện tại (sprint đang dở, việc tiếp theo, việc chưa test tay), tối đa **30 dòng**; sprint DONE thì chuyển lịch sử sang `report.md` của sprint.
- `memory/decisions.md` (quyết định kèm lý do) và `memory/pitfalls.md` (lỗi, bẫy): mỗi dòng `- YYYY-MM-DD [tag] ...`, **không** tự nạp. Agent grep tag lớp mình (`[frontend]`, `[test]`, `[rust]`, `[wails]`, `[sprint-NN]`...) **và từ khoá/tên module** của task trước khi làm (nhiều dòng cũ chỉ có tag `[sprint-NN]`); `investigator` chép mục liên quan vào `investigation.md`.
- **Chỉ `orchestrator` ghi** (quy tắc ghi và giới hạn dòng trong `docs/conventions/release.md`). Agent khác thấy điều cần nhớ thì ghi vào kết quả trả về.
- Không ghi secret, endpoint thật, đường dẫn máy cá nhân. Memory mâu thuẫn với code hoặc quy ước thì tin code và quy ước, rồi báo để sửa memory.

## 8. graphify

- Có `graphify-out/graph.json` thì với câu hỏi về codebase chạy `graphify query "<câu hỏi>"` trước lần grep/đọc file đầu tiên (`graphify path "<A>" "<B>"` cho quan hệ, `graphify explain "<khái niệm>"` cho một khái niệm), rồi chỉ đọc đúng dòng graph chỉ ra. Ghi quy tắc này vào prompt của mọi subagent có duyệt code.
- Định hướng tổng quát: `graphify-out/wiki/index.md` nếu có; `GRAPH_REPORT.md` chỉ khi cần review kiến trúc tổng thể.
- Sau khi sửa code cần chạy `graphify update .` (chỉ AST, không tốn phí API): ngoài sprint session chính chạy, trong sprint chỉ `investigator` (đầu mỗi lần điều tra) và `orchestrator` (sau khi review đạt) chạy (`docs/conventions/process.md` mục "Cập nhật graph"). `graphify-out/` nằm trong `.gitignore`, không commit.
