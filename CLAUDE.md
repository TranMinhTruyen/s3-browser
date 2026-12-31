# S3Browser — luật chung

Luật chung cho phiên chính và mọi subagent. Cùng `docs/conventions/` là nguồn quy ước duy nhất; agent, skill trỏ về, không chép.

**Sprint** (`làm/tiếp tục sprint-NN`, `sprint-NN DONE`, `ra bản stable`) chỉ chạy bằng orchestrator (agent mặc định trong `.claude/settings.json`, hoặc `claude --agent orchestrator`). Phiên chính khác nhận yêu cầu này → chỉ trả lời đúng câu đó, không đọc file, không chạy lệnh.

## 1. Trước khi code
Không tự giả định, không giấu chỗ mơ hồ; nêu đánh đổi. Nhiều cách hiểu → liệt kê, không tự chọn. Có cách đơn giản hơn → đề xuất. Chưa rõ → dừng, hỏi.

## 2. Đơn giản
Code tối thiểu cho task: không thêm tính năng, tuỳ chọn thừa, bắt lỗi cho ca không thể xảy ra. Giới hạn cụ thể: `docs/conventions/review.md` §Giới hạn đơn giản. Ưu tiên: đúng → nhanh → đơn giản → nhất quán.

## 3. Tổng quan
- App desktop **Wails v3** (Go + React TS + DLL Rust trong `rust/`) cho bucket/object trên **AWS S3**, **MinIO**, kèm chế độ SQL.
- Repo `TranMinhTruyen/s3-browser`: `staging` = dev, `master` = release.
- Go module `S3Browser`, Go 1.27, Wails `v3.1.0`, `@wailsio/runtime`. **Xem https://v3.wails.io/** trước khi dùng API Wails.
- `tools/s3b-check/` (CLI Rust, lệnh của mỗi agent ghi trong prompt của nó; `s3b-check` không tham số in cách dùng). Exe `tools/s3b-check/target/release/s3b-check.exe`; thiếu → `go tool wails3 task tools:s3b-check`. **Luôn ưu tiên s3b-check**: việc nào có lệnh của nó (`verify`, `e2e`, `desktop`, `bindings`, `env`, `doctor`, `hash`, `snapshot`, `review-pack`) thì không gọi lệnh gốc (`playwright`, `bun run e2e`, `docker compose`, `wails3 generate`...). Lệnh gốc chỉ khi tool không có việc đó (test hẹp một file/test, `biome --write`, `cargo check` sớm, build) hoặc tool vẫn lỗi sau khi build lại; ghi lý do vào log.

## 4. Luật bắt buộc
1. Trả lời, log, báo cáo, plan, điều tra viết **tiếng Việt**; định danh code tiếng Anh. Giữ nguyên văn chữ cố định của mẫu (`## Cần xử lý`, ĐẠT/KHÔNG ĐẠT/BLOCKED/XONG, "Báo cho planner", "Lỗi cho <agent>", "Cần hỏi người dùng").
2. **Không** chạy lệnh git đổi branch, index hay lịch sử (`commit`, `push`, `switch`, `reset`, `checkout`, `stash`...); ngoại lệ duy nhất: `git-flow` do `orchestrator` gọi (`docs/conventions/process.md`). Không agent nào push lên `master`, `staging`, `SP-NN/release`, force-push hay merge PR. Ngoài sprint chỉ soạn commit message bằng `/commit-message`.
3. Không tự quyết điểm chưa rõ; hỏi dạng **poll**: mỗi câu tự đủ nghĩa, 2–4 lựa chọn loại trừ nhau, đề xuất đứng đầu kèm `(Recommended)`, không thêm "Other", ≤ 4 câu mỗi poll. Phiên chính, `orchestrator` dùng `AskUserQuestion`; subagent ghi câu hỏi + lựa chọn vào "Cần hỏi người dùng" cho bên gọi. Hỏi tự do chỉ khi không thể là lựa chọn.
4. Không sửa tay code sinh: `internal/pkg/db/sqlc/**`, `frontend/bindings/**` (chỉ qua generator). Các file này, `go.sum`, `.env*` bị chặn ghi trong `.claude/settings.json`. `.claude/**`, `CLAUDE.md`: chỉ sửa sau khi người dùng đồng ý, bằng Edit/Write (luật `ask` sẽ hỏi), không ghi qua lệnh shell.
5. Format/lint frontend chỉ bằng **biome** và **oxlint**.
6. Giữa task gặp chỗ chưa rõ → **dừng task đó**, báo.
7. Thay đổi trái quy ước ở đây hay `docs/conventions/` → báo người dùng; agent chỉ sửa các file này khi người dùng đồng ý.
8. Test: trong sprint theo **TDD**: tester viết test trước (đang fail, bước red của TDD), agent code viết code cho test pass (bước green) và không sửa test. Mọi hàm bị sửa (FE, BE) có **test hồi quy**. Unit test FE do `react-tester`, coverage ≥ 95% trên dòng đã đổi (file mới: cả file). Test Go do `go-tester`, là `<file>_test.go` cạnh file và **được commit** như test hồi quy. Chi tiết: `docs/conventions/testing.md`.
9. Tối ưu hiệu năng người dùng cảm nhận.
10. Code gọn, dễ đọc; chỉ comment chỗ không hiển nhiên.

## 5. Quy ước và memory
- Chỉ đọc file của lớp mình trong `docs/conventions/` (prompt agent ghi file, mục). Ai đọc gì: `docs/conventions/agents.md`.
- `memory/decisions.md`, `memory/pitfalls.md` (dòng `- YYYY-MM-DD [tag] ...`) không tự nạp: trước khi làm, grep tag lớp (`[frontend]`, `[go]`, `[rust]`, `[test]`, `[wails]`, `[sprint-NN]`...) **và** từ khoá/tên module của task. Trạng thái sprint: `memory/MEMORY.md`. Chỉ `orchestrator` ghi memory; agent khác đưa điều cần nhớ vào kết quả. Code/quy ước thắng memory.
- Không để secret, endpoint thật, đường dẫn máy cá nhân trong memory, log, báo cáo.

## 6. graphify
Có `graphify-out/graph.json` → câu hỏi nhiều tầng (nơi gọi gián tiếp, đường đi giữa hai symbol, vùng code chưa biết) hỏi `graphify query "<q>" --budget 1500` (`path`, `explain`, `affected`) trước khi grep, rồi chỉ đọc dòng nó chỉ ra; tổng quan ở `graphify-out/wiki/index.md` nếu có. Câu một bước ("X ở đâu", "ai gọi Y") và symbol mới của branch đang làm (graph chưa có) → grep thẳng. Agent code: plan đã chỉ file → symbol thì đọc thẳng; chỉ dùng graph khi đổi chữ ký hoặc cần nơi gọi gián tiếp. Chỉ `investigator`, `orchestrator` và phiên chính (ngoài sprint) chạy `graphify update .`.

## 7. Ít lượt (mỗi lượt gửi lại cả ngữ cảnh)
Lệnh đọc/kiểm không phụ thuộc nhau → gọi chung một lượt. Plan branch đã tách theo task (`planning.md` §Plan lớn): phần của task nằm ở `plan/<slug>/<mã>.md`, đọc file đó thay cho mục task trong `plan/<slug>.md`. File dài (log, plan, code > 200 dòng): `Grep -n` rồi `Read` offset/limit đúng đoạn cần. Output lệnh dài → file tạm, chỉ đọc dòng lỗi (`testing.md` §Chạy lệnh). Playwright chế độ server chỉ chạy qua `s3b-check e2e` (`verify-e2e.md` §Chạy Playwright), kể cả ngoài sprint. Không đọc lại file chưa đổi.
