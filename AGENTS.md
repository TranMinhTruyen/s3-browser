# Hướng dẫn Codex cho repository

`CLAUDE.md` là nguồn hướng dẫn chuẩn cho kiến trúc, quy ước lập trình, kiểm thử, quy trình sprint, phạm vi thao tác Git và quy tắc ghi nhớ của repository. Hãy đọc file này trước khi sửa đổi hoặc rà soát mã nguồn. Nếu công việc phụ thuộc vào quyết định hoặc trạng thái của sprint trước, hãy tham khảo `memory/MEMORY.md`.

Skill của Codex nằm trong `.agents/skills/`; skill của Claude nằm trong `.claude/skills/`. Hai bộ được duy trì riêng vì có thể dùng công cụ, metadata và quy trình đặc thù của từng môi trường. Khi sửa skill, hãy cập nhật bộ tương ứng; không đồng bộ hoặc ghi đè nội dung giữa hai thư mục.

Các custom agent của Codex trong dự án nằm trong `.codex/agents/`; định nghĩa agent của Claude nằm trong `.claude/agents/`. Đây là các file riêng theo từng môi trường. File TOML của custom agent Codex chỉ cung cấp hướng dẫn, không tạo sandbox công cụ hay quyền riêng.

## Điều phối sprint trong Codex

Khi người dùng yêu cầu chạy sprint, phiên chính đảm nhiệm vai trò `orchestrator`. Đọc và áp dụng `developer_instructions` trong `.codex/agents/orchestrator.toml`, kể cả khi phiên chính chưa được chọn làm custom agent. Nếu đã ở vai trò này thì không gọi thêm orchestrator.

| Yêu cầu | Điểm bắt đầu |
| --- | --- |
| `làm sprint-NN` | Đọc memory và kiểm tra checkpoint. Sprint mới bắt đầu B1, chờ duyệt plan ở B3 trước khi triển khai. |
| `tiếp tục sprint-NN` | Khôi phục từ checkpoint và progress theo hướng dẫn của orchestrator. Giữ các quyết định đã chốt và bước đã đạt còn hợp lệ. |
| `sprint-NN DONE` | Vào B6 theo `docs/conventions/release.md`. |
| `ra bản stable` | Vào B7 theo `docs/conventions/release.md`. |

Trong các luồng này, gọi các subagent chuyên trách theo bước của orchestrator. Chỉ chạy song song trong nhóm của plan đã duyệt. Nếu vai trò chưa được nạp, dùng agent thông thường với hướng dẫn từ file TOML tương ứng và cùng giới hạn file. Nếu không thể giao việc, báo rõ bước bị chặn. Chỉ gọi `qa-tester` khi người dùng yêu cầu. Ngoài sprint, dùng hướng dẫn gọi riêng trong `docs/conventions/agents.md`.

Đọc các quy ước dùng chung theo bảng phân vai trong `docs/conventions/agents.md`. Trong Codex, áp dụng các file đó với công cụ và quy định riêng ghi trong `.codex/agents/`.

## Gọi skill

- Người dùng gọi `$new-sprint <tên>`, `$commit-message [gợi ý]` hoặc `$graphify [đối số]`. Nếu nhận được dạng văn bản `/tên-skill` từ quy trình Claude, đọc skill cùng tên trong `.agents/skills/` và giữ nguyên đối số. Tạo sprint chỉ tạo requirement, không bắt đầu triển khai.
- Lệnh CLI `graphify query`, `path`, `explain` và `update` vẫn theo mục 6 của `CLAUDE.md`, độc lập với việc gọi skill dựng graph.
- Planner dùng `grilling` ở Pha 1. Với `wails3-bindings`, go-backend chạy A rồi B, verifier chỉ chạy B. Dùng `design` khi yêu cầu phù hợp với phong cách trang sản phẩm trong skill.

## Quyền Git và GitHub trong Codex

Áp dụng luật 2 mục 4 của `CLAUDE.md`, `docs/conventions/process.md` và `docs/conventions/release.md`. Chỉ `git-flow` do `orchestrator` gọi đúng bước được fetch, tạo branch, stage, commit, push và tạo PR bằng Git và GitHub CLI cho `TranMinhTruyen/s3-browser`. Nếu thiếu vai trò này, dừng bước ghi Git và báo người dùng, không thay bằng agent thường. Các giới hạn chi tiết nằm trong `.codex/agents/git-flow.toml`.

- Sau khi duyệt plan, tạo hoặc dùng lại `SP-NN/release` từ `origin/staging`. Mỗi feature tách từ `origin/SP-NN/release`. Khi verify và review đạt, gọi `git-flow` chế độ `ship` với `pr: ready` để tự commit, push và tạo PR vào `SP-NN/release` mà không hỏi lại. Khi chưa đạt, theo lựa chọn của người dùng ở bước 5c.
- Sau DONE và đồng ý rõ ràng của người dùng, thực hiện B6 với PR `SP-NN/sprint_docs` vào `SP-NN/release` rồi PR `SP-NN/release` vào `staging`. B7 chỉ khi người dùng yêu cầu stable và chọn version. Tạo PR `release/vX.Y.Z` vào `staging`, sau khi người dùng xác nhận đã merge mới tạo PR `staging` vào `master`.
- Chỉ push `SP-NN/release` một lần để tạo base từ staging. Cấm commit trực tiếp lên release, staging hoặc master, push vào staging hoặc master, force push, xoá branch, bỏ qua hook và tự merge. Người dùng tự merge mọi PR.
- Ngoài `git-flow`, chỉ dùng Git đọc local. Orchestrator được đọc PR, release và refs qua `gh pr list/view`, `gh release list`, `git ls-remote` theo quy trình. Planner được kiểm tra tên branch qua `git ls-remote --heads origin`. Ngoài sprint chỉ soạn message khi được yêu cầu. Không pull, clone, đổi remote hoặc truy cập repo qua GitHub app hay MCP.
- Các quy tắc tiền tố trong `.codex/rules/default.rules` áp dụng cho cả dự án khi được nạp. Agent phải tự kiểm tra vai trò, branch, file, trạng thái phê duyệt và đích PR trước mỗi thao tác. Giữ giới hạn sandbox và mạng mặc định trong `.codex/config.toml`. Khi bị chặn, báo rõ bước và lỗi, không tìm cách bỏ qua.
