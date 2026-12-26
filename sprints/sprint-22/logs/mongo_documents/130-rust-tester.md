# rust-tester — SP-22/mongo_documents — Huỷ SQL, task N5 (bổ sung) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: không có
- Log đã đọc: `129-rust-native.md`, `128-rust-tester.md`, `plan/sql_cancel.md`

## Cần xử lý
- Cho orchestrator: PERF-N5-01 vẫn vượt ngưỡng 3% theo log 129 (sqlite +5%, postgres +4%, nhiễu giữa hai bản build khoảng 10%); lượt này không đo lại.
- Cho rust-tester (N7): golden SQLite đang là `"wrote": false` cả với script ghi (đúng bước 8 của N5); N7 tính `wrote` thì sinh lại golden.
- Lỗi cho rust-native: không có.

## Kết quả
- `verify --only rust --require-db --base origin/SP-22/release` (có bật SQL Server): ĐẠT, `cargo test` PASS (338 s), fmt, clippy, build DLL, FFI PASS. Không đếm được số `ignored` (log chi tiết bị lượt `--skip-tests` sau đó ghi đè); DB thiếu thì đã fail do `S3B_REQUIRE_DB=1`.
- Thêm 4 test trong lúc lượt đó đang chạy, nên chạy lại riêng: `--lib cancel_wait` 36/36; `verify --only rust --skip-tests` ĐẠT.
- Coverage: không đo được (máy không có `cargo llvm-cov`).
- Cảnh báo của verify "Test cũ không bị sửa": phần của lượt này là `postgres.rs`, `postgres_tls.rs`, golden SQLite (lý do dưới); các file khác trong danh sách là diff sẵn có của branch.

### Đã làm
| Mục log 129 | Xử lý | Lý do |
|---|---|---|
| 1 | Nối `#[path]` cuối `drivers/cancel_wait.rs`; 32/32 test chạy lần đầu đều pass | |
| 2 | `cancelled_fetch_of_an_execute_cursor_returns_the_page_that_arrived`: thêm `server.reply(Reply::Done)` | Server giả không kết thúc câu đã huỷ, nên fetch thứ hai chờ probe quá 10 s; assert giữ nguyên |
| 3 | `postgres.rs` (`cancel_while_peeking_...`, `cancel_cycle`), `postgres_tls.rs` (`cancel_over_tls_...`): lỗi request `cancelled` thành `ok` + mã câu, `wrote` false | Hợp đồng: `execute` đã bắt đầu luôn trả `ok`; peek: `["cancelled","notRun"]` |
| 4 | Sinh lại golden SQLite (`S3B_UPDATE_GOLDEN=1`), diff chỉ thêm `"wrote": false` | Plan: chưa huỷ thì phản hồi chỉ khác thêm `wrote` |
| thêm | 4 test cho `failed_statement`, `cancel_last`, `committed_write` | Hàm rust-native thêm, chưa có test trực tiếp |

### Kịch bản hồi quy
| Mã | Kết quả |
|---|---|
| RG-N5-01 | PASS |
| RG-N5-02 | PASS |
| RG-N5-03 | PASS |

### File test đã sửa / thêm (lượt này)
`rust/tests/{postgres,postgres_tls}.rs`, `rust/tests/golden/sqlite/*.json` (11 file), `rust/tests/unit/drivers/{cancel_wait,postgres/actor}.rs`; `rust/src/drivers/cancel_wait.rs` chỉ 3 dòng nối test.

Container: chỉ bật `s3b-test-mssql`, đã dừng. `s3b-check recheck`: đã chạy.
