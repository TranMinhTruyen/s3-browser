# rust-native — SP-22/mongo_documents — F-PGCANCEL, F-MYABANDON (ngoài task của plan) — vòng 2 — 2026-12-25
- Trạng thái: XONG (F-PGCANCEL đã sửa; F-MYABANDON không vá, theo số đo)
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/121-rust-tester.md
- Tiếp tục từ: không có (lượt trước bị ngắt, chưa có log; để lại sửa dở trong `drivers/mysql/{actor,mod}.rs`, `drivers/postgres/mod.rs`)

## Cần xử lý
- Lỗi cho rust-tester, `rust/tests/mysql.rs:1115` (F-MYABANDON): ngưỡng 10 s phụ thuộc bản build debug và tải CPU của máy. Driver không sai (số đo ở Kết quả, mốc 3).
- Lỗi cho rust-tester, `rust/tests/postgres_cancel_lost.rs:106-120`: proxy `forward` không chuyển việc server đóng connection về client (không `shutdown` sau `io::copy`; luồng kia còn giữ bản sao socket). Sau khi sửa F-PGCANCEL (driver không gửi FIN nữa), 6 test chậm thêm khoảng 5 s mỗi test (đúng `CANCEL_TIMEOUT`); 7/7 vẫn pass. Sửa đề xuất: `s_read`→`c_write` xong thì `c_write.shutdown(Shutdown::Write)`, chiều kia tương tự.
- Người dùng: cổng publish 10032 (PostgreSQL) trên Windows vẫn nhận TCP nhưng không chuyển dữ liệu; cần restart container `s3b-test-postgres` hoặc relay WSL. Không tự restart vì không phải tiến trình do lượt này bật.

- Test cần tester xem (thêm test hồi quy cho F-PGCANCEL): proxy đáp FIN của client bằng EOF ngay và chuyển `CancelRequest` tới server chậm vài trăm ms. Code cũ: lệnh kế bị huỷ nhầm; code mới: chờ tới khi server đóng.

## Thiết kế
- F-PGCANCEL: bỏ bước gửi FIN trong `DrainOnShutdown::poll_shutdown` (có sẵn) và field `shut`; không thêm kiểu, hàm, tham số, timeout. Giữ chờ EOF, giới hạn bởi `CANCEL_TIMEOUT`.
- F-MYABANDON: không đổi code. KILL chạy đúng; thời gian nằm ở việc đọc bỏ hàng đã về máy, bắt buộc để giữ đúng connection (test cũng đòi giữ `thread_id`).

## Kết quả
- Đầu lượt: không có tiến trình test/cargo sót. `drivers/mysql/*` chỉ là log đo tạm (`TMPDIAG`), đã gỡ hết (file không còn trong `git status`).
- Mốc 1 (F-PGCANCEL, nguyên nhân gốc đã chứng minh): container riêng `s3b-diag-pg` bị `docker pause` (server không đọc gì), gửi `CancelRequest` qua cổng publish: có FIN thì nhận EOF sau 0,7–0,9 ms (3/3), không FIN thì 3000 ms vẫn chưa EOF (3/3). Proxy cổng đáp FIN thay server nên `send` trả về trước khi server đọc yêu cầu huỷ. Server chạy bình thường, không FIN: EOF sau 1,9–2,6 ms.
- Mốc 2 (A/B cùng một exe, xen kẽ, `--exact schema_tree_cancel_returns_cancelled_and_connection_stays_usable`): đợt 1, 200 lượt mỗi nhánh: có FIN (cũ) 3 fail (`canceling statement due to user request` ở `select 42`), không FIN (mới) 0 fail. Đợt 2 (254 lượt mỗi nhánh: cũ 30, mới 22 fail) không dùng để so vì giữa đợt cổng 10032 ngừng chuyển dữ liệu (`openFailed: connection timed out`).
- Mốc 3 (F-MYABANDON, MariaDB):
  - Máy rảnh, 20 lượt (60 vòng): 0 fail. Trung vị/max: connect 3/12 ms, KILL 4/12 ms, đọc bỏ 1198/2241 ms.
  - 66 tiến trình ngốn CPU (22 lõi), 8 lượt: 5 fail (11–21 s). KILL 181/408 ms, đọc bỏ 5,4/32,7 s.
  - 1 lượt mỗi loại build, máy rảnh: MariaDB debug đọc bỏ 1,0–1,3 s, release 92–105 ms; MySQL debug 0,9–1,4 s, release 110–154 ms.
- Môi trường: PostgreSQL chạy trên bản sao riêng `s3b-diag-pg2` (cùng image, cert, cấu hình SSL; `S3B_PG_PORT=20032`). Đính chính ghi chép trước: chỉ 10032 được xác nhận kẹt; 10034, 10035, 10037 bị kết luận sai do đoạn dò gửi `SSLRequest` của PostgreSQL (test Mongo, Redis pass đủ).
- Kiểm cuối (code cuối, `TMPDIAG` 0 dòng): `cargo fmt --all --check` PASS; `clippy --all-targets -- -D warnings` PASS; `s3b-check verify --only rust --require-db` ĐẠT (305 s; 2186 pass, 0 fail, 6 ignored sẵn có), chạy với `S3B_PG_PORT=20032` và SQL Server bật bằng `s3b-check env up --profile mssql`. Cảnh báo duy nhất: `rust/tests/ffi_tls.rs` sửa 2 dòng cũ (của log 117). `verify` không có tham số `--base`.
- Lượt `verify` đầu (SQL Server chưa bật): 145 test fail, đều do không nối được 10033.
- Dọn: đã dừng `s3b-diag-pg`, `s3b-diag-pg2`, `s3b-test-mssql` (về trạng thái dừng như trước); không còn tiến trình python/cargo.
