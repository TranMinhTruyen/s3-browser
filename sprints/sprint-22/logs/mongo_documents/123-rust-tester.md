# rust-tester — SP-22/mongo_documents — test hồi quy F-PGCANCEL, sửa proxy `forward` (ngoài task của plan) — vòng 2 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/122-rust-native.md
- Tiếp tục từ: không có (lượt trước bị ngắt, chưa có log; code test đã viết dở trong `git diff`, lượt này đọc, kiểm, không phải sửa thêm)

## Cần xử lý
- Không có lỗi mới cho rust-native.
- Còn mở, ngoài phạm vi lượt này: ngưỡng 10 s ở `rust/tests/mysql.rs:1115` (F-MYABANDON, log 122). Lượt `verify` này pass, nhưng log 122 đo được là fail khi máy tải nặng.

## Kết quả
- Chế độ: bổ sung. Không có mã RG được giao.

### Test hồi quy F-PGCANCEL
| Test | Code cũ (`drivers/postgres/mod.rs` ở HEAD) | Code mới |
|---|---|---|
| `cancel_send_sends_no_fin_and_returns_only_after_the_server_closes` (`rust/tests/unit/drivers/postgres/mod.rs`, server giả, không cần Docker) | FAIL 10/10 (nhận FIN: `Ok(Ok(0))`) | PASS 31/31 |
| `a_cancel_still_on_the_way_holds_back_the_next_command_and_does_not_hit_it` (`rust/tests/postgres_cancel_lost.rs`, PostgreSQL thật qua proxy `Mode::Delay`) | FAIL 10/10 (`canceling statement due to user request` ở lệnh kế) | PASS 30/30 |

- Code cũ được chạy trên bản sao crate trong thư mục tạm (đã xoá); không sửa code production trong repo. 7 test cũ của `postgres_cancel_lost` pass cả với code cũ.

### Proxy `forward`
- Đã kiểm chứng bằng cùng code production mới, 7 test cũ: proxy cũ 81,46 s, proxy đã sửa 51,43 s (bớt 30 s = 6 test x 5 s). Chạy riêng: `closed_at_once` 9,20 → 4,23 s, `held_silent` 14,21 → 9,22 s, `commit_blocked` 3,19 → 3,24 s (mọi yêu cầu huỷ bị đóng, không đi qua `forward`).
- Không đổi assert nào.

### Kiểm
- `cargo fmt --all --check` PASS; `cargo clippy --all-targets -- -D warnings` PASS.
- `s3b-check verify --only rust --require-db`: ĐẠT (271 s; 55 target, 2188 pass, 0 fail, 6 ignored, 0 skip).
- `verify --only rust --base origin/SP-22/release --skip-tests`: ĐẠT. CẢNH BÁO "File Rust đổi có test" (`bench_alloc.rs`, `lib.rs`) và "Test cũ không bị sửa" là thay đổi có sẵn của branch; phần của lượt này ở `postgres_cancel_lost.rs` chỉ đổi dòng `use std::net` và chỗ dựng `Proxy`.
- TLS: `cancel_over_tls` (2 mode) pass trong 0,43 s, tức server đóng connection huỷ ngay dù driver không gửi FIN. Không có test tất định riêng cho nhánh TLS (dùng chung `poll_shutdown` với nhánh đã test).
- Coverage: không có `cargo llvm-cov`.
- Môi trường: bật `s3b-test-mssql` bằng `s3b-check env up --profile mssql` cho `verify`, xong đã `docker stop` (về trạng thái dừng như trước). Cổng 10032 hoạt động bình thường; không restart container nào.
- `s3b-check recheck` đã chạy (ghi `tools/vscode-ra-recheck/.signal`); VS Code sẽ chạy lại flycheck.
