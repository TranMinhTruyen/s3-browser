# code-reviewer — SP-22/cleanup_stable_tests — N1, N2, N3, B1, F1, F2 — vòng 1 — 2026-12-17
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý

Kết luận: **CHƯA ĐẠT**. Chặn: T1. Ngoài review còn VF-CST-01, VF-CST-02 fail và thiếu số đo 10 lần dưới tải của 3 file FE (log 009).

### T1 [medium] Test bỏ cursor 100 triệu dòng ghi 1,3 GB file tạm ở server, và chưa chứng minh được mốc lỗi trên 20 s
- Vị trí: `rust/tests/postgres.rs:968-979` (`abandoning_a_big_cursor_gives_no_canceling_statement_error`)
- Vấn đề:
  - `select * from generate_series(...)` là `Function Scan`: PostgreSQL tính và ghi **toàn bộ** kết quả ra file tạm trước khi trả dòng đầu. Đo bằng `explain (analyze, buffers)` trên container test với 1 triệu dòng: `temp written=1709` block = 13,4 MB. Với 100 triệu dòng là khoảng 1,3 GB mỗi lần chạy (trước đây 5 triệu dòng, khoảng 67 MB).
  - Phần ghi file nằm trước `t0` nên không làm assert sai, nhưng chiếm đĩa và CPU của server trong lúc 62 test khác chạy song song. Dưới tải, test này chạy quá 60 giây ở 3/10 lần (`loaded_1`, `loaded_8`, `loaded_10`), và cả binary dài 45-87 s.
  - Điều kiện của plan "giới hạn mới luôn nhỏ hơn thời gian của trường hợp lỗi" chưa có số đo: comment chỉ ghi "đọc bỏ hết mất hàng chục giây". Thời gian đọc bỏ 100 triệu dòng phụ thuộc tốc độ máy, máy nhanh có thể xuống gần 20 s và test sẽ đạt dù yêu cầu huỷ bị mất. Phía đạt cũng sát: comment ghi khoảng 12 s lúc máy bận, so với mốc 20 s.
- Phương án sửa: đặt hàm sinh dòng ở danh sách `select`. Kế hoạch thành `ProjectSet`, trả dòng dần và không ghi file tạm (đã kiểm: không có `temp written`), nên tăng số dòng không tốn thêm gì khi câu bị huỷ.
  ```rust
  // trước
  "select * from generate_series(1,100000000) x"
  // sau
  "select generate_series(1,500000000) as x"
  ```
  Giữ mốc 20 s. Câu vẫn bắt đầu bằng `select` nên `is_cancel_safe` vẫn đúng. Khi yêu cầu huỷ không tới server, `abandon` (`rust/src/drivers/postgres/actor.rs:309-335`) đọc bỏ tới hết `DRAIN_TIMEOUT` = 30 s rồi lệnh kế còn phải chờ câu cũ, nên trường hợp lỗi luôn từ 30 s trở lên, không phụ thuộc tốc độ máy (500 triệu dòng chỉ hết trước 30 s nếu đọc trên 16 triệu dòng/giây). Sửa comment theo lý do này, bỏ câu "đọc bỏ hết mất hàng chục giây" và "~12 s lúc máy rất bận".
- Phương án khác: giữ câu cũ và chỉ đo thêm; không chọn vì vẫn ghi 1,3 GB và mốc vẫn phụ thuộc máy.
- Test cần thêm/sửa: chỉ sửa test này. Đo trường hợp lỗi một lần mà không đụng driver: tạm đổi câu thành `(select generate_series(1,500000000) as x)`; mở đầu bằng `(` thì `is_cancel_safe` trả `false`, driver chỉ đọc bỏ. Assert 20 s phải fail. Ghi số đo vào log rồi trả lại câu cũ.
- Tiêu chí xong: bản đo tạm fail với thời gian từ 30 s trở lên; bản thật đạt 10/10 dưới tải; log ghi thời gian lệnh kế lớn nhất dưới tải.
- Agent sửa: `rust-tester`

### Low (không chặn)
- T2 [low] `frontend/src/test/pages/sql/utils/sqlFormat.test.ts:15-17`: `beforeAll` chịu `hookTimeout` mặc định 10 s của vitest (`vite.config.ts` không đặt), trong khi lần import này đã đo tới 7,4 s dưới tải, nên vẫn có thể fail. Thay cả khối `beforeAll` bằng `import 'sql-formatter';` ở đầu file: import tĩnh chạy lúc nạp file, không tính vào timeout của test hay hook. `vi.resetModules` + `vi.doMock` ở test lỗi vẫn hoạt động vì chạy sau. Plan F2 bước 5 ghi `beforeAll`, nên cần planner đồng ý. Nếu lần đo dưới tải đang chạy có fail ở hook này thì phải sửa. Agent: `react-tester`
- T3 [low] `rust/tests/postgres.rs:1363-1379` (`cancel_on_a_localhost_connection_leaves_the_next_command_fast`): 3 lần `127.0.0.1` đo xong hết rồi mới tới `localhost`, trái với comment ở 1250-1254 ("đo xen kẽ"). Tải tăng giữa chừng thì hai bên không còn cùng điều kiện. Đưa lần đo `127.0.0.1` vào trong vòng `for _ in 0..TRIES` của từng `mode`, hoặc sửa comment cho đúng. Agent: `rust-tester`
- T4 [low] `rust/tests/mssql.rs:621-622`: giới hạn `4 x (t_conn + t_full)` luôn lớn hơn thời gian đọc bỏ hết 100.000 dòng, nên test không phát hiện việc driver đọc bỏ hết thay vì bỏ connection; nó chỉ canh treo và kết quả đúng. Việc bỏ connection đã có `abandoning_an_endless_cursor_replaces_the_connection` canh. Thêm một câu vào doc comment nói rõ điều này. Agent: `rust-tester`
- Q1 [low] `ConnectModal.auth.test.tsx:92, 1121`: `chooseProfile` và `chooseFiles` còn nhận `user` nhưng không dùng nữa. Bỏ tham số ở hàm và nơi gọi. Agent: `react-tester`
- Q2 [low] `rust/tests/mysql.rs:524`: một dòng comment dài gấp đôi các dòng xung quanh; ngắt dòng như bản ở `postgres.rs:547-549`. Agent: `rust-tester`

### Kế hoạch sửa
1. rust-tester: T1; làm cùng lượt T3, T4, Q2
2. react-tester: Q1; T2 sau khi planner đồng ý
- Báo cho planner: T2 (F2 bước 5 chỉ định `beforeAll`; đề xuất đổi thành import tĩnh)
- Cần người dùng quyết: không có
- Bỏ qua được: T2, T3, T4, Q1, Q2

## Kết quả

### Trả lời các điểm cần tập trung
- `postgres.rs`, huỷ câu: mốc 30 s nhỏ hơn trường hợp lỗi. `wait_until_active` chờ tối đa 10 s, nên khi bấm giờ câu `pg_sleep(60)` còn ít nhất khoảng 50 s (bản peek: còn ít nhất 20 s so với mốc 15 s). Assert thời gian của lệnh sau khi huỷ vẫn còn, vẫn bắt được lỗi mất yêu cầu huỷ.
- `postgres.rs`, `slow_rows(100_000)`: trường hợp lỗi trên 16 phút, mốc 30 s bắt được.
- `postgres.rs`, `localhost`: container chỉ mở cổng ở `127.0.0.1`, nên `::1` bị từ chối sau khoảng 2 s như comment của driver (`mod.rs:138-140`). Lỗi đó làm chậm mọi lần mở, lấy lần nhanh nhất trong 3 lần không che được; 1,2 s nằm giữa 0,1 s (`HAPPY_EYEBALLS_DELAY`) và 2 s. Nhánh sai mật khẩu vẫn kiểm mã lỗi và không lộ mật khẩu.
- `mysql.rs`: huỷ mất tác dụng thì câu chờ 30 s, vượt mốc 15 s.
- `ConnectModal.auth.test.tsx`: không mất ý nghĩa kiểm.
  - Overlay: trước đây đã đặt `pointerEventsCheck: 0`, nên vốn không kiểm che phủ.
  - Phần tử disabled: không test nào bấm vào `Auto connect` đang khoá; chỉ assert trạng thái. React cũng không gọi `onClick` của nút disabled.
  - Focus/blur: test clamp 900 vẫn có blur thật, vì `react-number-format` gọi `el.focus()` khi giá trị đổi (`setCaretPosition`), rồi `user.tab()` làm mất focus. Các giá trị Duration khác (1800, rỗng) không phụ thuộc clamp.
- `ExportProfileModal`, `WarningIcon`: giữ đủ assert; `waitFor` thêm vào đứng trước assert phủ định là đúng.
- `db_bench`: trả rỗng sớm cho mọi DB không đổi hành vi nhìn thấy được. `--rows` rỗng bị `parse_args` từ chối, nên CLI không tới nhánh này; trước đây danh sách rỗng cũng trả `Vec` rỗng, chỉ khác là có mở kết nối. Tên `bench_db_at` khác `bench_sqlite_at` của plan, chỉ là hàm nội bộ và tránh lặp phần đo chung, chấp nhận.
- File xoá: không còn nơi tham chiếu (git grep toàn repo, trừ `sprints/`, `memory/`). `S3Browser-dev.exe` trong `.vscode/` do task khác build.
- `libsqlite3-sys = "0.40"` khớp `Cargo.lock` 0.40.0, chỉ một bản, lock không đổi.

### Checklist review của plan
- Không test nào bị bỏ, `skip` hay tăng `testTimeout`: đạt. Giới hạn nhỏ hơn trường hợp lỗi: đạt, trừ T1.
- Symbol bị xoá có bằng chứng: đạt (không xoá symbol nào, chỉ xoá file).
- Không đổi hành vi app, hợp đồng, câu SQL trong schema, driver Rust: đạt. Hai file `.sql` chỉ đổi comment.

### Lệnh đã chạy
`git grep`, `git diff`, và `explain (analyze)` 1 triệu dòng trên container PostgreSQL test. Không chạy cargo hay vitest.

### Vấn đề có sẵn (ngoài phạm vi, không chặn)
- Các file khác còn mốc cứng cùng kiểu, có thể fail khi chạy cả workspace lúc máy bận: `postgres_tls.rs:215, 235`, `postgres_cancel_race.rs:338`, `postgres_schema.rs:236, 475`; `mysql.rs:78, 86, 709, 741, 1091, 1103, 1133`; `mssql.rs:664, 913, 931, 946, 972`.
<!-- end -->
