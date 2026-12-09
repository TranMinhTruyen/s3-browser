# verifier — SP-21/sql_connect_modal — checklist + Playwright VF-SCM — vòng 1 — 2026-12-09
- Trạng thái: XONG (có lỗi)
- Phản hồi log: sprints/sprint-21/logs/sql_connect_modal/004-react-tester.md
## Cần xử lý
- [sprints/sprint-21/verify/sql_connect_modal/verify.spec.mts:292-296](../../verify/sql_connect_modal/verify.spec.mts#L292): VF-SCM-04 KHÔNG ĐẠT, agent nên sửa: planner (spec sai, code đúng hợp đồng). Mỗi test mở page mới nên store FE `isConnected=false`, trong khi backend vẫn giữ kết nối PG do VF-SCM-03 tạo. Double click mở modal, Connect với `savePassword=true` gặp nhánh "đã kết nối" của `connectInput` (Body = profile nguyên trạng, `hasSecret:false`, không ghi secret, đúng plan B7), nên lần double click thứ hai vẫn mở modal. Trace: IPC request có `savePassword:true`, response `hasSecret:false`. Sửa spec: VF-SCM-03 kết thúc bằng disconnect (hoặc 04 ngắt kết nối backend trước, ví dụ xoá và tạo lại hồ sơ). Lưu ý để planner/người dùng: reload trang khi backend còn kết nối thì FE không biết `isConnected` (giới hạn có sẵn của `loadDbProfiles`, không thuộc branch).
- Không có lỗi cho agent code. Console warning/error DBE016 không làm fail case nào (VF-SCM-02/03 ĐẠT).
- Lưu ý: `go test -race` chưa chạy (thiếu cgo, theo go-tester 002). `sqlFormat.test.ts` lần này PASS (vitest toàn bộ 4692 PASS), không flaky.
- Bindings: có thể đã cũ theo mtime (nhiều file Go mới hơn `frontend/bindings`) nhưng binding có đủ `ConnectDbWithInput`, `TestDbConnection`, `ConnectDbInput`; tsc PASS; nên go-backend sinh lại nếu muốn chắc.
## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt/clippy/build/test, FFI | BỎ QUA | Rust không đổi |
| go vet / go build / golangci-lint | PASS | |
| Không còn *_test.go | PASS | |
| alias.go | PASS | |
| bindings mới nhất | PASS | có `ConnectDbWithInput`, `TestDbConnection`, `ConnectDbInput`; import `@wails/...` không thiếu; tsc PASS; mtime Go mới hơn bindings (xem trên) |
| sqlc diff | BỎ QUA | không đổi queries/schemas |
| tsc / oxlint / biome | PASS | |
| i18n 7 ngôn ngữ, message code | PASS | không có message code mới |
| vitest | PASS | 203 file, 4692 test |
| console sạch | PASS | |
| knip | PASS | 7 dòng ở file không đổi |
| FE coverage ≥ 95% | PASS | 5 file đạt |
| Kịch bản RG (RG-B7-01..03, RG-F16-01..02, RG-F17-01..02, RG-F18-01..03) | PASS | theo log go-tester 002 và react-tester 004 |
| Test cũ nguyên trạng | PASS | `git diff --stat` chỉ thêm dòng ở `dbProfileStore.test.ts` (+107), `dbProfileSchema.test.ts` (+27), không xoá/sửa dòng cũ |
| Checklist verifier của plan | PASS | coverage include, binding, Go, Rust không đổi, i18n |
| Verify Playwright | FAIL | ĐẠT 6, KHÔNG ĐẠT 1, BLOCKED 0, MANUAL 2 |
| Bảng kết quả `scenario.md` | BỎ QUA | theo yêu cầu bên gọi: chỉ ghi vào log |

### Verify Playwright (chạy 2026-12-09; PG `s3b-test-postgres` healthy)
| Case | Kết quả | Bằng chứng / ghi chú |
|---|---|---|
| VF-SCM-01 | ĐẠT | out/VF-SCM-01.png, out/VF-SCM-01-sqlite.png |
| VF-SCM-02 | ĐẠT | out/VF-SCM-02-wrong.png, out/VF-SCM-02.png |
| VF-SCM-03 | ĐẠT | out/VF-SCM-03-wrong.png, out/VF-SCM-03.png |
| VF-SCM-04 | KHÔNG ĐẠT | bước double click lần 2 (verify.spec.mts:294-295): mong đợi kết nối thẳng, thực tế modal mở lại. Nguyên nhân: spec (page mới, backend còn kết nối từ VF-SCM-03). Ảnh/trace: out/results/verify-modal-Connect-F17-F-08dbf-d-thì-lần-sau-kết-nối-thẳng/ (test-failed-1.png, trace.zip). Ảnh out/VF-SCM-04-modal.png có (phần modal đúng). Agent nên sửa: planner |
| VF-SCM-05 | ĐẠT | chạy lại riêng `-g "VF-SCM-0[567]"` vì serial mode bỏ qua sau lỗi 04; out/VF-SCM-05-modal.png, out/VF-SCM-05.png |
| VF-SCM-06 | ĐẠT | out/VF-SCM-06-create.png, out/VF-SCM-06.png (chạy riêng) |
| VF-SCM-07 | ĐẠT | out/VF-SCM-07-{small,medium,large}.png (chạy riêng) |
| VF-SCM-M1, M2 | MANUAL | chuyển người dùng |

Còn lại sau chạy: hồ sơ `VF SCM PostgreSQL` có thể còn sót trong DB app server mode (case sau xoá theo tên khi chạy lại).
<!-- end -->
