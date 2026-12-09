# 025 verifier (vòng 4, sau R10) — SP-21/mongo_redis_connect

Trạng thái: ĐẠT (có hai mục BỎ QUA, xem dưới)

## Cần xử lý
Không có lỗi. Lưu ý:
- Q25: kết quả Playwright chỉ ghi ở log này, `scenario.md` không đổi (bảng vẫn ghi VF-MRC-14..21 "chưa chạy"; lệch với thực tế, chờ người/agent được phép cập nhật).
- Spec chỉ lặp 3 cỡ chữ ở VF-MRC-03 và VF-MRC-07 (Grid/Tree/JSON, đủ ảnh small/medium/large). VF-MRC-14..21 chạy ở một cỡ (mặc định); tiêu chí "VF-MRC-05..07, 14..21 ĐẠT ở 3 cỡ" của plan chỉ phủ đủ ở 07. Nếu cần 3 cỡ cho 14..21: planner quyết định.

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| cargo fmt / clippy / build DLL | PASS | |
| cargo test (`--require-db`) | PASS | không flaky lần này |
| FFI an toàn | PASS | |
| File Rust/FE đổi có test | PASS | |
| Go | BỎ QUA | không đổi Go, không đổi bindings (`git diff --stat` Go/bindings rỗng) |
| tsc / oxlint / biome | PASS | |
| i18n 7 ngôn ngữ | PASS | 1 file locale |
| vitest | PASS | 202 file, 4608 test, không timeout |
| console sạch, không console.* | PASS | |
| knip | PASS | 7 dòng ở file không đổi |
| FE coverage ≥ 95% | PASS | 8 file đạt (đã gồm mongoView/**, JsonDocumentList, SqlResultPanel, TableDataView) |
| Không đổi DataGrid, useGridEdit, useGridSelection, useTableEdits, useTableRows | PASS | diff rỗng |
| Test cũ pass nguyên trạng | PASS | chỉ 3 file test FE được phép sửa đổi theo plan (JsonDocumentList, SqlResultPanel, TableDataView) |
| db-bench N15/N13 (RG-N13-09, VF-MRC-M3) | BỎ QUA | không chạy `db-bench.ps1` (PowerShell policy chặn, đã ghi ở checkpoint); chuyển người dùng |
| Verify Playwright | PASS | 21 passed (1.7m), 0 fail, 0 skip |

### Verify Playwright (app server mode, Docker db + mssql healthy)
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MRC-01..13 | ĐẠT | ảnh `out/VF-MRC-NN*.png` |
| VF-MRC-14 | ĐẠT | Grid mở/thu gọn cột |
| VF-MRC-15 | ĐẠT | Tree + cột kiểu |
| VF-MRC-16 | ĐẠT | JSON canonical Int64 đủ chữ số |
| VF-MRC-17 | ĐẠT | sửa Grid/Tree, Rollback |
| VF-MRC-18 | ĐẠT | tab SQL chỉ xem |
| VF-MRC-19 | ĐẠT | nút mở rộng trong ô (Q39=C) |
| VF-MRC-20 | ĐẠT | thêm/xoá field (Q41=B) |
| VF-MRC-21 | ĐẠT | collection rỗng (rủi ro #25) |
| VF-MRC-07 (small/medium/large) | ĐẠT | Grid/Tree/JSON không chồng nhau ở 3 cỡ |
| VF-MRC-M1..M3 | MANUAL | chuyển người dùng |

Không có case lỗi do spec.

## Cần hỏi người dùng
Không có.
