# verifier — SP-22/mongo_documents — toàn branch (3 lớp, VF-MGD-01 tới 15, dependency mới) — vòng 6 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/074-e2e-writer.md
- Tiếp tục từ: không có

## Cần xử lý
- V1 (e2e-writer): `verify/mongo_documents/verify.spec.mts:587` — `setTabs` chờ nút `OK`, nhưng hộp hỏi khi đóng tab SQL chưa lưu chỉ có Cancel / Don't save / Save. Tab chưa lưu do case trước để lại nên VF-MGD-15 lỗi khi chạy chung.
- V2 (e2e-writer): `verify.spec.mts:613-614` (gọi từ `:825`) — `checkEdges` bấm tab ngay sau `mouse.up` của kéo thả. dnd-kit nuốt click trong 50 ms sau khi thả nên tab không được chọn (chập chờn).
- V3 (planner/orchestrator): `frontend/src/test/components/tabs/TabScroller.test.tsx` sửa 11 dòng cũ (3 test) nhưng không có trong "Test cũ được phép sửa theo plan". Đây là đổi hành vi theo yêu cầu người dùng UI-10 (Q30, log 051), không phải lỗi code. Bổ sung vào plan; tester không cần hoàn tác.

## Kết quả
Phạm vi: `--base origin/SP-22/release --only rust,go,fe --require-db`, 569 file (rust 16, go 0, fe 187), đo coverage 72 file. Tool kết luận ĐẠT (exit 0).

| Kiểm tra | Kết quả | Thời gian | Ghi chú |
|---|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | PASS |  |  |
| File Rust đổi có test | CẢNH BÁO |  | `rust/src/bench_alloc.rs`, `rust/src/lib.rs` |
| File Go đổi có test | PASS |  |  |
| alias.go | PASS |  |  |
| Message code đủ 7 ngôn ngữ | PASS |  | không có message code mới |
| Test cũ không bị sửa (đối chiếu plan) | CẢNH BÁO |  | chấm ở dòng dưới |
| i18n đủ 7 ngôn ngữ (key + placeholder) | PASS |  | 2 file locale |
| File FE đổi có test | PASS |  |  |
| Không console.* trong code production | PASS |  |  |
| tsc | PASS | 4s |  |
| oxlint | PASS | 1s |  |
| biome | PASS | 1s |  |
| knip | PASS | 9s |  |
| vitest | PASS | 245s | 273 file, 6240 test đạt |
| console sạch khi chạy test | PASS |  |  |
| FE coverage Branches/Lines ≥ 95% (dòng đổi) | PASS |  | 72 file đạt |
| cargo fmt | PASS | 2s |  |
| cargo clippy | PASS | 15s |  |
| cargo build (DLL) | PASS | 2s |  |
| cargo test | PASS | 468s | 55 suite, 2181 đạt, 0 lỗi, 6 `#[ignore]` có sẵn |
| go vet | PASS | 38s |  |
| go build | PASS | 87s |  |
| go test | PASS | 44s | 5 package đạt |
| golangci-lint | PASS | 91s |  |
| Chấm "File Rust đổi có test" | PASS |  | `lib.rs` chỉ thêm module/global allocator `bench_alloc` sau feature `bench-alloc` (không bật mặc định); đã chấp nhận ở log 016, 037 |
| Chấm "Test cũ không bị sửa" | FAIL |  | chỉ `TabScroller.test.tsx` (V3). File khác: thuộc danh sách plan, N1–F3, hoặc chỉ thêm tên vào dòng import (MainLayout, TabDragPreview, TabStrip, SqlTabActionBar, SqlHeaderButtonGroup); `rust/tests/mysql.rs` người dùng đã đồng ý (log 037). File "pass nguyên trạng" chỉ có dòng thêm |
| bindings mới nhất | PASS |  | mọi import `@wails` phân giải được, `tsc` đạt; log 068 sinh lại bằng Wails 3.2.0, không đổi |
| Kịch bản RG của plan (đủ, PASS) | PASS |  | log 001/005/007, 002, 019, 021, 023, 025, 029, 034, 069, 072; test `rg_n3_`, `rg_n4_` đạt; RG-B1-01 đạt với dependency mới |
| Checklist verifier của plan | PASS |  | có số đo P1 (007, 010), UI-3 (020), bảng F9 (033), F10 (035), tương phản VF-MGD-09 (037, 055); `cargo build --release` không feature đo đạt; đo lại VF-MGD-07. Mục desktop tách dòng dưới |
| B1 desktop (mở cửa sổ chính, ERD, kéo, zoom, đóng app) | BỎ QUA |  | chưa kiểm; chỉ biên dịch `go build -tags production` đạt, không chạy exe |
| Verify Playwright (`verify/mongo_documents/`) | FAIL |  | ĐẠT 14, KHÔNG ĐẠT 1, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT |  | 15 dòng và dòng ngày |

### Verify Playwright
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MGD-01 tới 06 | ĐẠT | |
| VF-MGD-07 | ĐẠT | lượt cả spec: `bật/tắt node` 52 ms > 50 ms ở 1/5 lần đo; chạy riêng đạt (tối đa 50 ms). Chromium, WebView2 chưa kiểm |
| VF-MGD-08 tới 13 | ĐẠT | |
| VF-MGD-14 | ĐẠT | 6/6 biến thể (sáng/tối x 3 cỡ) |
| VF-MGD-15 | KHÔNG ĐẠT | chạy chung: lỗi V1 (light small), lỗi V2 (light large, ERD). Chạy riêng từng biến thể: 6/6 đạt. Sửa: e2e-writer. Ảnh: `out/results/VF-MGD-15-light-small-sql-dialog.png`, `out/results/VF-MGD-15-light-large-erd-click.png` |

### Cách đã chạy
- `@playwright/test` mới (1.66.1) cần `chromium_headless_shell-1260`, máy chưa có: dùng config tạm trỏ vào bản 1259 đã cài. Lệnh chuẩn cần `bunx playwright install chromium` (trong `frontend/`) trước.
- Config và server tạm ở `frontend/e2e/.run/verify075/` (gitignore), cổng 8299, vì `.run/app` đang bị một `S3Browser-server.exe` (PID 27116, cổng 8311, tiến trình cha `node` PID 8612) giữ. Không phải do verifier bật nên không tắt.

### Kiểm tay còn lại
1. Bản desktop: mở cửa sổ chính và ERD.
2. Kéo tab S3, SQL, ERD.
3. Zoom, phóng to cửa sổ chính và ERD.
4. Đóng app khi còn tab SQL chưa lưu, làm 2 lần: không treo, không mất hộp hỏi.
5. WebView2: mở/đóng node cây Mongo (ngưỡng VF-MGD-07).

### Ghi nhận công cụ (cần người dùng quyết, verifier không sửa)
- `docs/conventions/verify-e2e.md` nêu `e2e:desktop-build` và mục "Desktop e2e" của `test-env/README.txt`; cả hai không có. `s3b-check desktop` đặt `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`, mà README ghi Wails xoá biến này trong process app.
