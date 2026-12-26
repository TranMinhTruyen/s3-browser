# rust-tester — SP-22/mongo_documents — N3, N4 (bổ sung + V1) — vòng 2 — 2026-12-22
- Trạng thái: XONG; `verify` còn FAIL ở `cargo test` do V1 (chập chờn, có sẵn ở HEAD)
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/010-rust-native.md, 007-rust-native.md
- Tiếp tục từ: không có

## Cần xử lý
### Cần hỏi người dùng
**V1: `close_inside_a_transaction_with_a_big_cursor_is_fast::mysql` chập chờn, có sẵn ở HEAD 770c9bef, không do branch này. Xử lý thế nào?**
1. Tạo task sửa test (Recommended): nguồn dòng của cursor không đi qua tích 3 `information_schema.columns` (dòng đầu ra nhanh), giữ assert `close` < 3 giây, đặt lại hạn chờ thread biến mất theo số đo. Đây là đổi test cũ nên cần người dùng đồng ý.
2. Giữ nguyên test; verifier chạy lại khi đỏ và ghi là chập chờn.
3. Cho phép khởi động lại container `s3b-test-mysql` rồi đo lại (chưa chắc có tác dụng).

Lỗi cho rust-native: không.

## Kết quả

### V1: số đo
| Bản | Cách chạy | Kết quả |
|---|---|---|
| Cây hiện tại | hẹp, 3 lần | đỏ 3/3 (`hết hạn chờ: p2_close_*`), MariaDB qua |
| HEAD 770c9bef (`git archive` vào scratchpad) | hẹp, 3 lần | đỏ 3/3, cùng lỗi |
| HEAD, bản sao scratchpad có thêm in thời gian, hạn chờ nới 150 s | 3 lần | qua 3/3 |
| Cây hiện tại | `--workspace --no-fail-fast` | qua |

| Đo trên MySQL 8.4.13 | Lần 1 | Lần 2 | Lần 3 | MariaDB |
|---|---|---|---|---|
| Trang đầu (10 dòng) | 46,4 s | 45,8 s | 68,5 s | 45 ms |
| `close` | 2,00 s | 2,01 s | 2,01 s | 2,06 s |
| Thread cũ biến khỏi `processlist` sau `close` | 10,0 s | 10,1 s | 13,4 s | 2 ms |

- Trực tiếp: hạn `wait_until_gone` là 10 s (`rust/tests/mysql.rs:62`), server MySQL mất 10,0–13,4 s mới bỏ câu sau khi client đóng. `close` vẫn đạt ngưỡng < 3 s.
- Câu của test chậm ngay ở server: chạy bằng client `mysql` trong container, `limit 10` mất 45,6 s, `limit 1000` 46,8 s (`count(*)` của `information_schema.columns` = 3699, 12 ms).
- `processlist` trước và sau khi chạy: không có câu mồ côi; container healthy, CPU 0,4%, không khởi động lại hay xoá gì.
- Chưa xác định được: vì sao cùng ngày (log 007) và log `user_bugs/016` test này qua; vì sao server cần ~10 s mới nhận ra client đã đóng.

### Test thêm (`rust/tests/unit/drivers/mongodb/commit.rs`, 4 test, PASS)
| Test | Khoá hành vi |
|---|---|
| `save_path_stops_at_the_nesting_limit` | object, array: 127 cấp đọc được; 128 và 100.000 cấp trả `invalid JSON: recursion limit exceeded`, không tràn stack |
| `save_path_counts_scope_levels_toward_the_nesting_limit` | chuỗi `$code`/`$scope` lồng, cả hai thứ tự khoá |
| `save_path_counts_tag_levels_toward_the_nesting_limit` | cấp của giá trị thẻ (`$date`) cũng được đếm |
| `plan_reports_a_document_nested_too_deeply` | lỗi nằm ở đúng lệnh, lệnh khác vẫn dựng được |

MongoDB chỉ nhận 100 cấp nên giới hạn 127 không chặn document thật.

### Log 007: `bench_alloc.rs`, `lib.rs`
Không thêm test. `bench_alloc.rs` chỉ biên dịch khi bật feature `bench-alloc` (không nằm trong `default`, `verify` không bật), là bộ đếm cho example đo RAM, không đổi hành vi DLL. `lib.rs` chỉ chọn `GLOBAL` theo feature; bản mặc định vẫn là mimalloc, đã được build và toàn bộ test phủ. Ca `5e-324` (`plain_tag_numbers`) trong log 007 đã có test ở `unit/drivers/mongodb/shell.rs:1319`.

### Kiểm
- `--lib mongodb::commit`: 29/29.
- `cargo test --workspace --no-fail-fast`, `S3B_REQUIRE_DB=1`: 2180 PASS, 0 FAIL, 6 ignored, 0 skip.
- `s3b-check verify --only rust --require-db` (lần cuối): FFI, fmt, clippy, build PASS; `cargo test` FAIL chỉ ở V1 (tool dừng ở binary `mysql`); hai CẢNH BÁO như log 010. Lần `verify` trước đó FAIL thêm `cargo fmt` ở test mới, đã `cargo fmt`.
- Không sửa code production, golden, frontend.
