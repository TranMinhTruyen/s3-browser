# verifier — SP-22/mongo_documents — s3b-check ba lớp, RG-N2..N4, RG-F1..F10, VF-MGD-01..13 — vòng 2 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/036-e2e-writer.md
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/016-verifier.md

## Cần xử lý
s3b-check ba lớp: ĐẠT. Verify Playwright: FAIL, 11 ĐẠT, 2 KHÔNG ĐẠT, đều do spec; chưa thấy lỗi code.

### Lỗi cho e2e-writer
1. `sprints/sprint-22/verify/mongo_documents/verify.spec.mts:1108` (VF-MGD-09 S3, light và dark): `button(page, 'pages/s3/bucketDetailDrawer', 'tooltip.close')` khớp 2 nút "Close" (nút đóng cửa sổ ở thanh tiêu đề và X của drawer), strict mode violation. Cần giới hạn trong `panel`. Ảnh `out/results/VF-MGD-09-fail.png`, trace `out/results/VF-MGD-09-trace.zip`.
   - Chưa được kiểm vì dừng ở đây: X drawer, Upload, Back, Clear selected, Download, Delete, X đóng tab S3.
2. `verify.spec.mts:1184` (VF-MGD-11 cây database): `expandTo(tables, ...)` double click nên hàng "Tables" đang được chọn lúc `checkRows`; icon theo màu chữ trắng đúng yêu cầu "hàng đang chọn icon theo màu chữ". Spec phải chọn một hàng không nằm trong danh sách kiểm trước `checkRows` (cả cây PostgreSQL, MySQL, MongoDB). Ảnh `out/results/VF-MGD-11-fail.png`, trace `out/results/VF-MGD-11-trace.zip`.
   - Chưa được kiểm vì dừng ở đây: hàng bảng PostgreSQL, hàng chọn, cây MySQL, MongoDB, Redis. Phần S3 của case đã ĐẠT.
3. Bảng "Kết quả" trong `scenario.md` chỉ có dòng VF-MGD-01..06; thiếu dòng 07..13 (verifier không được thêm dòng). Kết quả 07..13 xem bảng dưới.

### Báo cho bên gọi
- "Test cũ không bị sửa": ba file không có trong danh sách được phép của plan: `frontend/src/test/components/layouts/MainLayout.test.tsx`, `frontend/src/test/pages/sql/components/SqlTabActionBar.test.tsx`, `frontend/src/test/pages/sql/navbar/SqlHeaderButtonGroup.test.tsx`. Đã xem diff: dòng duy nhất bị xoá ở mỗi file là dòng import `@testing-library/react` (mở rộng thêm `within`/`fireEvent`), không assert cũ nào đổi; không tính FAIL.

## Kết quả
Lệnh: `s3b-check verify --base origin/SP-22/release --only rust,go,fe --require-db --include <64 file FE>` (HEAD c58eb896 cộng thay đổi chưa commit; 252 file: rust 15, go 0, fe 164). Exit 0, kết luận ĐẠT.

| Kiểm tra | Kết quả | Thời gian | Ghi chú |
|---|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | PASS |  |  |
| File Rust đổi có test | CẢNH BÁO |  |  |
| File Go đổi có test | PASS |  |  |
| alias.go | PASS |  |  |
| Message code đủ 7 ngôn ngữ | PASS |  | không có message code mới |
| Test cũ không bị sửa (đối chiếu plan) | CẢNH BÁO |  |  |
| i18n đủ 7 ngôn ngữ (key + placeholder) | PASS |  | 2 file locale |
| File FE đổi có test | PASS |  |  |
| Không console.* trong code production | PASS |  |  |
| tsc | PASS | 5s |  |
| oxlint | PASS | 0s |  |
| biome | PASS | 1s |  |
| knip | PASS | 8s |  |
| vitest | PASS | 218s | Test Files  267 passed (267) · Tests  6107 passed (6107) |
| console sạch khi chạy test | PASS |  |  |
| FE coverage Branches/Lines ≥ 95% (dòng đổi) | PASS |  | 64 file đạt |
| cargo fmt | PASS | 12s |  |
| cargo clippy | PASS | 47s |  |
| cargo build (DLL) | PASS | 13s |  |
| cargo test | PASS | 324s |  |
| go vet | PASS | 74s |  |
| go build | PASS | 32s |  |
| go test | PASS | 37s | 5 package đạt, 0 package FAIL |
| golangci-lint | PASS | 97s |  |

- cargo test: 2181 passed, 0 failed, 6 ignored (test mạng/hiệu năng `#[ignore]` có sẵn), không dòng SKIP.
- CẢNH BÁO "File Rust đổi có test": `rust/src/bench_alloc.rs`, `rust/src/lib.rs` (feature đo, lý do ở log 011); chấp nhận.
- CẢNH BÁO "Test cũ không bị sửa": các file còn lại đúng danh sách plan; `rust/tests/mysql.rs` người dùng đã đồng ý; ba file ngoài danh sách ghi ở "Cần xử lý".
- Bindings: không đổi file Go, không chạy Part B.
- RG-N2-01..03, RG-N3-01..04, RG-N4-01..03, RG-F1-01, RG-F2-01..03, RG-F3-01..02, RG-F4-01..02, RG-F5-01, RG-F6-01, RG-F7-01..02, RG-F8-01..03, RG-F10-01: đủ và PASS.
- Checklist: cargo test và `mongo*.rs` với Docker PASS; `bench-alloc` không nằm trong feature mặc định; số đo P1, UI-3, F9, F10 có ở log 007/010, 020, 033, 035.

### Verify Playwright
Chạy 4 lượt (toàn bộ, rồi `-g` cho phần bị bỏ qua do spec nối tiếp) sau `bun run e2e:build`. Container test đã chạy sẵn, verifier không bật, không dừng.

| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MGD-01 | ĐẠT | |
| VF-MGD-02 | ĐẠT | |
| VF-MGD-03 | ĐẠT | |
| VF-MGD-04 | ĐẠT | |
| VF-MGD-05 | ĐẠT | |
| VF-MGD-06 | ĐẠT | |
| VF-MGD-07 | ĐẠT | Chromium, 5 lượt: Expand All 107–174 ms; đóng 17–28 ms, mở 16–21 ms; cuộn 120px dài nhất 17–50 ms, cuộn 4000px dài nhất 33–50 ms, 0 khung > 50 ms mọi lượt. WebView2 chưa kiểm |
| VF-MGD-08 | ĐẠT | ba cỡ small, medium, large |
| VF-MGD-09 | KHÔNG ĐẠT | spec (mục 1). Phần SQL, tab Data, modal, Settings, ERD (light, dark) và toolbar bucket S3 đạt, tương phản ≥ 4,5:1 (tab Data: xanh dương 5,57:1, xám 5,07:1) |
| VF-MGD-10 | ĐẠT | |
| VF-MGD-11 | KHÔNG ĐẠT | spec (mục 2). Phần S3 đạt |
| VF-MGD-12 | ĐẠT | ba cỡ và S3 |
| VF-MGD-13 | ĐẠT | |

Bảng kết quả `scenario.md`: đã cập nhật 6 dòng (01..06) và dòng ngày/log.
