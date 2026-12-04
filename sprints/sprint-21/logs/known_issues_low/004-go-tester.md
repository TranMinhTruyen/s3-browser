# go-tester — SP-21/known_issues_low — B1 — vòng 1 — 2026-12-03
- Trạng thái: XONG (PASS)
- Phản hồi log: không có
## Cần xử lý
Báo cho planner: không có. Lỗi cho go-backend: không có.
## Kết quả
- `go test -count=1 -cover ./internal/modules/db/` PASS (và `-count=5` PASS); `go vet` sạch. `-race` không chạy được: máy không có gcc (cgo).
- Coverage hàm: `closeAll` 100%, `tabConnOf` 86.4%; package 19.4% (chỉ chạy test hồi quy).
- Test tạm (đã xoá): `internal/modules/db/submodule_conn_mng_regression_test.go` (TestRegression_TabConnOf: RG-B1-01/02/03/04, closeTab giữa lúc open lỗi -> errTabClosed không close, closeAll đánh dấu pending), `submodule_profile_mng_regression_test.go` (TestRegression_Prepare, 9 case).
- Không test được: `openDatabase` chạy thật lúc `closeAll` (dùng `m.app.Context()` nil, không dựng được Wails App); chỉ kiểm closeAll đánh dấu `closed` cho `dbOpening` và không xoá map.
- RG-B1-01 gọi trực tiếp `tabConnOf` (không qua `queryMng.execute`).
- `git status --porcelain -- '*_test.go'` rỗng.
## Tiến độ
- B1 xong, đã xoá file test.
<!-- end -->
