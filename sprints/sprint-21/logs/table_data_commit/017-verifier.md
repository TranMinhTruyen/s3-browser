# verifier — SP-21/table_data_commit — verify vòng 1 — 2026-12-10
- Trạng thái: XONG (s3b-check ĐẠT; Verify Playwright còn 1 case KHÔNG ĐẠT do spec)
- Phản hồi log: không có
## Cần xử lý
- VTDC-1 (planner): `sprints/sprint-21/verify/table_data_commit/verify.spec.mts:357` `dialog.getByLabel(t(MODAL, 'form.label.readOnly'), { exact: true }).check()` không khớp phần tử nào (label Mantine Switch chứa cả mô tả; input là `role="switch"`, `getByLabel` exact = 0 kết quả), `.check()` không có timeout nên treo tới hết 240 s của VF-TDC-05, ảnh `-small/-medium/-large` không được tạo. App đúng: bản sao đổi dòng này thành `getByRole('switch').check({ timeout: 10_000 })` chạy ĐẠT cả 3 cỡ (Commit disabled, tooltip "The profile is read-only." trong khung nhìn; ảnh trong scratchpad `dbg2/out/VF-TDC-05-*.png`, không nằm trong repo). Sửa spec rồi chạy lại `-g VF-TDC-05`.
- VTDC-2 (ghi nhận, không phải lỗi code): lần chạy đầy đủ đầu VF-TDC-06 lỗi chờ node `public` của DB `postgres` 10 s, chạy lại 2 lần ĐẠT (chập chờn, xuất hiện ngay sau VF-TDC-05 treo/đóng browser).
- VTDC-3 (người dùng/orchestrator): `Edit` cập nhật bảng kết quả cuối `scenario.md` bị classifier từ chối (không thử `Write`). Bảng vẫn trống; nội dung cần ghi nằm ở mục Kết quả bên dưới.
- Chưa kiểm được: VF-TDC-M1 (replica set Mongo, manual); nhánh transaction Mongo (rust-tester 014 cũng không chạy được, test-env chỉ standalone).
## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt / clippy / build DLL | PASS | |
| cargo test (`--require-db`, 6 driver Docker) | PASS | 243 s; không `#[ignore]` trong `*_commit.rs`; ignored còn lại là test mạng sẵn có (mssql/mysql/postgres `cần mạng`) và perf |
| FFI an toàn | PASS | |
| File Rust đổi có test | PASS | |
| go vet / go build / golangci-lint | PASS | sqlc diff không chạy (không đổi queries/schemas); không `*_test.go`; alias.go PASS |
| i18n 7 ngôn ngữ (key + placeholder), message code | PASS | DBE023–026, DBS001, DBW001 |
| tsc / oxlint / biome | PASS | |
| vitest | PASS | 204 file, 4720 test; không chập chờn lần này |
| console sạch | PASS | |
| knip | PASS | 7 dòng ở file không đổi |
| FE coverage ≥ 95% | PASS | `tableCommit.ts`, `TableDataView.tsx`, `useTableEdits.ts` đạt |
| Phần B wails3-bindings | PASS | không có snapshot nên bỏ bước 1; `tsc --noEmit` PASS (tool); `CommitTableChanges` có trong `dbhandler.ts`; class `CommitTableChangesInput/Output`, `CommitRowUpdate`, `CommitRowDelete` có trong `models/db/models.ts`; `db_handler.go` (17:27) cũ hơn bindings (17:29); chỉ `submodule_query_mng.go` (17:33) mới hơn, đây là file nội bộ không ảnh hưởng chữ ký handler. `bun run e2e:build` còn tự sinh lại bindings và build xong |
| `edit.commitUnsupported` / `edit.invalidJson` | PASS | không còn trong `frontend/src` |
| sqlite_perf (N14, ≤ +5%) | PASS | số đo hôm nay cùng máy, A/B xen kẽ 3 lượt: không WAL (bản sao tắt `ensure_wal`) `elapsedMs` median 13/15/13 ms, `s3b_call` 18,65/21,33/18,98 ms; hiện tại 13/13/13 ms, 18,72/18,58/18,63 ms. Mốc 001 (12 ms, 17,05 ms) lệch do tải máy (lần đo đơn đầu cho 15 ms, 21,07 ms; cùng hiện tượng với bản không WAL) |
| Test cũ phải pass nguyên trạng | PASS | `git diff` các file test cũ trong danh sách: không đổi (chỉ `rust/tests/unit/drivers/actor.rs` +1 dòng và `TableDataView.test.tsx` được phép) |
| Checklist verifier còn lại | PASS | `integral_decimal_text_into_integer_columns_is_written` có; `sqlite_commit` (N5b số đo huỷ <1 s, hết hạn 4,5–6,5 s ghi trong log rust-tester); `sqlite_wal` và RG-N14 trong cargo test PASS |
| VF-MRC-11 (`mongo_redis_connect`) | PASS | chạy lại ĐẠT (ảnh `VF-MRC-11*.png` được ghi đè) |
| Test chập chờn đã biết (mysql cancel 2 s, db_bench, sqlFormat) | không gặp | tất cả PASS lần đầu |

### Verify Playwright (app server mode, Docker đủ container)
| Case | Kết quả | Bằng chứng / ghi chú |
|---|---|---|
| VF-TDC-01 | ĐẠT | out/VF-TDC-01.png |
| VF-TDC-02 | ĐẠT | out/VF-TDC-02.png, VF-TDC-02-done.png |
| VF-TDC-03 | ĐẠT | out/VF-TDC-03.png, VF-TDC-03-done.png |
| VF-TDC-04 | ĐẠT | out/VF-TDC-04.png |
| VF-TDC-05 | KHÔNG ĐẠT | lỗi spec, xem VTDC-1; app đúng (bản sao đã sửa chạy ĐẠT) |
| VF-TDC-06 | ĐẠT | out/VF-TDC-06.png, VF-TDC-06-done.png (vòng đầu chập chờn, chạy lại 2 lần ĐẠT) |
| VF-TDC-07 | ĐẠT | out/VF-TDC-07.png, VF-TDC-07-done.png |
| VF-TDC-08 | ĐẠT | out/VF-TDC-08.png, VF-TDC-08-done.png |
| VF-TDC-09 | ĐẠT | out/VF-TDC-09.png, VF-TDC-09-done.png |
| VF-TDC-10 | ĐẠT | out/VF-TDC-10.png, VF-TDC-10-done.png |
| VF-TDC-11 | ĐẠT | out/VF-TDC-11.png |
| VF-TDC-M1 | MANUAL | replica set, chuyển người dùng |

Tổng: ĐẠT 9 (01–04, 06–11 = 10 case; tính 01,02,03,04,06,07,08,09,10,11), KHÔNG ĐẠT 1 (05), MANUAL 1. Thư mục `out/results2`, `out/results3` là output Playwright của lần chạy lại.
<!-- end -->
