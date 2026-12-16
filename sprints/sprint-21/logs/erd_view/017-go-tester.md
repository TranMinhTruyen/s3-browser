# 017 go-tester — F29 (Go): GetAllDbProfileOutput.ConnectedIds
- go test -count=1 -cover ./internal/modules/db/: PASS (3 test); go vet: sạch; -race không chạy được (không có gcc/cgo).
- Test tạm (đã xoá) submodule_profile_mng_regression_test.go, SQLite in-memory + app Wails thật + native giả:
  - TestRegGetAllConnectedIds: chưa kết nối -> JSON `"connectedIds":[]`; thêm main a,c -> {a,c}; disconnect a -> {c}; delete c -> `[]`; thứ tự hồ sơ a,b,c giữ nguyên.
  - TestRegGetAllErrors: config JSON hỏng và bảng bị drop -> Result=false, DBE012.
  - TestRegGetAllConcurrent: 8 goroutine x 50 vòng getAll/connectedIds/removeProfile/ghi mains -> không khoá chết (20s).
- Đã xoá file test: git status không còn *_test.go. Lỗi cho go-backend: không.
- Không test được: connect thật (cần DLL native), nên mains được gán trực tiếp.
