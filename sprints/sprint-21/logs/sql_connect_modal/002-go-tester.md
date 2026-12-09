# go-tester — SP-21/sql_connect_modal — B7, RG-B7-01..03 — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/sql_connect_modal/001-go-backend.md
## Cần xử lý
Lỗi cho go-backend: không có. Cần hỏi người dùng: không có.
## Kết quả
- go test (không -race, môi trường thiếu cgo): PASS, 31 test/subtest, coverage package db 28.8%; go vet: chỉ cảnh báo trong test tạm (sync.Once), đã xoá cùng test.
- Đã xoá file test tạm: CÓ (`git status --porcelain -- '*_test.go'` rỗng).
- File tạm (đã xoá): internal/modules/db/submodule_profile_mng_regression_test.go, submodule_conn_mng_regression_test.go.
- Dựng test: keyring.MockInit + NewKeyManager; SQLite file tạm + RunMigrations; application.New(Options{}); nativeCaller giả ghi lời gọi open/close.
- Kịch bản (tên test): TestRegressionConnectInputNew (savePassword false/true, host rỗng DBE010, openFailed DBE016 không thêm hàng, ctx huỷ sau open → close + Result=false, create lỗi → close + DBE010, sqlite không secret), TestRegressionConnectInputStored (không lưu/lưu mật khẩu, đã kết nối không open, id lạ DBE012, secret rỗng dùng secret đã lưu, openFailed hàng không đổi), TestRegressionTestInput (open rồi close, mains không đổi; openFailed; id dùng config đã lưu; config lỗi/provider lạ DBE010; ctx huỷ im lặng), TestRegressionSavePassword, TestRegressionB7_01ConnectDb (postgres/mysql/sqlite/lần 2/song song), TestRegressionB7_02ConnectDbErrors, TestRegressionB7_03ProfileSecrets.
| Mã RG | Kết quả |
|---|---|
| B7 | PASS |
| RG-B7-01 | PASS |
| RG-B7-02 | PASS |
| RG-B7-03 | PASS |
- Coverage hàm mới: configParams 81.8, attach 100, inputParams 89.5, paramsFail 66.7, connectInput 93.5, savePassword 75.0, testInput 96.0; Module.ConnectDbWithInput/TestDbConnection 0% (chỉ chuyển tiếp, không test riêng).
- Không test được: `-race` (thiếu cgo); lỗi mã hoá trong savePassword; handler `DbHandler` (chỉ chuyển tiếp).
## Tiến độ
- Viết 2 file test tạm, chạy go test PASS, xoá file, git status sạch.
<!-- end -->
