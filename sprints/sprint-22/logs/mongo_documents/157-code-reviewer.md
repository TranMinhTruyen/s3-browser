# code-reviewer — SP-22/mongo_documents — R16 (N5–N7, B2, F17, F18) — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### B1 [high] MySQL: huỷ câu đọc trong transaction có thể chờ tới 30 s rồi hỏng kết nối, lệch plan N6 b3
- Vị trí: [mysql/actor.rs:242](rust/src/drivers/mysql/actor.rs#L242) (`Held::settle`), [mysql/actor.rs:275](rust/src/drivers/mysql/actor.rs#L275) (`Held::abandon`)
- Vấn đề: plan N6 b3 yêu cầu cả MySQL và SQL Server chỉ `abandon` khi `reads` **và ngoài transaction**; câu đọc trong transaction đọc bỏ qua `wait` rồi trả `true`. SQL Server làm đúng (`sqlserver/actor.rs:319`). MySQL gọi `abandon` cho mọi `reads`, không xét `cancel_safe`. Trong transaction `abandon` không `KILL`, chỉ đọc bỏ tới `DRAIN_TIMEOUT` 30 s, và `reply_cancelled` (`common.rs`) chờ `settle` xong mới trả lời. Ở HEAD phản hồi được gửi trước khi `abandon`.
- Kịch bản: `BEGIN; UPDATE ...; SELECT * FROM <bảng rất lớn>` → tải thêm → huỷ lúc trang sắp xong. `kill_query` phải mở kết nối phụ trước; khi nối xong thì `busy` đã tắt (`is_running` false) nên không `KILL`. `settle` đọc bỏ cả phần còn lại: tab kẹt "Canceling..." tới 30 s thay vì 5 s. Quá 30 s thì `mark_broken`: mất transaction, trong khi câu `SELECT` vẫn báo thành công. Xác minh bằng đọc code, chưa chạy.
- Lưu ý cho planner: làm đúng chữ plan thì hết treo 30 s, nhưng `drive` quá 5 s cũng `mark_broken`, nên transaction còn mất sớm hơn. Cần chốt phương án trước khi sửa.
- Phương án sửa (đề xuất, khác chữ plan, cần planner sửa N6 b3):
  1. `Held::abandon`: đổi điều kiện `if !self.finished && self.cancel_safe` thành `if !self.finished && self.reads`. `KILL QUERY` trên câu đọc chỉ dừng câu đó, không rollback transaction của InnoDB; actor đang giữa hai lệnh nên `kill_query(&self.shared, None)` không trúng lệnh khác.
  2. Bỏ field `cancel_safe` và biến `cancel_safe` trong `statement` vì `reads` đã thay thế; sửa comment của field, của `abandon`.
  3. `settle` giữ nguyên. Đường huỷ của tab Data không đổi vì ngoài transaction hai cờ bằng nhau.
- Phương án khác: đúng chữ plan, `if self.reads && self.cancel_safe { abandon; true }`, còn lại đọc bỏ qua `drive` và trả `drained.is_ok() || self.reads`, nhánh `peeked` lỗi trả `self.reads`. Không chọn vì quá 5 s sẽ mất transaction.
- Test cần thêm: `rust/tests/mysql.rs`: `BEGIN`, `INSERT` một dòng, `SELECT` lớn giữ cursor, `fetch` với trang về sau tín hiệu huỷ (dùng `valve_proxy`/`hold_reply_proxy` như test `fetch` sẵn có) → phản hồi `ok` trong 6 s; `COMMIT` chạy được; dòng `INSERT` còn. Thêm ca huỷ khi `SELECT` lớn nằm giữa script trong transaction.
- Tiêu chí xong: test trên pass; `rg_n6_01` và các test huỷ MySQL sẵn có vẫn pass.
- Agent sửa: planner chốt → `rust-tester` → `rust-native`

### B2 [medium] PostgreSQL: cùng lỗi chờ 30 s, code đúng plan N5 b10 nhưng plan thiếu ca trong transaction
- Vị trí: [postgres/actor.rs:430](rust/src/drivers/postgres/actor.rs#L430) (`settle`), [postgres/actor.rs:478](rust/src/drivers/postgres/actor.rs#L478) (cuối `abandon`)
- Vấn đề: `reads` → `abandon`. Trong transaction không được huỷ phía server (transaction sẽ bị abort), nên `abandon` đọc bỏ tới 30 s trước khi trả lời, vượt hạn 5 s của Q46/Q51. Quá 30 s thì không đánh dấu `unsure`.
- Kịch bản: như B1 trên PostgreSQL: tab kẹt "Canceling..." tới 30 s. Xác minh bằng đọc code.
- Phương án sửa: trong `settle`, đổi nhánh đầu thành `if self.reads && self.cancel_safe { abandon; return true; }`. Phần sau giữ như hiện nay nhưng câu đọc luôn được coi là xong: `if self.finished { return self.reads || !matches!(self.peeked, Some(Err(_))); }`, nhánh hết hạn `mark_unsure()` rồi `return self.reads;`, dòng cuối `self.reads || matches!(drained, Ok(true))`. Lệnh kế tiếp do `ensure_idle` kiểm như sẵn có.
- Phương án khác: trả lời trước rồi mới `abandon` cho câu đọc. Không chọn vì phải đổi hợp đồng `Cursor::settle` của cả 6 driver.
- Test cần thêm: unit `rust/tests/unit/drivers/postgres/actor.rs` với server giả: trong transaction, `fetch` có trang về sau khi huỷ, các dòng sau ngừng đổ → phản hồi `ok` (`done` false) sau 5 s, không phải 30 s.
- Tiêu chí xong: test trên pass; `RG-N5-*` vẫn pass.
- Agent sửa: planner bổ sung N5 b10 → `rust-tester` → `rust-native`

### B3 [medium] MySQL: hết hạn 5 s thì tab kẹt lỗi kết nối ở mọi lần Run sau
- Vị trí: [mysql/actor.rs:112](rust/src/drivers/mysql/actor.rs#L112) (`drive` gọi `mark_broken`), [mysql/actor.rs:307](rust/src/drivers/mysql/actor.rs#L307) (`refuse_execute`), [submodule_conn_mng.go:473](internal/modules/db/submodule_conn_mng.go#L473) (`tabConnOf`)
- Vấn đề: code đúng N6 b1 ("Quá hạn vẫn `mark_broken`"), nhưng trái tiêu chí xong của branch "Huỷ xong, câu kế tiếp chạy bình thường ở cả 6 driver". Cờ `broken` không bao giờ tắt, và `tabConnOf` luôn trả lại `connId` cũ khi cùng hồ sơ, database. Cơ chế có từ trước với hạn 10 s; hạn 5 s làm nó dễ gặp hơn.
- Kịch bản: huỷ một `UPDATE` lớn mà InnoDB rollback lâu hơn 5 s → câu báo "Canceled" → mọi lần Run sau trả DBE004 ("The connection was closed. Connect again.") tới khi nối lại hồ sơ hoặc mở tab mới. Kết nối hỏng vẫn được giữ, nên transaction và khoá phía server có thể còn tới khi đóng tab.
- Về câu hỏi "mất giao dịch mà không báo": **không** có chuyện chạy tiếp im lặng ngoài transaction. Lúc huỷ không có thông báo riêng (đúng Q52), nhưng câu kế tiếp bị từ chối bằng DBE004 và không chạy.
- Phương án sửa: phụ thuộc câu hỏi Q-A dưới đây. Nếu chọn phương án 1: planner thêm task cho `rust-native` (MySQL: `Session` giữ tham số mở kết nối; đầu `execute` mà `broken` thì đóng kết nối cũ và mở lại; phiên từng có transaction hoặc trạng thái thì trả một câu `sqlError` với câu chữ của Q56 và không chạy SQL, giống `ensure_connected` của SQL Server).
- Test cần thêm (phương án 1): `rust/tests/mysql.rs`: server không trả lời sau khi huỷ → sau 5 s `cancelled`; phiên sạch thì `SELECT 1` kế tiếp chạy được; phiên có `BEGIN` thì lần đầu báo mất phiên, lần hai chạy được.
- Tiêu chí xong: test trên pass, hoặc tiêu chí xong của branch được sửa theo phương án 2.
- Agent sửa: người dùng quyết → planner → `rust-tester` → `rust-native`

### Low (không chặn)
- B4 [low] [dbObjectSource.ts:298](frontend/src/pages/sql/utils/dbObjectSource.ts#L298): Fetch All có `request` không đóng stream khi rời tab, nên lỗi của trang cuối về muộn vẫn hiện toast dù không còn ai chờ (khác `run`, `loadMore` đã có `messagesWhileWaiting`) → thêm tham số callback tuỳ chọn hiện thông báo (mặc định `showOutputMessages`), `fetchAllRows` truyền hàm chỉ hiện khi `fetchRef.current === request`; test: unmount rồi stream gửi output lỗi → không toast. Agent: `react-tester` → `react-frontend`.
- C1 [low] [postgres/actor.rs:17](rust/src/drivers/postgres/actor.rs#L17): doc đầu file ghi actor trả `cancelled` "ngay, không chờ server", không còn đúng với SQL người dùng → ghi: lệnh app trả ngay, SQL người dùng chờ tối đa `CANCEL_WAIT` (`cancel_wait.rs`). Agent: `rust-native`.
- Q1 [low] [sqlserver/actor.rs:702](rust/src/drivers/sqlserver/actor.rs#L702) và `Step` trong `mysql/actor.rs`: `Cancelled(DbError)` phải kèm `#[allow(dead_code)]` vì chỉ unit test đọc lỗi → đổi thành `Cancelled` không có dữ liệu, sửa test so khớp biến thể. Agent: `rust-tester` → `rust-native`.

### Báo cho planner
- B1, N6 b3: chọn `KILL QUERY` cho câu đọc trong transaction (đề xuất) hay giữ chữ plan và chấp nhận mất transaction sau 5 s.
- B2, N5 b10: bổ sung ca câu đọc trong transaction cho PostgreSQL.
- B3, N6 b1: mâu thuẫn với tiêu chí xong của branch, chờ Q-A.

### Cần hỏi người dùng
- **Q-A**: MySQL/MariaDB: khi huỷ mà server không trả lời trong 5 giây, app bỏ kết nối của tab và mọi lần Run sau trong tab đó báo "kết nối đã bị đóng" tới khi nối lại. Nên xử lý thế nào?
  1. Tự nối lại ở lần Run kế tiếp; nếu phiên có transaction hoặc trạng thái thì báo một lần và không chạy câu đó, giống SQL Server (Q56) (Recommended)
  2. Giữ như hiện nay, sửa tiêu chí xong để loại trừ ca này
  3. Tăng hạn chờ riêng cho MySQL (ít gặp hơn nhưng tab vẫn kẹt khi quá hạn)

### Kế hoạch sửa
```
Cần người dùng quyết trước: B3 (Q-A)
Báo cho planner trước: B1 (N6 b3), B2 (N5 b10), B3
1. rust-tester: tái hiện B1, B2, B3 (B3 theo Q-A) → rust-native: B1, B2, B3, C1
Bỏ qua được (low, không chặn): B4, C1, Q1
```

## Kết quả
### Hai điểm bên gọi yêu cầu đối chiếu
- **Log 142 với Q51: khớp.** SQLite `fetch` bị huỷ trên cursor `... RETURNING` không trả `cancelled`: câu ghi không bị ngắt, trang trả `ok`, cursor bị bỏ, dữ liệu còn. `sqlite_cursor.rs` assert đúng N7 b9 (`ok`, `done` false, `fetch` sau `cursorNotFound`, đủ 200.000 dòng khi đọc bằng kết nối khác). PostgreSQL và MySQL chỉ trả `cancelled` cho cursor ghi khi server báo lỗi hoặc hết 5 s, đúng Q51/Q52.
- **MySQL 5 s:** không mất giao dịch rồi chạy tiếp im lặng, nhưng tab bị kẹt (B3). Riêng câu đọc trong transaction có thể báo thành công mà kết nối đã hỏng (B1).

### Đối chiếu plan (đọc code)
- Checklist `sql_cancel.md`: `CancelWait::user` chỉ ở chỗ cho phép; Q56 bật `lost` đủ 3 chỗ; `context.rs`, `dispatch.rs`, `begin_immediate` không đổi: đạt. "Không trả `cancelled` cho câu đã xong; quá hạn đánh dấu như trước": đạt, trừ `unsure` ở B2.
- Checklist `sql_cancel_app.md`: mọi `begin` có `defer` gỡ; `callIPC` chỉ thêm `ignoreError`; `callNativeRaw`, `failCall`, `useTableRows.ts`, `sqlTabStore.ts` không đổi: đạt.
- `rowsAffected`, `cursorId` của Go là con trỏ không `omitempty`, nên FE nhận `null`: điều kiện `!== null` đúng.
- 7 ngôn ngữ có đủ `canceling`, `statementCancelled`, `statementNotRun`, `savedAfterClose`, DBW003, DBW004.
- Test: đọc kỹ các test N7 b9; các test còn lại chỉ đối chiếu theo tên. Tìm thấy test mang mã hoặc đúng nội dung RG-N5-01 (unit PostgreSQL), RG-N5-02, RG-N5-03, RG-N6-01, RG-N6-02, RG-N7-01, RG-N7-02, RG-B2-01, RG-B2-02, RG-F17-01, RG-F17-02, RG-F18-01. Chưa đọc assert của từng test này, và chưa xác nhận RG-N5-01 có đủ 6 driver như plan ghi.

### Lệnh đã chạy
- Chỉ `s3b-check review-pack` và lệnh đọc (git, grep, sed). Không chạy test, build, lint; kết quả các lệnh đó do `verifier` báo. VF-MGD-19 tới 23 chưa có kết quả trong các log đã đọc.

### Vấn đề có sẵn
- PostgreSQL, MySQL: câu ghi trả dòng nằm giữa script, bị cắt trang mà đọc bỏ gặp lỗi khi không huỷ thì lỗi bị nuốt.
- SQLite: script có ký tự NUL sau câu chạy được kết thúc bằng `empty statement` (log 144).
- Hàm `statement`/`execute` của các driver vốn đã dài hơn 50 dòng.

### Kết luận
CHƯA ĐẠT: chặn bởi B1, B2, B3.
