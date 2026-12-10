# verifier — SP-21/table_data_commit — verify vòng 2 (sau vòng sửa 1) — 2026-12-10
- Trạng thái: XONG (tất cả ĐẠT; không còn lỗi)
- Phản hồi log: sprints/sprint-21/logs/table_data_commit/017-verifier.md, 018-code-reviewer.md
## Cần xử lý
- Không có lỗi.
- Ghi nhận (VTDC-2 của vòng 1 không tái diễn): VF-TDC-06 không chập chờn lần này, chạy đầy đủ cả bộ một lần ĐẠT.
- Theo Q25, bảng kết quả chỉ ghi ở log này, không sửa `scenario.md`.
- Chưa kiểm được: VF-TDC-M1 (manual, replica set qua UI, chuyển người dùng). Nhánh transaction Mongo đã được test tự động bằng `mongo-rs`.
## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt / clippy / build DLL | PASS | |
| cargo test (`--require-db`) | PASS | tool 151 s; 0 failed |
| FFI an toàn | PASS | |
| File Rust đổi có test | PASS | |
| N16 `postgres_commit` | PASS | 18 test, có `values_longer_than_the_column_fail_instead_of_truncating`, 0 ignored |
| N17 `sqlite_commit` | PASS | 27 test, có `untyped_primary_key_matches_integer_original_and_set_values_get_numeric_affinity`, `untyped_table_without_pk_deletes_...` |
| N18 `sqlite_wal` | PASS | 9 test; `open` khi file bị giữ read transaction: 1,43 ms (< 1.000 ms) |
| N19 `mssql_commit` | PASS | 21 test, 0 ignored |
| T1 `mongo_commit` (mongo-rs healthy) | PASS | 14 test gồm 4 case `replica_*` chạy thật (cancel, commit atomically, empty, failure rollback), 0 skip, 0 ignored |
| `cargo test --lib` (unit `commit.rs`) | PASS | 919 test |
| go vet / go build / golangci-lint | PASS | sqlc diff không chạy (không đổi queries/schemas); không `*_test.go` (file go-tester tạm đã xoá); alias.go PASS |
| B8 (go-tester regression) | PASS | theo log 021; `submodule_query_mng.go` chỉ đổi tham số `errorDetail`, chữ ký handler không đổi |
| i18n 7 ngôn ngữ (key + placeholder), message code | PASS | DBE023–026, DBS001, DBW001 |
| tsc / oxlint / biome | PASS | |
| vitest | PASS | 204 file, 4720 test; không chập chờn |
| console sạch | PASS | |
| knip | PASS | 7 dòng ở file không đổi |
| FE coverage ≥ 95% | PASS | 3 file đạt (`TableDataView.tsx`, `useTableEdits.ts`, `tableCommit.ts`) |
| Phần B wails3-bindings | PASS | không có snapshot (bỏ bước 1); `tsc --noEmit` PASS; `CommitTableChanges` có trong `dbhandler.ts`; vòng sửa không đổi chữ ký handler/model; `e2e:build` tự sinh lại bindings và build xong. Ghi chú: `find -newer frontend/bindings` liệt kê nhiều file Go vì mtime thư mục bindings, không dùng làm bằng chứng cũ (build lại bằng `e2e:build` ở bước Playwright) |
| `edit.commitUnsupported` / `edit.invalidJson` | PASS | không còn trong `frontend/src` |
| Test cũ phải pass nguyên trạng | PASS | file test đổi: `TableDataView.test.tsx`, `rust/tests/unit/drivers/actor.rs`, `rust/tests/mongo_common/mod.rs` (helper test, mới thêm cho mongo-rs); không file cũ nào khác đổi |
| Tester không sửa code production | PASS | |
| Test chập chờn đã biết | không gặp | tất cả PASS lần đầu |
| sqlite_perf | BỎ QUA | theo yêu cầu: N18 chỉ đổi `open` khi file chưa WAL |
| Verify Playwright | PASS | ĐẠT 11 (VF-TDC-01..11), KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 1 (M1) |
| VF-MRC-11 (`mongo_redis_connect`) | PASS | chạy lại 1 passed (ghi ra scratchpad, không đổi `out/` của branch kia) |
| Bảng kết quả `scenario.md` | BỎ QUA | Q25: chỉ ghi trong log |

### Verify Playwright (app server mode; Docker `db` + `mssql` + `mongo-rs` healthy; `bun run e2e:build` rồi chạy cả bộ, 11 passed, 1,3 phút)
| Case | Kết quả | Bằng chứng / ghi chú |
|---|---|---|
| VF-TDC-01 | ĐẠT | out/VF-TDC-01.png |
| VF-TDC-02 | ĐẠT | out/VF-TDC-02.png, VF-TDC-02-done.png |
| VF-TDC-03 | ĐẠT | out/VF-TDC-03.png, VF-TDC-03-done.png |
| VF-TDC-04 | ĐẠT | out/VF-TDC-04.png (chạy lại theo plan; toast DBE024 không lặp thông báo DB) |
| VF-TDC-05 | ĐẠT | out/VF-TDC-05-small.png, -medium.png, -large.png (đủ 3 cỡ; spec sửa `getByRole('switch', { name })` hoạt động, không cần phương án dự phòng) |
| VF-TDC-06 | ĐẠT | out/VF-TDC-06.png, VF-TDC-06-done.png (chạy lại theo plan; không chập chờn) |
| VF-TDC-07 | ĐẠT | out/VF-TDC-07.png, VF-TDC-07-done.png |
| VF-TDC-08 | ĐẠT | out/VF-TDC-08.png, VF-TDC-08-done.png |
| VF-TDC-09 | ĐẠT | out/VF-TDC-09.png, VF-TDC-09-done.png (chạy lại theo plan) |
| VF-TDC-10 | ĐẠT | out/VF-TDC-10.png, VF-TDC-10-done.png |
| VF-TDC-11 | ĐẠT | out/VF-TDC-11.png |
| VF-TDC-M1 | MANUAL | replica set qua UI, chuyển người dùng |

Đường dẫn ảnh tính từ `sprints/sprint-21/verify/table_data_commit/`. Log s3b-check đầy đủ: `%TEMP%\s3b-check\verify`.
<!-- end -->
