# go-backend — SP-22/user_bugs — B1
- Trạng thái: XONG
- Phản hồi log: 002-go-tester.md, 005-rust-native.md (không đổi API)

## Thiết kế
- `submoduleConnMng.setNoPassword(stored, value) (sqlc.DbProfile, error)` — vào: hồ sơ + cờ; ra: hàng mới (không đổi thì trả nguyên, không ghi). Đặt ở conn mng vì `connect` và profile mng đều cần, và conn mng đã có `q`. +~25 dòng.
- `prepare` tính cờ cho `update`: giữ khi provider/host/port/username không đổi và không có secret mới.

## Đã làm
- `models/db/db_profile_input.go`: `DbProfileConfig.NoPassword` (`noPassword,omitempty`).
- `submodule_profile_mng.go`: `prepare` giữ/xoá cờ; `connectInput` ghi cờ sau khi mở thành công (hồ sơ mới sau `create`, hồ sơ cũ sau `savePassword`); lỗi ghi cờ chỉ Warn. `validateConfig` không chép cờ (sẵn nhờ dựng struct mới).
- `submodule_conn_mng.go`: `setNoPassword`; `connect` mở lỗi và `ctx.Err()==nil` thì xoá cờ. `TestDbConnection` không ghi cờ.

## Kết quả
- `go test -count=1 -tags portable ./internal/modules/db/...`: PASS. Không sửa `*_test.go`.
- Bindings: `go tool wails3 generate bindings ...`: THÀNH CÔNG; chỉ đổi `models/db/models.ts` (thêm `DbProfileConfig.noPassword?: boolean`).
- tsc: còn lỗi ở test FE của F2 (chưa làm), không liên quan B1.
- `s3b-check verify --only go --skip-tests`: FAIL 2 lỗi lint trong `submodule_profile_mng_test.go` (golines dòng 383; `fakeNative.lastOpen` unused). Cần go-tester sửa.
