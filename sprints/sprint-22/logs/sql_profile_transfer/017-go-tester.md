# go-tester — SP-22/sql_profile_transfer — RG-B1-01, RG-B1-02 (T1, T2, lint) — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: 016-code-reviewer.md, 015-verifier.md
- Tiếp tục từ: không có
## Cần xử lý
Không có lỗi cho go-backend.

## Kết quả
Chế độ: vòng sửa. Chỉ sửa test và testdata.

- T1 xong: `newTestModule` (profile) và `newFileHarness` (db) dùng `keyring.MockInit()`, bỏ `t.Skip` và import `portable`. Hai file này không còn SKIP khi chạy không tag; `-tags portable` vẫn PASS (profile, db, utils).
- T2 xong: 15 file trong `internal/modules/profile/testdata/` do `exportTo` của `origin/SP-22/release` (4161bf68) sinh ra, từ bản `git archive` ở scratchpad. Đủ 10 authType; static, assumeRole, minioAssumeRole, minioLdap, minioCert có thêm bản `-secret`. Secret giả, endpoint localhost, đường dẫn tương đối không tồn tại, mật khẩu `correct-horse`. Không tạo lại các file này bằng code hiện tại.
  - `TestImportBaseCommitFiles` (mới): so profile, secret đã giải mã, PFS001/PFW001 và `fields`; xuất lại rồi so tập khoá JSON (gồm `authConfig`, `secret`) và nội dung secret giải mã.
  - Thử đổi thứ tự AAD trong bản scratch: 5 case `-secret` FAIL; `TestExportImportRoundTrip` vẫn PASS.
- Lint (12 lỗi của verifier): đổi CRLF sang LF (`.gitattributes` eol=lf) và ngắt dòng dài trong hai file test; assert giữ nguyên.
- `s3b-check verify --only go --base origin/SP-22/release`: ĐẠT (go vet, go build, go test, golangci-lint PASS). CẢNH BÁO còn lại như 015 (`db_handler.go`, `module.go` không có test cùng tên; test FE cũ bị sửa, ngoài lớp Go).

### Test Go
| File | Package | Thay đổi |
|---|---|---|
| internal/modules/profile/submodule_file_mng_test.go | profile | sửa: harness, ngắt dòng; thêm `TestImportBaseCommitFiles` (15 case) |
| internal/modules/profile/testdata/*.json | profile | tạo 15 file |
| internal/modules/db/submodule_profile_file_mng_test.go | db | sửa: harness, ngắt dòng |

### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-B1-01 | `TestImportBaseCommitFiles`, `TestImportProfileUniqueName` | PASS |
| RG-B1-02 | `TestImportBaseCommitFiles`, `TestExportImportRoundTrip`, `TestExportTo` (profile) | PASS |
| RG-B1-03 | `TestImportProfileFailures` | PASS |
| RG-B1-04 | test trong `internal/pkg/utils` | PASS |
| RG-B2-01 | `TestCreateDbProfileAllProviders` | PASS |

Coverage package (không tag): profile 55,9%, db 14,5%, utils 22,8%.

Ngoài phạm vi (có sẵn): `submodule_conn_mng_test.go` và `submodule_profile_mng_test.go` của package `db` vẫn `t.Skip` khi không có `-tags portable`, nên các test đó không chạy trong `verify`.
Chưa làm: T3, T4, B1, B2 (mức low, không được giao).
