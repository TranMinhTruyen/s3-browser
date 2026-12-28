# code-reviewer — SP-22/sql_profile_transfer — B1, B2, F1, F2 (RG-B1-01..04, RG-B2-01, RG-F1-01) — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có
## Cần xử lý
Code production đúng plan, không có phát hiện từ `medium` trở lên. Hai phát hiện chặn đều nằm ở test Go.

### T1 [medium] Test hồi quy Go của export/import bị SKIP trong `verify`, kết quả xanh giả
- Vị trí: [submodule_file_mng_test.go:32](../../../../internal/modules/profile/submodule_file_mng_test.go#L32), [submodule_profile_file_mng_test.go:41](../../../../internal/modules/db/submodule_profile_file_mng_test.go#L41)
- Vấn đề: `newTestModule` và `newFileHarness` gọi `t.Skip` khi không có `-tags portable`. `s3b-check verify` chạy `go test -count=1 ./...` (`tools/s3b-check/src/verify.rs`, hàm `go_test`), không có tag. Skip không làm FAIL.
- Kịch bản: đã chạy `go test -count=1 -v ./internal/modules/profile ./internal/modules/db`: hai package `ok`, nhưng `TestExportTo` (cả hai), `TestImportProfileFailures`, `TestImportProfileUniqueName`, `TestCreateDbProfileAllProviders`, `TestExportDropsNoPassword`, `TestImportDbProfile*` đều SKIP; `TestExportImportRoundTrip` báo PASS chỉ vì subtest bên trong skip. RG-B1-01..03, RG-B2-01 và test B2 không được kiểm. Với `-tags portable` cả ba package PASS.
- Phương án sửa: dùng keyring giả trong bộ nhớ của `github.com/zalando/go-keyring` v0.2.9 (đã có trong `go.mod`), bỏ skip ở hai harness mới:
  ```go
  // trước
  if !portable.Enabled {
      t.Skip("cần -tags portable ...")
  }
  // sau
  keyring.MockInit() // khoá nằm trong bộ nhớ, không đụng keyring của máy
  ```
  Đặt trước `utils.NewKeyManager`. Thêm import `github.com/zalando/go-keyring`, bỏ import `portable`, sửa comment của harness. Khi có tag `portable`, KeyManager vẫn ghi cạnh exe test như hiện nay.
- Phương án khác: thêm lượt `-tags portable` vào `s3b-check verify`; phải đổi công cụ chung, ngoài phạm vi branch.
- Test cần sửa: chỉ hai harness trên, assert giữ nguyên.
- Tiêu chí xong: `go test -count=1 -v ./internal/modules/profile ./internal/modules/db` không còn SKIP nào từ hai file này; chạy với `-tags portable` vẫn PASS.
- Agent sửa: go-tester

### T2 [medium] RG-B1-01 không dùng file S3 tạo từ commit gốc, không chứng minh định dạng và AAD không đổi
- Vị trí: [submodule_file_mng_test.go:84](../../../../internal/modules/profile/submodule_file_mng_test.go#L84) `TestExportImportRoundTrip`
- Vấn đề: plan đòi "file S3 tạo từ commit gốc, mỗi `authType` một file, có và không secret". Test xuất rồi nhập bằng cùng một code. Chỉ có `static`, `minioLdap`, `anonymous`, `defaultChain`, `minioCert`; thiếu `sharedProfile`, `assumeRole`, `sso`, `minioAssumeRole`, `minioOidc`. RG-B1-02 "JSON cùng cấu trúc" chỉ kiểm ba khoá gốc `format`, `version`, `profile`.
- Kịch bản: đổi thứ tự AAD, tham số KDF hay tên field JSON ở cả hai chiều → test vẫn PASS, còn file người dùng đã xuất từ bản trước không nhập được (PFE013).
- Phương án sửa:
  1. Giải nén code gốc ra scratchpad bằng `git archive 4161bf68 | tar -x -C <scratchpad>/base` (chỉ đọc repo). Trong bản đó viết test tạm gọi `exportTo` cho 10 `cnst.Auth*`, mỗi loại một file không secret và một file có secret nếu loại đó có secret; secret giả, endpoint `localhost`, mật khẩu `correct-horse`.
  2. Chép file vào `internal/modules/profile/testdata/<authType>[-secret].json`.
  3. Thêm `TestImportBaseCommitFiles` dạng bảng: nhập từng file bằng code hiện tại, so `Provider`, `Endpoint`, `Region`, `AccessKey`, `PathStyle`, `AuthType`, `AuthConfig` và secret đã giải mã; assert `PFS001`, hoặc `PFW001` khi file trỏ đường dẫn không tồn tại.
  4. Trong cùng test, xuất lại profile vừa nhập và so tập khoá JSON (gốc, `profile`, `secret`) với fixture; không so giá trị salt, nonce, ciphertext. Với loại bị xoá đường dẫn, bỏ các khoá đường dẫn khỏi phép so.
- Phương án khác: không có; đọc code thấy AAD không đổi nhưng test vẫn không giữ được điều đó về sau.
- Tiêu chí xong: đủ 10 `authType`; đổi thử một phần tử AAD trong bản scratch thì `TestImportBaseCommitFiles` FAIL; PASS không cần `-tags portable` (sau T1).
- Agent sửa: go-tester

### low
- B1 [low] [submodule_profile_file_mng.go:300](../../../../internal/modules/db/submodule_profile_file_mng.go#L300) và dòng 312: stat trên đường dẫn đã `ExpandHome`, nhưng `submodule_conn_mng.go:143,147` truyền nguyên `~` cho driver và không thấy chỗ mở rộng trong `rust/`. File chứa `~/x.db` hay `~/ca.pem` nhập xong không có DBW002 mà kết nối lỗi (chưa chạy thử kết nối) → bỏ `ExpandHome`, stat thẳng `cfg.FilePath`, `cfg.CaFile`; thêm case `~/<file có thật trong home giả>` mong đợi DBW002. Agent: go-tester, go-backend.
- B2 [low] [submodule_profile_file_mng.go:200](../../../../internal/modules/db/submodule_profile_file_mng.go#L200): `readFile` unmarshal cả struct trước khi xét `format`/`version`; file version 2 có field đổi kiểu ra DBE029 thay vì DBE030 (plan B2 bước 3: "đọc phần đầu file") → unmarshal trước vào struct chỉ có `Format`, `Version`, kiểm, rồi mới unmarshal đủ. Agent: go-tester, go-backend.
- Q1 [low] [SqlHeaderButtonGroup.tsx:33](../../../../frontend/src/pages/sql/navbar/SqlHeaderButtonGroup.tsx#L33) và dòng 50: `addIfImported`, `releaseImporting` là helper dùng một chỗ, tách ra vì coverage → `if (profile) addImported(profile);` trong `importFromFile`, `try { await importFromFile(); } finally { importing.current = false; }` trong handler. Chỉ làm nếu coverage vẫn đạt ngưỡng. Agent: react-frontend.
- Q2 [low] [ExportProfileModal.tsx:68](../../../../frontend/src/components/modals/profileFile/ExportProfileModal.tsx#L68), [ImportPasswordModal.tsx:51](../../../../frontend/src/components/modals/profileFile/ImportPasswordModal.tsx#L51): ép kiểu `getSignal() as AbortSignal` che `undefined` → khai báo `signal?: AbortSignal` ở props `onExport`/`onImport`, bỏ ép kiểu, thống nhất `ConnectionProfiles.tsx`. Agent: react-frontend.
- T3 [low] [submodule_profile_file_mng_test.go:163](../../../../internal/modules/db/submodule_profile_file_mng_test.go#L163): RG-B2-01 chỉ so `Config` cho SQLite → so `out.Body.Config` với `in.Config` cho cả 7 provider. Agent: go-tester.
- T4 [low] `internal/modules/db/submodule_profile_file_mng_test.go`: thiếu case hộp thoại lưu trả lỗi → DBE027 (bên S3 đã có) → thêm vào `TestExportTo`. Agent: go-tester.
- T5 [low] `ConnectionProfiles.test.tsx`, `DbProfiles.test.tsx`: `profile: expect.objectContaining({ id, name })` không bắt được việc truyền thừa cả profile → so `{ id, name }` đúng bằng nếu code truyền đúng hai field; nếu không thì giữ. Agent: react-tester.

**Kế hoạch sửa**
1. go-tester: T1, rồi T2; làm kèm T3, T4 vì cùng file.
2. go-tester viết test đỏ cho B1, B2, sau đó go-backend sửa (không bắt buộc).
3. react-frontend: Q1, Q2; react-tester: T5 (không bắt buộc).
- Báo cho planner trước: không có
- Cần người dùng quyết trước: không có
- Bỏ qua được: B1, B2, Q1, Q2, T3, T4, T5

## Kết quả
- Checklist review:
  - Secret không nằm trong file khi không chọn kèm, không log secret, lỗi thì không có profile mới: đạt theo code. Test tương ứng PASS với `-tags portable`.
  - Định dạng và AAD của file S3 không đổi: đạt theo đọc code; test chưa chứng minh (T2).
  - Schema DB, KeyManager, `password_cipher.go`: không đổi.
- `notifyNoBackend`/`noBackend`: không còn trong `frontend/src` (git grep).
- Binding có `ExportDbProfile`, `ChooseDbImportFile`, `ImportDbProfile`. 7 locale đủ 10 mã mới.
- RG-F1-01: đã diff hai test modal với bản ở HEAD; assert giữ nguyên, chỉ đổi props và mock theo plan. Hai case `savedSecrets` rỗng/undefined gộp thành `hasSecret: false`, phần tính `hasSecret` kiểm ở `ConnectionProfilesExport.test.tsx`.
- Lệnh đã chạy: `go test` profile, db, utils với `-tags portable` PASS; profile, db không tag `ok` nhưng SKIP như T1. Không chạy vitest, lint, build. Coverage `SqlHeaderButtonGroup.tsx` chưa đo lại sau khi tách `addIfImported`, để verifier đo.
- Vấn đề có sẵn: `internal/modules/db/submodule_profile_mng_test.go:83` có cùng kiểu skip, nên các test hồi quy `noPassword` cũ cũng không chạy trong `verify`. Có thể sửa bằng cùng cách T1, nhưng đây là test cũ ngoài phạm vi branch.
- Cần cập nhật CLAUDE.md: không. Đề xuất người dùng thêm vào `docs/conventions/testing.md` §Go: test cần KeyManager dùng `keyring.MockInit()`, không skip theo tag.

**Kết luận**: CHƯA ĐẠT (T1, T2)
