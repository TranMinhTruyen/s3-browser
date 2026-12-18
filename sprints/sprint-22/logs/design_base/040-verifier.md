# verifier — SP-22/design_base — vòng 16 — 2026-12-18
- Trạng thái: s3b-check đạt; Playwright có một case không đạt do selector helper khớp hai phần tử.

## Kết quả verify

### s3b-check verify

- Phạm vi: 233 file (rust 0, go 0, fe 60); lớp chạy: fe; coverage: 33 file.
- Thời gian: 202s (các làn chạy song song).
- Lệnh: `tools/s3b-check/target/release/s3b-check.exe verify --include frontend/src/components/modals/header/ModalHeader.tsx --require-db` (exit 0).

| Kiểm tra | Kết quả | Thời gian | Ghi chú |
|---|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | BỎ QUA (không đổi Rust) | | |
| Go (vet, build, lint, alias, message code) | BỎ QUA (không đổi Go) | | |
| i18n đủ 7 ngôn ngữ (key + placeholder) | BỎ QUA (không đổi file locale) | | |
| File FE đổi có test | PASS | | |
| Không console.* trong code production | PASS | | |
| tsc | PASS | 5s | |
| oxlint | PASS | 0s | |
| biome | PASS | 1s | |
| knip | PASS | 8s | |
| vitest | PASS | 202s | Test Files 242 passed (242) · Tests 5638 passed (5638) |
| console sạch khi chạy test | PASS | | |
| FE coverage Branches/Lines ≥ 95% | PASS | | 33 file đạt |

Kết luận tool: ĐẠT.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| bindings mới nhất | BỎ QUA | Không đổi Go. |
| Kịch bản RG của plan (đủ, PASS) | PASS | Log 008 ghi PASS cho RG-F1-01, RG-F2-01..04, RG-F3-01, RG-F4-01..05 và RG-F5-01..03. |
| Checklist verifier của plan | PASS | Coverage 33 file; import production của `design.css` chỉ ở `main.tsx`; knip PASS. |
| Verify Playwright (`verify/design_base/`) | FAIL | ĐẠT 3, KHÔNG ĐẠT 1, BLOCKED 2, MANUAL 2. |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 8 dòng case và dòng ngày/log vòng 040. |

### Verify Playwright

- Docker profile `s3` và `db` healthy; bốn biến `E2E_S3_*` hiện diện và đã hydrate vào Process khi thiếu. Không ghi giá trị biến hoặc endpoint.
- `bun run e2e:build`: PASS.
- Lệnh trong `frontend/`: `E2E_DIR=../sprints/sprint-22/verify/design_base node_modules/.bin/playwright.exe test`.
- Kết quả: 5 test chạy, 3 passed, 1 failed, 1 skipped; thời lượng 20.9s; exit 1.

| Case | Kết quả | Ghi chú (bước lỗi, mong đợi/thực tế, ảnh/trace, agent nên sửa) |
|---|---|---|
| VF-DSB-01 | ĐẠT | Có đủ sáu ảnh `out/VF-DSB-01-01.png` đến `out/VF-DSB-01-06.png`. |
| VF-DSB-02 | MANUAL | Cần so sánh hai cửa sổ Wails native. |
| VF-DSB-03 | ĐẠT | Có ảnh `out/VF-DSB-03-01.png` và `out/VF-DSB-03-02.png`. |
| VF-DSB-04 | ĐẠT | Có đủ ba ảnh `out/VF-DSB-04-01.png` đến `out/VF-DSB-04-03.png`. |
| VF-DSB-05 | KHÔNG ĐẠT | Bước 2 `createDbProfile`: sau khi tạo profile, `getByText(name, { exact: true }).dblclick()` khớp 2 phần tử, gây strict-mode violation trước DateTimePickerModal. Đây là selector helper; agent nên sửa: e2e-writer. Có ảnh ConfirmModal bước 1 ở `out/VF-DSB-05-01.png`. Ảnh lỗi chứa thông tin kết nối DB nên không chép vào `out`; trace không chép, artifact giữ trong `.run`. |
| VF-DSB-06 | BLOCKED | Playwright skip sau khi VF-DSB-05 thất bại; case chưa chạy. |
| VF-DSB-07 | MANUAL | Cần hộp thoại OS, thả file thật và cửa sổ Wails native. |
| VF-DSB-08 | BLOCKED | `test-env` không có profile AssumeRole MFA sắp hết hạn. |

### Lỗi

- [verify.spec.mts:221](sprints/sprint-22/verify/design_base/verify.spec.mts#L221): `page.getByText(name, { exact: true }).dblclick()` trong `createDbProfile` khớp 2 phần tử; Playwright báo strict-mode violation. Agent nên sửa: e2e-writer.
