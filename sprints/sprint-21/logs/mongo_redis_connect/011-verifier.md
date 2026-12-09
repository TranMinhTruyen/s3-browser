# 011 verifier (vòng 2) — SP-21/mongo_redis_connect

Trạng thái: ĐẠT

## Cần xử lý
Không còn lỗi. V-01, V-02, V-03 của log 009 đã đóng. V-04 theo Q25: bảng kết quả chỉ ghi trong log này, không ghi `scenario.md`.

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| Code không đổi từ vòng 1 | PASS | không file nào ngoài `sprints/**`, `graphify-out/**`, `node_modules`, `target`, `.git`, bindings mới hơn log 009 (`find -newer`); không chạy lại `s3b-check verify` |
| V-03 `git diff rust/tests/mongo.rs rust/tests/dispatch_open.rs` | PASS | khớp mục "Test cũ được phép sửa" mới của plan: chỉ `table_info_is_invalid_request_for_mongodb` và `schema_methods_are_rejected_on_unsupported_drivers...` đổi assert `unsupported` (R1), phần còn lại là `use`/đường dẫn N13 và một test mới |
| `s3b-check verify --require-db` (vòng 1) | ĐẠT | giữ kết quả log 009 |
| Verify Playwright | PASS | ĐẠT 13, KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 3 |

### Verify Playwright
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MRC-01..10 | ĐẠT | vòng 1, ảnh `out/VF-MRC-*.png` |
| VF-MRC-11 | ĐẠT | vòng 2 sau sửa V-01 (UPDATE trước SELECT), 6,3s, ảnh `out/VF-MRC-11.png`, `VF-MRC-11-affected.png`, `VF-MRC-11-data.png` |
| VF-MRC-12 | ĐẠT | vòng 2 sau sửa V-02 (`to_regclass`), 4,7s, ảnh `out/VF-MRC-12.png` |
| VF-MRC-13 | ĐẠT | vòng 1 |
| VF-MRC-M1, M2 | MANUAL | chuyển người dùng |
| VF-MRC-M3 | MANUAL | chuyển người dùng (đo `db-bench.ps1 -Dbs mongodb,redis`, gộp đợt đo hoãn) |

Playwright vòng 2: `-g "VF-MRC-11|VF-MRC-12"`, 2 passed (12,9s).
