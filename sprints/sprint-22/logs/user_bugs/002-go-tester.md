# 002 go-tester (đỏ, B1)

- Test Go (package `S3Browser/internal/modules/db`, chạy với `-tags portable`; không có tag thì `t.Skip`):
  - `internal/modules/db/submodule_profile_mng_test.go` (tạo): helper `newHarness`/`fakeNative`; RG: `TestProfileCreateUpdateStoresConfig` (RG-B1-01), `TestConnectInputSavePassword` (RG-B1-02). Mới: `TestValidateConfigIgnoresNoPassword`, `TestCreateIgnoresNoPasswordFromInput`, `TestConnectInputNewProfileNoPasswordFlag`, `TestConnectInputStoredProfileNoPasswordFlag`, `TestUpdateNoPasswordFlag`.
  - `internal/modules/db/submodule_conn_mng_test.go` (tạo): RG `TestConnectOpenFailedKeepsProfile` (RG-B1-03). Mới: `TestConnectOpenFailedClearsNoPassword`, `TestConnectCanceledKeepsNoPassword`, `TestConnectOpenFailedWithoutFlagLeavesConfig`, `TestTestDbConnectionDoesNotWriteFlag`.
- RG chạy riêng trước khi thêm test mới: PASS. Test mới: FAIL không biên dịch (`DbProfileConfig.NoPassword` chưa có).
- Native giả (`fakeNative`) thay Redis Docker của plan.
