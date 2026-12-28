# 009 go-tester (bổ sung, sửa lint)

- File sửa: internal/modules/db/submodule_profile_mng_test.go
  - Xoá `fakeNative.lastOpen` (unused, không nơi gọi).
  - Tách dòng dài (golines) ở test "sqlite không có cờ" và case "input gửi noPassword:false vẫn giữ cờ đang lưu".
- Hành vi test giữ nguyên.
- `go test -count=1 -tags portable ./internal/modules/db/...`: PASS.
- `s3b-check verify --only go --skip-tests`: golangci-lint PASS. Các dòng "Test cũ không bị sửa" (FE/Rust) thuộc phần ngoài Go, verifier đối chiếu với plan.
