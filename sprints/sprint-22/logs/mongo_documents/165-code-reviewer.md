# code-reviewer — SP-22/mongo_documents — R16 (N5–N7, B2, F17, F18) — vòng 2 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: `157-code-reviewer.md`, `161-rust-native.md`, `163-code-reviewer-recheck.md`
- Tiếp tục từ: không có

## Cần xử lý
Không có mục chặn. Phạm vi: phần khác nhau `review-10.diff` → `review-11.diff` (3 file production Rust, 5 file test Rust; Go và frontend không đổi).

### 0. Mã cũ
| Mã | Mức | Kết quả | Căn cứ |
|---|---|---|---|
| B1 | high | Đã sửa | `mysql/actor.rs` `Held::settle`/`abandon`: câu đọc còn dòng bị `KILL QUERY` cả trong transaction, chạy trong hạn của `wait`, quá hạn `give_up`; đúng N6 b9 |
| B2 | medium | Đã sửa | `postgres/actor.rs` `Held::settle`: trong transaction đọc bỏ theo hạn huỷ, quá hạn `mark_unsure`, câu đọc vẫn trả trang; đúng N5 b13 |
| B3 | medium | Đã sửa (Q57 "Tự nối lại") | `Session::ensure_connected`, `Shared::{lost, mark_lost, revive}`, `reconnect`; đúng N6 b10 |
| C1 | low | Đã sửa | doc đầu `postgres/actor.rs` tách lệnh app và SQL người dùng |
| B4 | low | Chưa sửa | orchestrator để lại, không chặn |
| Q1 | low | Chưa sửa | orchestrator để lại, không chặn |

### Phát hiện mới (low, không chặn)
- C2 [low] [sqlserver/actor.rs:79](rust/src/drivers/sqlserver/actor.rs#L79): comment của `in_tx` ghi "không huỷ, cho nhất quán với PostgreSQL và MySQL", không còn đúng vì MySQL nay `KILL QUERY` câu đọc trong transaction → đổi thành "chỉ đọc bỏ chứ không huỷ, giống PostgreSQL". Tiêu chí xong: comment không còn nhắc MySQL. Agent: `rust-native`.
- C3 [low] [mysql/actor.rs:153](rust/src/drivers/mysql/actor.rs#L153): doc của `drive` bị ngắt dòng giữa câu ("lỗi thì thành `cancelled`, còn" rồi xuống dòng) → dồn lại dòng, không đổi nội dung. Agent: `rust-native`.
- T1 [low] [mysql/actor.rs:235](rust/src/drivers/mysql/actor.rs#L235): nhánh `mark_lost` trong `read_page` (quá hạn huỷ mà dòng vẫn đổ về) chưa có test riêng; `rust-native` tự nêu ở log 161. Đọc code thấy đúng, và lần nối lại sau khi `lost` đã có test qua đường `drive` và `settle`. Nếu làm: `rust/tests/mysql.rs`, dùng `lost_second_connection_proxy` (`KILL` không tới server), `fetch` một câu có dòng về chậm nhưng đều đặn (mỗi dòng cách nhau dưới 5 s, trang không đầy), huỷ → `cancelled` sau 4,5–7 s, rồi `select 1` trả `1`. Tiêu chí xong: test pass và chạy qua dòng 235. Agent: `rust-tester`.

### Kế hoạch sửa
```
Không bắt buộc sửa trước khi ship.
Tuỳ chọn, làm khi có lần sửa kế ở các file này:
1. rust-native: C2, C3 (chỉ comment)
2. rust-tester: T1
Còn để lại từ vòng 1: B4 (react-tester → react-frontend), Q1 (rust-tester → rust-native)
```

## Kết quả

### Đối chiếu plan
- N6 b9: đúng. Test: `abandoning_a_big_read_cursor_inside_a_transaction_kills_it`, `cancelling_a_fetch_inside_a_transaction_kills_the_read`, `cancelling_while_a_middle_select_is_read_in_a_transaction_kills_it`, `a_read_that_cannot_be_drained_after_cancel_is_abandoned_in_five_seconds`. Hai test giữa kiểm đường `settle` khi `KILL` của `s3b_cancel` bị mất; cả ba test đầu assert `COMMIT` chạy được, dòng còn, cùng thread id.
- N6 b10: đúng. `lost` chỉ bật khi câu của người dùng và đã huỷ; lệnh app và lỗi mạng không huỷ vẫn chỉ `broken`. Nối lại lỗi hoặc bị huỷ giữ nguyên `lost` và thông báo reset. `kill_query` đọc `thread_id` sau khi kiểm `seq`, nên không bắn vào thread mới do yêu cầu cũ. `changes_session_state` khớp danh sách trong plan; splitter đã bỏ comment đứng trước câu nên từ đầu nhận đúng.
- N5 b13: đúng. Test server giả assert trang trả `ok` sau 5 s, không có `CancelRequest` trong transaction, lệnh kế mới dừng câu cũ, và ca `RETURNING` vẫn `cancelled`.
- RG-N6-03: hai test cũ nêu trong plan không bị đổi ở lần sửa này. RG-N6-04: `rg_n6_04_...` assert đủ (không lỗi, dòng còn, cùng thread).
- Test cũ bị đổi: chỉ hai chỗ dựng `Shared` (thêm field) và hai assert `connNotFound` → `1` ở `mysql.rs`, đều do Q57. Cảnh báo "Test cũ không bị sửa" của verify rust là do hai chỗ này.
- P1 của log 161 (huỷ `COMMIT` hoặc tạo khoá ngoại MySQL quá hạn cũng bật `lost`): plan "Hành vi cũ phải giữ" đã ghi MySQL theo b10, nên không cần báo planner.
- Làm vượt phạm vi, task bị bỏ, "Báo cho planner", "Cần hỏi người dùng": không có.

### Mức độ xác minh
- Tôi xác minh bằng đọc code và đọc test; không build, không chạy test nào.
- Số liệu do `rust-native` báo ở log 161, tôi không kiểm lại: MySQL/MariaDB 182 pass, 2 ignored; PostgreSQL 63 pass, 1 ignored; `cargo test` 2415 pass, 0 fail, 6 ignored. Kết quả chính thức lấy từ `verifier`.

**Kết luận: ĐẠT**
