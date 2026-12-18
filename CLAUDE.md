# S3Browser — luật chung

Nạp vào phiên chính và mọi subagent: chỉ chứa luật chung. Cùng `docs/conventions/` là nguồn quy ước duy nhất; agent, skill trỏ về, không chép. Đổi quy ước code → sửa các file này trước.

## 1. Trước khi code
Không tự giả định, không giấu chỗ mơ hồ; nêu đánh đổi. Nhiều cách hiểu → liệt kê, không tự chọn. Có cách đơn giản hơn → đề xuất. Chưa rõ → dừng, hỏi.

## 2. Đơn giản
Code tối thiểu cho task: không thêm tính năng, không trừu tượng cho code dùng một lần, không tuỳ chọn thừa, không bắt lỗi cho ca không thể xảy ra. 200 dòng mà 50 đủ → viết lại. Ưu tiên: đúng → nhanh → đơn giản → nhất quán.

## 3. Tổng quan
- App desktop **Wails v3** (Go + React TS + DLL Rust trong `rust/`) cho bucket/object trên **AWS S3**, **MinIO**, kèm chế độ SQL.
- Repo `TranMinhTruyen/s3-browser`: `staging` = dev, `master` = release. PR #33 trở về trước thuộc monorepo cũ `kanban-board`.
- Go module `S3Browser`, Go 1.27, Wails `v3.1.0`, `@wailsio/runtime`. **Xem https://v3.wails.io/** trước khi dùng API Wails.
- `tools/s3b-check/` (CLI Rust): `verify` (build/lint/test/coverage + kiểm tĩnh, in một bảng), `review-pack` (diff + chỗ gọi cho reviewer). Exe `tools/s3b-check/target/release/s3b-check.exe`; thiếu → `cargo build --release --manifest-path tools/s3b-check/Cargo.toml`.

## 4. Luật bắt buộc
1. Trả lời, log, báo cáo, plan, điều tra viết **tiếng Việt**; định danh code tiếng Anh. Giữ nguyên văn chữ cố định của mẫu (`## Cần xử lý`, ĐẠT/KHÔNG ĐẠT/BLOCKED/XONG, "Báo cho planner", "Lỗi cho <agent>", "Cần hỏi người dùng").
2. **Không** chạy lệnh git đổi branch, index hay lịch sử (`commit`, `push`, `switch`, `reset`, `checkout`, `stash`...); ngoại lệ duy nhất: `git-flow` do `orchestrator` gọi (`docs/conventions/process.md`). Không agent nào push lên `master`, `staging`, `SP-NN/release`, force-push hay merge PR. Ngoài sprint chỉ soạn commit message bằng `/commit-message`.
3. Không tự quyết điểm chưa rõ; hỏi dạng **poll**: mỗi câu tự đủ nghĩa, 2–4 lựa chọn loại trừ nhau, đề xuất đứng đầu kèm `(Recommended)`, không thêm "Other", ≤ 4 câu mỗi poll. Phiên chính, `orchestrator` dùng `AskUserQuestion`; subagent ghi câu hỏi + lựa chọn vào "Cần hỏi người dùng" cho bên gọi. Hỏi tự do chỉ khi không thể là lựa chọn.
4. Không sửa tay code sinh: `internal/pkg/db/sqlc/**`, `frontend/bindings/**` (chỉ qua generator). Các file này, `.claude/**`, `CLAUDE.md`, `go.sum`, `.env*` bị chặn ghi trong `.claude/settings.json`.
5. Format/lint frontend chỉ bằng **biome** và **oxlint**.
6. Giữa task gặp chỗ chưa rõ → **dừng task đó**, báo.
7. Thay đổi trái quy ước ở đây hay `docs/conventions/` → báo người dùng cập nhật; agent không sửa các file này.
8. Test: trong sprint theo **TDD**: tester viết test trước (đỏ), agent code làm cho pass và không sửa test. Mọi hàm bị sửa (FE, BE) có **test hồi quy**. Unit test FE do `react-tester`, coverage ≥ 95% trên dòng đã đổi (file mới: cả file). Test Go do `go-tester`, là `<file>_test.go` cạnh file và **được commit** như test hồi quy. Chi tiết: `docs/conventions/testing.md`.
9. Tối ưu hiệu năng người dùng cảm nhận.
10. Code gọn, dễ đọc; chỉ comment chỗ không hiển nhiên.

## 5. Quy ước và memory
- Chỉ đọc file của lớp mình trong `docs/conventions/` (prompt agent ghi file, mục). Ai đọc gì: `docs/conventions/agents.md`.
- `memory/decisions.md`, `memory/pitfalls.md` (dòng `- YYYY-MM-DD [tag] ...`) không tự nạp: trước khi làm, grep tag lớp (`[frontend]`, `[go]`, `[rust]`, `[test]`, `[wails]`, `[sprint-NN]`...) **và** từ khoá/tên module của task. Trạng thái sprint: `memory/MEMORY.md`. Chỉ `orchestrator` ghi memory; agent khác đưa điều cần nhớ vào kết quả. Code/quy ước thắng memory.
- Không để secret, endpoint thật, đường dẫn máy cá nhân trong memory, log, báo cáo.

## 6. graphify
Có `graphify-out/graph.json` → hỏi về codebase bằng `graphify query "<q>"` (`graphify path "<A>" "<B>"`, `graphify explain "<x>"`) trước lần grep/read đầu, rồi chỉ đọc dòng nó chỉ ra. Tổng quan: `graphify-out/wiki/index.md` nếu có. Chỉ `investigator`, `orchestrator` và phiên chính (ngoài sprint) chạy `graphify update .`.
