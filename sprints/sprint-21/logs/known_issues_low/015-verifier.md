# 015-verifier (vòng 2)

## Cần xử lý
Không có lỗi.

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt | PASS | |
| cargo clippy -D warnings | PASS | |
| cargo build release (DLL) | PASS | |
| cargo test (toàn bộ target) | PASS | 0 failed; gồm `sqlite_table_rows.rs`, `sqlite_cursor.rs` |
| FFI/unwrap | PASS | không `unwrap()`/`expect(` ở actor.rs, split.rs |
| go vet / build | PASS | |
| golangci-lint | PASS | 0 issues |
| Không còn `*_test.go` | PASS | |
| tsc / oxlint / biome | PASS | biome chỉ cảnh báo `biome migrate` của config |
| vitest toàn bộ | PASS | 1 lần timeout `sqlFormat.test.ts` (pitfall đã biết, 8 s dưới tải); chạy riêng 14/14 PASS; còn lại 195 file / 4138 test PASS |
| console sạch | PASS | không Warning/act/stderr |
| knip | PASS | chỉ mục ngoài file đổi (`@xyflow/react`, binary `go`, hint stylelint): ghi chú |
| FE coverage perFile (Branches/Lines ≥ 95) | PASS | threshold perFile exit 0; 11 file include; bảng chỉ liệt kê file < 100% (v8 ẩn file 100%): thấp nhất Branch 97.43%, Lines 99.4% |
| bindings | PASS | không có diff trong frontend/bindings; không đổi signature Go; không file handlers/models đổi |
| Kịch bản RG | PASS | RG-N1 ở `sqlite_table_rows.rs`, test cũ pass nguyên trạng |
| Bài đo N1 vòng 2 | BỎ QUA | vòng 1 đã đạt (009-verifier.md); vòng 2 chỉ đổi map lỗi huỷ ở `next_page`, không đo lại |
