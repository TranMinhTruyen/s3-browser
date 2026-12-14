# Log tiến độ và log của agent (trong sprint)

> Tách từ `CLAUDE.md`. `CLAUDE.md` (luật chung, mục 1–4) vẫn áp dụng; file này chỉ nạp khi agent cần lớp này.

Mục đích: prompt orchestrator chuyển đi ngắn (bên nhận tự đọc log), và sprint bị dừng đột ngột (rate limit, tắt máy, hết context) thì chạy lại chỉ cần đọc log, không phải tra lại lịch sử.

- **Ghi rẻ**: chỉ dùng `Write` một lần để tạo file; mọi cập nhật sau đó dùng `Edit` sửa đúng dòng hoặc chèn dòng mới trước dòng đánh dấu `<!-- end -->` ở cuối file. Không ghi lại cả file để cập nhật vài dòng (mỗi lần ghi lại là trả output token cho toàn bộ file).
- **Checkpoint sprint**: orchestrator giữ `sprints/sprint-NN/logs/checkpoint.md` là trạng thái hiện tại (xem `docs/conventions/process.md` mục "Checkpoint"): sửa dòng "Bước hiện tại" **trước khi** gọi mỗi agent (agent, đầu vào chính, đường dẫn log) và cập nhật **ngay sau khi** nhận kết quả (bước đã đạt, mốc hash, vòng review, log mới nhất, bước tiếp theo, việc mở). Ghi cả quyết định và câu trả lời của người dùng (`Qx`, duyệt plan, chọn phương án khi dừng), commit, link PR.
- **Nhật ký sprint**: sau mỗi kết quả, orchestrator chèn một dòng vào `sprints/sprint-NN/logs/progress.md` (thời gian, branch, bước, agent, log, kết quả một dòng). File này chỉ để tra lịch sử, không đọc khi chạy lại.
- **Log của agent**: mỗi lần chạy trong sprint, mọi agent trừ `planner`, `investigator` (file plan và báo cáo điều tra của chúng là log) và `git-flow` (không có tool ghi file; orchestrator ghi kết quả vào `checkpoint.md` và `progress.md`, không tạo file log riêng cho nó) ghi một file `sprints/sprint-NN/logs/<slug>/<SEQ>-<agent>.md`:
  - `<slug>` là phần sau `SP-NN/` của branch đang làm (`_sprint` nếu chưa có branch); `<SEQ>` 3 chữ số do orchestrator cấp trong prompt (bằng số file đang có trong thư mục + 1).
  - Bố cục cố định, **phần lỗi đặt đầu** để bên nhận chỉ đọc phần mình cần (`Read` với `limit`, dừng ở `## Kết quả`):
    ```markdown
    # <agent> — <branch> — <mã task/RG> — vòng <n> — YYYY-MM-DD
    - Trạng thái: ĐANG CHẠY | XONG | DỪNG: <lý do>
    - Phản hồi log: <đường dẫn> | không có
    ## Cần xử lý
    (lỗi, vướng mắc, câu hỏi: mỗi mục có mã, agent nhận, chi tiết)
    ## Kết quả
    (phần thành công bước sau cần)
    ## Tiến độ
    <!-- end -->
    ```
  - Agent code và tester (`rust-native`, `go-backend`, `react-frontend`, `rust-tester`, `go-tester`, `react-tester`, `qa-tester`): tạo file theo khung trên **ngay khi bắt đầu**; **sau mỗi task/kịch bản xong** chèn một dòng vào `## Tiến độ` (xong gì, file đã sửa/tạo, lệnh đã chạy và kết quả).
  - `verifier`, `code-reviewer`, `e2e-writer`: chạy ngắn và chạy lại được, nên chỉ `Write` log **một lần khi kết thúc**, không có `## Tiến độ`. Bị dừng giữa chừng thì chạy lại từ đầu.
  - Kết thúc: điền `## Cần xử lý` ("Báo cho planner", "Lỗi cho <agent>", "Cần refactor để test được", "Cần hỏi người dùng", mục "Lỗi" của `verifier`, phát hiện và kế hoạch sửa của `code-reviewer`; không có thì ghi "không có") và `## Kết quả` (phần bước sau cần: "API cho Go", "API cho frontend", "Wails bindings", bảng `RG`, coverage, file đã sửa), đủ chi tiết như khi trả trực tiếp (`file:dòng`, nguyên văn lỗi, kịch bản, phương án sửa, tiêu chí xong), rồi sửa dòng `Trạng thái`.
  - Kết quả trả về cho bên gọi chỉ gồm đường dẫn log, trạng thái, task xong/chưa xong, và mỗi mục lỗi hay vướng mắc một dòng (mã, mức độ, tóm tắt, agent nhận).
  - Chỉ sửa log của chính lần chạy này; không sửa hay xoá log khác. Không ghi secret, endpoint thật hay dữ liệu truy vấn.
- **Chuyển việc**: orchestrator chỉ đưa **đường dẫn log** kèm mã cần xử lý, không chép nội dung. Bên nhận chỉ đọc phần đầu log tới hết `## Cần xử lý` (đọc `## Kết quả` khi cần dữ kiện ở đó), rồi trả "Trạng thái từng mã lỗi" theo mã trong log.
- **Chạy lại sau khi bị dừng**: orchestrator đọc `checkpoint.md` và log mới nhất của bước đang dở (đường dẫn ghi trong checkpoint), đối chiếu `git status`/`git log`/`gh pr list`, rồi tiếp tục từ bước đó. Log agent còn `ĐANG CHẠY` (hoặc `verifier`/`code-reviewer` chưa có log) thì gọi lại đúng agent đó kèm đường dẫn log cũ: agent đọc mục `## Tiến độ` và `git diff`, làm tiếp phần chưa xong, ghi vào log mới (log mới ghi "tiếp tục từ <log cũ>").
- Gọi thẳng agent ngoài sprint thì không ghi log, trả đầy đủ trong kết quả theo mẫu của agent.
- Log và snapshot `review-<n>.diff` nằm trong thư mục sprint nên chỉ commit ở `SP-NN/sprint_docs`.

## Báo cho planner (không thực hiện được theo plan)

Áp dụng cho agent code (`rust-native`, `go-backend`, `react-frontend`) khi bước trong plan thiếu thông tin, API/thư viện không làm được như plan, làm theo plan sẽ hỏng hành vi cũ hay vi phạm `CLAUDE.md`/`docs/conventions/`, hoặc plan mâu thuẫn với code thật. Dừng task đó, làm tiếp các task không phụ thuộc nó, ghi vướng mắc vào **"Báo cho planner"** để orchestrator chuyển cho `planner`. Không tự chọn hướng khác, không hỏi người dùng trực tiếp (planner không giải quyết được thì planner mới tạo poll). Mỗi vướng mắc ghi:

- Mã task, số bước trong "Bước thực hiện".
- Vướng ở đâu: plan nói gì, code/thư viện thật thế nào (kèm `file:dòng`, nguyên văn lỗi nếu có), vì sao làm theo plan không được.
- Đã thử gì và kết quả.
- Hướng khác thấy được (nếu có), mỗi hướng một dòng nêu hệ quả.
- Phần đã làm của task đó (file đã sửa dở).

Tester gặp kịch bản trong plan sai hoặc thiếu thì ghi vào "Cần hỏi người dùng" của mình; orchestrator cũng chuyển qua `planner` trước, không hỏi người dùng ngay. `code-reviewer` thấy plan thiếu chi tiết khiến agent code phải tự chọn thì cũng ghi vào "Báo cho planner".
