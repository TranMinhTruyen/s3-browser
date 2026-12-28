# verifier — SP-22/user_docs — R7 (VF-DOC-01) — vòng 2 — 2026-12-28
- Trạng thái: XONG (kết quả: ĐẠT; còn VF-DOC-02 MANUAL)
- Phản hồi log: 007-e2e-writer.md
- Tiếp tục từ: 005-verifier.md

## Cần xử lý
- không có

## Kết quả

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | BỎ QUA (không đổi Rust) | giữ từ 005 |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA (không đổi Go) | giữ từ 005 |
| i18n đủ 7 ngôn ngữ | BỎ QUA (không đổi file locale) | giữ từ 005 |
| Frontend (tsc, lint, vitest, coverage) | BỎ QUA (không đổi frontend) | giữ từ 005 |
| bindings mới nhất | BỎ QUA | không đổi Go; giữ từ 005 |
| Kịch bản RG của plan | BỎ QUA | plan không có RG; giữ từ 005 |
| Checklist verifier của plan | PASS | giữ từ 005 |
| check-pdf (bổ sung) | PASS | giữ từ 005 |
| Verify Playwright | PASS | ĐẠT 1, KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 1 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 1 dòng (VF-DOC-01) và dòng ngày |

| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-DOC-01 | ĐẠT | chạy lại `test()` "bốn nút" (PASS, 8s): 4 nút đúng thứ tự, menu chưa và đã kết nối đúng 4 mục; 9 `test()` còn lại giữ từ 005 |
| VF-DOC-02 | MANUAL | người dùng xem 7 PDF; giữ từ 005 |

- Cách chạy: `s3b-check e2e --e2e-dir sprints/sprint-22/verify/user_docs --grep "bốn nút" --keep`, rồi `s3b-check e2e --stop`. Dùng bản build có sẵn (không đổi code). Không bật container: case chỉ dùng SQLite.
- Ảnh mới: `out/VF-DOC-01-header.png` (kèm `-zoom3`), `-menu-off.png`, `-menu-on.png`; đã xem, đường dẫn máy được che.
