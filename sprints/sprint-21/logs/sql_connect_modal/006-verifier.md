# verifier — SP-21/sql_connect_modal — s3b-check + Playwright VF-SCM — vòng 2 — 2026-12-09
- Trạng thái: XONG (có lỗi)
- Phản hồi log: sprints/sprint-21/logs/sql_connect_modal/005-verifier.md
## Cần xử lý
- [sprints/sprint-21/verify/sql_connect_modal/verify.spec.mts:129](../../verify/sql_connect_modal/verify.spec.mts#L129): VF-SCM-04 KHÔNG ĐẠT ở bước dọn cuối case (`deleteProfile`, spec dòng 308), agent nên sửa: planner (spec sai, code đúng). Toàn bộ bước kiểm (modal điền sẵn, ô khoá, Connect, double click lần 2 kết nối thẳng không dialog) đã qua và ảnh `out/VF-SCM-04-modal.png`, `out/VF-SCM-04.png` đã sinh. Lỗi: hồ sơ đang kết nối nên `onClickDeleteProfile` (DbProfiles.tsx:136-141) hiện 2 confirm liên tiếp (C000003 ngắt kết nối, rồi C000002 xoá), spec chỉ bấm OK một lần; trace cho thấy menu `Disconnect` bị `isVisible()` (không chờ) trả false ngay sau right-click nên nhánh ngắt kết nối bị bỏ qua, và không có IPC `DeleteDbProfileById`. Ảnh lỗi: out/results/verify-modal-Connect-F17-F-08dbf-d-thì-lần-sau-kết-nối-thẳng/test-failed-1.png (dialog "confirm delete" còn mở). Sửa spec: ở cuối VF-SCM-04 gọi `disconnect(page, PG_PROFILE)` trước `deleteProfile`, và/hoặc `deleteProfile` chờ menu (`item.waitFor({ timeout })`) thay vì `isVisible()`.
- Không có lỗi cho agent code. Hồ sơ `VF SCM PostgreSQL` còn sót trong DB app server mode (case sau xoá theo tên khi chạy lại).
- VF-SCM-03 lần này ĐẠT với bước Disconnect cuối case (spec mới), VF-SCM-04 qua được điểm lỗi vòng trước.
## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt/clippy/build/test, FFI | BỎ QUA | Rust không đổi |
| go vet / go build / golangci-lint | PASS | |
| Không còn *_test.go | PASS | |
| alias.go | PASS | |
| bindings mới nhất | PASS | `ConnectDbWithInput`, `TestDbConnection` trong dbhandler.ts, `ConnectDbInput` trong models/db; tsc PASS |
| sqlc diff | BỎ QUA | không đổi queries/schemas |
| tsc / oxlint / biome | PASS | |
| i18n 7 ngôn ngữ, message code | PASS | |
| vitest | PASS | 203 file, 4692 test |
| console sạch | PASS | |
| knip | PASS | 7 dòng ở file không đổi |
| FE coverage ≥ 95% | PASS | 5 file đạt |
| Kịch bản RG | PASS | theo go-tester 002, react-tester 004 (không đổi code từ vòng trước) |
| Test cũ nguyên trạng | PASS | `dbProfileStore.test.ts` +107/-0, `dbProfileSchema.test.ts` +27/-0 |
| Checklist verifier của plan | PASS | |
| Verify Playwright | FAIL | ĐẠT 6, KHÔNG ĐẠT 1, BLOCKED 0, MANUAL 2 |
| Bảng kết quả `scenario.md` | BỎ QUA | theo yêu cầu bên gọi: không sửa scenario.md |

### Verify Playwright (chạy 2026-12-09; PG `s3b-test-postgres` healthy; server e2e do Playwright khởi động mới mỗi lần, `reuseExistingServer:false`, nên không giữ kết nối cũ)
| Case | Kết quả | Bằng chứng / ghi chú |
|---|---|---|
| VF-SCM-01 | ĐẠT | out/VF-SCM-01.png, out/VF-SCM-01-sqlite.png |
| VF-SCM-02 | ĐẠT | out/VF-SCM-02-wrong.png, out/VF-SCM-02.png |
| VF-SCM-03 | ĐẠT | out/VF-SCM-03-wrong.png, out/VF-SCM-03.png |
| VF-SCM-04 | KHÔNG ĐẠT | chỉ lỗi ở bước dọn cuối (xem Cần xử lý), planner sửa spec; out/results/verify-modal-Connect-F17-F-08dbf-d-thì-lần-sau-kết-nối-thẳng/ (test-failed-1.png, trace.zip); ảnh out/VF-SCM-04-modal.png, out/VF-SCM-04.png |
| VF-SCM-05 | ĐẠT | chạy riêng `-g "VF-SCM-0[567]"` vì serial skip sau lỗi 04; out/VF-SCM-05-modal.png, out/VF-SCM-05.png |
| VF-SCM-06 | ĐẠT | out/VF-SCM-06-create.png, out/VF-SCM-06.png |
| VF-SCM-07 | ĐẠT | out/VF-SCM-07-{small,medium,large}.png |
| VF-SCM-M1, M2 | MANUAL | chuyển người dùng |
<!-- end -->
