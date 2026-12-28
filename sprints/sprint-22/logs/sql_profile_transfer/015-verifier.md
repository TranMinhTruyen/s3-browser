# verifier — SP-22/sql_profile_transfer — B1, B2, F1, F2 — vòng 1 — 2026-12-22
- Trạng thái: XONG (có FAIL)
- Phản hồi log: 006-go-tester.md, 009-e2e-writer.md, 013-react-tester.md
- Tiếp tục từ: không có
## Cần xử lý
- golangci-lint FAIL, 12 lỗi, đều ở file test Go mới. Agent nên sửa: go-tester.
  - goimports: `internal/modules/db/submodule_profile_file_mng_test.go:1`, `internal/modules/profile/submodule_file_mng_test.go:1`.
  - lll (>120 cột): `internal/modules/db/submodule_profile_file_mng_test.go:386`, `:389`; `internal/modules/profile/submodule_file_mng_test.go:122`, `:137`, `:159`, `:344`, `:346`, `:352`, `:354`, `:377`.
  - golangci-lint 2.12.2 (built go1.26.6) chạy được trong `s3b-check`, nên go-tester chạy lại được lint để tự kiểm.
- vitest trong `s3b-check`: 1/5713 FAIL do timeout 5000ms, `frontend/src/test/pages/sql/modals/dbProfile/DbProfileModal.test.tsx` "saves a PostgreSQL profile through CreateDbProfile...". Chạy riêng file: 103/103 PASS. File ngoài phạm vi, không đổi; flake khi máy tải (pitfalls 2026-11-16). Không giao sửa.
- Verify Playwright: BỎ QUA, chờ sửa FAIL của s3b-check. `scenario.md` giữ nguyên.
- Lưu ý: `go test` của `s3b-check` không dùng `-tags portable`, nên phần lớn test của `modules/db`, `modules/profile` bị `t.Skip` ở lần chạy đó. Đã chạy lại 3 package với `-tags portable`: PASS, 0 SKIP.
- Lưu ý: `frontend/out/probe.png` (chưa track, 2026-12-21 17:35), không thuộc plan, không rõ agent nào tạo; cần orchestrator xem trước khi commit.
## Kết quả
Lệnh: `s3b-check verify --base origin/SP-22/release --require-db --include <hai modal, SqlHeaderButtonGroup, DbProfiles, dbProfileStore>`.
- PASS: alias.go, message code 7 ngôn ngữ, i18n, File FE đổi có test, console, tsc, oxlint, biome, knip, console khi test, coverage (9 file), go vet, go build, go test.
- FAIL: vitest (flake ở trên), golangci-lint.
- CẢNH BÁO: "File Go đổi có test" (`db_handler.go` chỉ chuyển tiếp 1 dòng, `module.go` nối submodule, test qua `submodule_profile_file_mng_test.go`): chấp nhận. "Test cũ không bị sửa": 6 file đều nằm trong danh sách được phép của plan: chấp nhận.
- `SqlHeaderButtonGroup.tsx`: coverage nhánh 8/8 (lần trước 7/8).
- Bindings (Phần B): 3 hàm mới có trong `dbhandler.ts`, không import `@wails` nào thiếu, không có snapshot; `module.go`, `submodule_profile_file_mng.go` mới hơn bindings nhưng handler và model không đổi sau khi sinh.
- RG: RG-B1-01..04, RG-B2-01 PASS (`-tags portable`), RG-F1-01 PASS (vitest).
- Checklist verifier: đạt cả 3 dòng.
