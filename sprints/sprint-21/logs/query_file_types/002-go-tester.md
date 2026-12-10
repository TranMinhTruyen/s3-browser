# go-tester — SP-21/query_file_types — B5 — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Lỗi cho go-backend: không có. Cần hỏi người dùng: không có.
## Kết quả
- go test (không -race vì thiếu cgo) + go vet `./internal/modules/db/`: PASS; coverage package 2.7% (chỉ phủ hàm đã đổi).
- Đã xoá file test tạm `internal/modules/db/submodule_sql_file_mng_regression_test.go`; `git status --porcelain -- '*_test.go'` rỗng.
### Test đã viết (để viết lại nếu cần)
- TestRegBuildSqlFilesDropped: 7 mục → 5 path đúng thứ tự, Skipped=2; nil → Paths rỗng không nil.
- TestRegIsQueryFile: 5 đuôi + hoa thường true; csv, không đuôi, rỗng, `.sql.bak` false.
- TestRegGroupOf: rỗng/lạ/`MONGODB` → sql; mongodb → .js; redis → .redis.
- TestRegWithDefaultExt (RG-B5-01): ""→""; q→q.sql; q.sql, q.SQL giữ; mongodb q→q.js; redis q.txt giữ, q→q.redis.
- TestRegLabelOr: rỗng → fallback; có nhãn giữ nhãn.
- TestRegDropOutput (RG-B5-02): fake context; sql → payload; vùng khác/nil target/nil attributes/không file → false; chỉ file bị bỏ → Skipped=1; trộn.
### Không test được
- chooseFiles/chooseSavePath (hộp thoại native Wails, nhánh huỷ/DBE013): verifier phủ bằng VF-QFT-M1, M2 theo plan.
## Tiến độ
- B5: 6 test, PASS, đã xoá file tạm.
<!-- end -->
