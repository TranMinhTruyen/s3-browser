# verifier — SP-22/user_docs — R7 (VF-DOC-01, VF-DOC-02) — vòng 1 — 2026-12-28
- Trạng thái: XONG (kết quả: KHÔNG ĐẠT, 1 case)
- Phản hồi log: 004-e2e-writer.md
- Tiếp tục từ: không có

## Cần xử lý
- Lỗi cho e2e-writer (VF-DOC-01, `test()` "bốn nút trên danh sách hồ sơ SQL và menu chuột phải theo trạng thái kết nối", `sprints/sprint-22/verify/user_docs/verify.spec.mts:243-244`): `button(page, NAV, 'tooltip.importProfile').locator('..').getByRole('button')` mong 4, nhận 1.
  - Nguyên văn: `Error: expect(locator).toHaveCount(expected) failed ... Expected: 4, Received: 1`.
  - Nguyên nhân: phần tử cha của nút Import trong DOM chỉ chứa một nút. Ảnh lỗi và cây trang cho thấy đủ 4 nút đúng thứ tự (Connect, Create, Import, Refresh), khớp `frontend/src/pages/sql/navbar/SqlHeaderButtonGroup.tsx:66-81`. Lỗi của spec, không phải của app.
  - Cách sửa: chọn vùng chứa đủ 4 nút (không dùng class CSS).
  - Tiêu chí xong: `--grep "bốn nút"` đạt, có `out/VF-DOC-01-header.png`, `-menu-off.png`, `-menu-on.png` (hiện chưa có vì test dừng trước khi chụp; phần menu chưa được kiểm).

## Kết quả

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | BỎ QUA (không đổi Rust) | |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA (không đổi Go) | |
| i18n đủ 7 ngôn ngữ | BỎ QUA (không đổi file locale) | |
| Frontend (tsc, lint, vitest, coverage) | BỎ QUA (không đổi frontend) | |
| bindings mới nhất | BỎ QUA | không đổi Go |
| Kịch bản RG của plan | BỎ QUA | plan không có RG |
| Checklist verifier của plan | PASS | diff của branch chỉ có `docs/**`, `README*.md`, `CHANGELOG*.md` (ngoài branch không chấm); 7 README và 7 hướng dẫn: 0 link ảnh/neo hỏng, không ảnh thừa |
| check-pdf (bổ sung) | PASS | 7 PDF đạt, 38 mục, 46/46 ảnh; cảnh báo: không bookmark; `vi` 396 ký tự không map Unicode (mục 9.3) |
| Verify Playwright | FAIL | ĐẠT 0, KHÔNG ĐẠT 1, BLOCKED 0, MANUAL 1 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 2 dòng và dòng ngày |

| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-DOC-01 | KHÔNG ĐẠT | 9/10 `test()` đạt, 1 lỗi spec (xem trên); e2e-writer |
| VF-DOC-02 | MANUAL | người dùng xem 7 PDF |

- Cách chạy: `env up --profile db` (đã sẵn sàng), container `s3b-vf-mongo-open` (đã dừng sau khi chạy), `bun run e2e:build`, `s3b-check e2e --e2e-dir sprints/sprint-22/verify/user_docs` (165s).
