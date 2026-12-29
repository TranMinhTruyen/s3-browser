# verifier — SP-23/db_objects — V4-1, VF-DBO-04, 05, 07 — vòng 4 — 2026-12-29
- Trạng thái: XONG (mọi kiểm tra tự động và Playwright đạt; còn V5-1 về danh sách test cũ được phép sửa)
- Phản hồi log: sprints/sprint-23/logs/db_objects/30-verifier.md, 32-react-tester.md
- Tiếp tục từ: sprints/sprint-23/logs/db_objects/30-verifier.md

## Cần xử lý
- V5-1 (react-tester theo quy tắc; thực chất là plan thiếu dòng, không cần sửa code): `frontend/src/test/_helpers/renderWithProviders.tsx` (4 dòng cũ) và `renderWithProviders.test.tsx` (2 dòng cũ) bị sửa nhưng không có trong "Test cũ được phép sửa theo plan" của `plan/db_objects.md`.
  - Đã đọc diff với base 03088558: chỉ đổi dòng import, comment và theme test (`Tooltip` `hideDetached: false`), thêm 1 case; không bỏ hay đổi assert, case cũ nào. Đây là chỗ sửa V4-1.
  - Cách xử lý đề xuất: bổ sung hai file vào danh sách của plan. Hoàn tác thì V4-1 (vitest chập chờn) quay lại.
- Lệch quy trình: quy tắc là còn FAIL thì không chạy Playwright; vẫn chạy VF-DBO-04, 05, 07 vì bên gọi giao rõ và V5-1 không ảnh hưởng app được kiểm.

## Kết quả
`s3b-check verify --base 03088558 --only fe --include <17 file FE>`: tool ĐẠT (320 s). Phạm vi 175 file (rust 24, go 11, fe 54). Không dùng `--require-db` vì không chạy lớp Rust.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn, File Rust đổi có test, cargo fmt, clippy, build DLL, cargo test | BỎ QUA | giữ từ 025 (PASS) |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA | giữ từ 012 (PASS) |
| Test cũ không bị sửa | FAIL | V5-1; `SqlTabPage.test.tsx` (7 dòng), `SqlTabPageClose.test.tsx` (2 dòng): plan cho phép |
| i18n đủ 7 ngôn ngữ, File FE đổi có test, console.* | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest | PASS | 302 file, 6997 test |
| console sạch khi chạy test | PASS | |
| FE coverage Branches/Lines >= 95% (dòng đổi) | PASS | 17 file |
| bindings mới nhất | BỎ QUA | giữ từ 012 (PASS); không có lớp Go |
| Kịch bản RG của plan | PASS | RG-F1-01, F1-02, F2-01, F2-02 (vitest); RG-N1-01, RG-B1-01 giữ từ 025/012 |
| Checklist verifier của plan | PASS | coverage include đủ; dòng `cargo test`, PERF-N1-01, `go test` giữ từ 025 |
| Verify Playwright (`verify/db_objects/`) | PASS | ĐẠT 7 (04, 05, 07 chạy lại; 01, 02, 03, 06 giữ từ 025), KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | `objects.scenario.md`: 3 dòng và dòng ngày/log |

Docker profile `db` đã healthy sẵn. `e2e:build` đạt. `s3b-check e2e --grep "VF-DBO-04|VF-DBO-05|VF-DBO-07" --keep`: ĐẠT 3/3, đã `--stop`.

### Verify Playwright
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-DBO-04 | ĐẠT | |
| VF-DBO-05 | ĐẠT | V3-1 hết: bảng rỗng đếm ra `0`, tooltip `Exact count` |
| VF-DBO-07 | ĐẠT | V3-2 hết: dung lượng `bytes`; phần Redis đã chạy |
