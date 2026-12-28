# verifier — SP-22/mongo_documents — chạy lại cả spec Playwright và dòng "Test cũ không bị sửa" — vòng 7 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/078-e2e-writer.md, logs/mongo_documents/079-planner.md
- Tiếp tục từ: logs/mongo_documents/075-verifier.md

## Cần xử lý
không có (V1, V2, V3 của log 075 đã hết).

## Kết quả
Chỉ chạy lại Verify Playwright và chấm lại "Test cũ không bị sửa"; các dòng khác giữ nguyên từ log 075 (không chạy lại `s3b-check`).

| Kiểm tra | Kết quả | Thời gian | Ghi chú |
|---|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | PASS |  | 075 |
| File Rust đổi có test | PASS |  | 075: CẢNH BÁO `bench_alloc.rs`, `lib.rs` (chỉ allocator sau feature `bench-alloc`, log 016, 037) |
| File Go đổi có test | PASS |  | 075 |
| alias.go | PASS |  | 075 |
| Message code đủ 7 ngôn ngữ | PASS |  | 075 |
| Test cũ không bị sửa (đối chiếu plan) | PASS |  | chấm lại, xem dưới |
| i18n đủ 7 ngôn ngữ (key + placeholder) | PASS |  | 075 |
| File FE đổi có test | PASS |  | 075 |
| Không console.* trong code production | PASS |  | 075 |
| tsc / oxlint / biome / knip | PASS |  | 075 |
| vitest, console sạch | PASS |  | 075: 6240 test đạt |
| FE coverage Branches/Lines ≥ 95% (dòng đổi) | PASS |  | 075: 72 file |
| cargo fmt / clippy / build / test | PASS |  | 075: 2181 đạt |
| go vet / build / test, golangci-lint | PASS |  | 075 |
| bindings mới nhất | PASS |  | 075 |
| Kịch bản RG của plan (đủ, PASS) | PASS |  | 075 |
| Checklist verifier của plan | PASS |  | 075; desktop tách dòng dưới |
| B1 desktop (mở cửa sổ chính, ERD, kéo, zoom, đóng app) | BỎ QUA |  | chưa kiểm; chuyển kiểm tay |
| Verify Playwright (`verify/mongo_documents/`) | PASS | 7.0m | ĐẠT 15, KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 0 (34/34 test) |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT |  | 15 dòng và dòng ngày/log |

### Test cũ không bị sửa
- `frontend/src/test/components/tabs/TabScroller.test.tsx` so với `origin/SP-22/release`: 11 dòng cũ đổi đều nằm trong `70-83,177-217` (plan, UI-10 Q30).
- File khác có dòng cũ đổi đã chấm đạt ở 075; không file nào trong `frontend/src`, `rust/src`, `rust/tests`, `internal` mới hơn log 075.
- File "pass nguyên trạng" (`rust/tests/mongo*.rs`, `DeleteBucketModal.test.tsx`) chỉ có dòng thêm.

### Verify Playwright
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MGD-01 tới 06 | ĐẠT | |
| VF-MGD-07 | ĐẠT | 5 lần đo: Expand All tối đa 236 ms (≤ 500), bật/tắt tối đa 37 ms (≤ 50), không khung > 50 ms; Chromium, WebView2 chưa kiểm |
| VF-MGD-08 tới 14 | ĐẠT | |
| VF-MGD-15 | ĐẠT | 6/6 biến thể, chạy chung cả spec |

### Cách đã chạy
- `bun run e2e:build` (exit 0), rồi `E2E_DIR=../../../../sprints/sprint-22/verify/mongo_documents node_modules/.bin/playwright test -c e2e/.run/verify075/playwright.config.ts` trong `frontend/` (config tạm của 075: cổng 8299, chromium 1259). Container test-env đã chạy sẵn, healthy.
- Lần đầu truyền `E2E_DIR` đường dẫn tuyệt đối khác hoa/thường ổ đĩa: "No tests found", không case nào chạy; chạy lại bằng đường dẫn tương đối.
- Lệnh chuẩn trên máy này vẫn chưa dùng được: thiếu `chromium_headless_shell-1260`, và `e2e/.run/app` bị `S3Browser-server.exe` PID 27116 (cổng 8311, không do verifier bật, không tắt) giữ.
- `verify/mongo_documents/out/results/` còn ảnh/trace của các vòng trước (gitignore), không phải của lần chạy này.

### Kiểm tay còn lại
1. Bản desktop: mở cửa sổ chính và ERD.
2. Kéo tab S3, SQL, ERD.
3. Zoom, phóng to cửa sổ chính và ERD.
4. Đóng app khi còn tab SQL chưa lưu, hai lần liên tiếp: không treo, không mất hộp hỏi.
5. WebView2: mở/đóng node cây Mongo (ngưỡng VF-MGD-07).
