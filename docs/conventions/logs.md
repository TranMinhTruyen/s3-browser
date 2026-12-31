# Log agent (sprint)

Mục đích: orchestrator chỉ truyền đường dẫn log, và sprint bị ngắt sẽ tiếp tục từ log. Luật checkpoint/progress cho orchestrator ở `process.md`.

## Log agent
- Mỗi lần chạy trong sprint ghi `sprints/sprint-NN/logs/<slug>/<SEQ>-<agent>.md`, trừ `planner`, `investigator` (plan/báo cáo của chúng là log) và `git-flow` (orchestrator ghi kết quả của nó). `<slug>` = phần sau `SP-NN/` (`_sprint` khi chưa có branch); `<SEQ>` (3 chữ số) lấy từ prompt của orchestrator.
- **Ghi một lần, khi kết thúc**, bằng một lần `Write`. Không chèn tiến độ khi làm.
- Bố cục cố định, vấn đề đặt trước để người đọc dừng ở `## Kết quả`:
  ```markdown
  # <agent> — <branch> — <task/RG codes> — vòng <n> — YYYY-MM-DD
  - Trạng thái: XONG | DỪNG: <lý do>
  - Phản hồi log: <path> | không có
  - Tiếp tục từ: <old log path> | không có
  ## Cần xử lý
  (mỗi mục: mã, agent nhận, chi tiết; hoặc "không có")
  ## Thiết kế
  (chỉ agent code, mẫu ở `review.md` §Giới hạn đơn giản)
  ## Kết quả
  (những gì bước sau cần: "API cho Go", "API cho frontend", "Wails bindings", bảng "Test viết trước", bảng RG, "Test Go", coverage, file đã đổi)
  ```
- `## Cần xử lý` chứa "Báo cho planner", "Lỗi cho <agent>", "Cần refactor để test được", "Cần hỏi người dùng", "Dòng chưa có test", "Test cần tester xem", lỗi của verifier, phát hiện và kế hoạch của reviewer. Viết chi tiết như khi trả trực tiếp: `file:line`, nguyên văn lỗi, kịch bản, cách sửa, tiêu chí xong.
- **Trả về bên gọi** chỉ, **tối đa 8 dòng**: đường dẫn log, trạng thái, task đã làm/chưa làm, mỗi vấn đề một dòng (mã, mức độ, tóm tắt, agent nhận); nhiều vấn đề hơn → ghi số lượng, chi tiết ở log. Bảng kết quả của `verifier` và reviewer vẫn trả đủ theo mẫu của chúng.
- **Tiếp tục**: nếu prompt đưa đường dẫn log cũ, hoặc nói "tiếp tục", đọc log cũ nếu có và `git diff` các file, chỉ làm tiếp phần còn thiếu, và điền "Tiếp tục từ".
- Chỉ đụng vào log. Không ghi secret, endpoint thật hay dữ liệu query.
- Được gọi thẳng ngoài sprint: không ghi log; trả kết quả đầy đủ theo mẫu của agent.
- PR của branch commit và push **mọi** file trong `plan/<slug>.md`, `plan/<slug>/` (file task), `logs/<slug>/` (log, checkpoint của branch, `review-<n>.diff`), `verify/<slug>/`, `evidence/<slug>/`, chỉ trừ file lộ secret/thông tin máy và ship một phần (`process.md`). File sprint chung (checkpoint sprint, `progress.md`, `plan.md`, ...) và file sinh ra sau khi ship vào `SP-NN/sprint_docs`.

## Báo cho planner (không làm theo plan được)
Dành cho agent code (`rust-native`, `go-backend`, `react-frontend`, `rust-ui`) khi một bước trong plan thiếu thông tin, API/thư viện không làm được như plan nói, làm theo plan sẽ phá hành vi cũ hoặc một quy ước, hoặc plan mâu thuẫn với code. Dừng task đó, làm tiếp các task độc lập, ghi vấn đề dưới **"Báo cho planner"**. Không tự chọn cách khác và không hỏi người dùng (planner sẽ tạo poll nếu cần). Mỗi vấn đề:
- Mã task và số bước trong "Bước thực hiện".
- Chỗ nào: plan nói gì so với code/thư viện thật (`file:line`, nguyên văn lỗi), vì sao không làm được.
- Đã thử gì và kết quả.
- Các phương án thấy được, mỗi phương án một dòng kèm hệ quả.
- Đã sửa gì cho task đó.

Tester ghi kịch bản sai/thiếu trong plan vào "Cần hỏi người dùng"; reviewer ghi "plan quá mơ hồ, agent phải tự chọn" vào "Báo cho planner". Orchestrator chuyển cả hai cho `planner` trước.
