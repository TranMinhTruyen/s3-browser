# verifier — SP-22/design_base — vòng 10 — 2026-12-18
- Trạng thái: FAIL — VF-DSB-05 profile đã kết nối nhưng fixture chưa chọn bucket trước khi kiểm tra modal.
- E2E_S3_*: bốn biến đã được nạp từ Windows User scope vào process; không ghi giá trị.

## Kết quả verify

### s3b-check verify

- Phạm vi: 221 file (rust 0, go 0, fe 60); lớp chạy: fe; coverage: 33 file.
- Thời gian: 191s (các làn chạy song song).
- Lệnh: `tools/s3b-check/target/release/s3b-check.exe verify --include frontend/src/components/modals/header/ModalHeader.tsx --require-db` (exit 0).

| Kiểm tra | Kết quả | Thời gian | Ghi chú |
|---|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | BỎ QUA (không đổi Rust) | | |
| Go (vet, build, lint, alias, message code) | BỎ QUA (không đổi Go) | | |
| i18n đủ 7 ngôn ngữ (key + placeholder) | BỎ QUA (không đổi file locale) | | |
| File FE đổi có test | PASS | | |
| Không console.* trong code production | PASS | | |
| tsc | PASS | 4s | |
| oxlint | PASS | 0s | |
| biome | PASS | 0s | |
| knip | PASS | 5s | |
| vitest | PASS | 190s | Test Files 242 passed (242) · Tests 5638 passed (5638) |
| console sạch khi chạy test | PASS | | |
| FE coverage Branches/Lines ≥ 95% | PASS | | 33 file đạt |

Kết luận tool: ĐẠT.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| bindings mới nhất | BỎ QUA | Không đổi Go. |
| Kịch bản RG của plan (đủ, PASS) | PASS | Log 008 ghi PASS cho RG-F1-01, RG-F2-01..04, RG-F3-01, RG-F4-01..05 và RG-F5-01..03. |
| Checklist verifier của plan | PASS | Coverage 33 file; `design.css` chỉ được import ở `main.tsx`; knip PASS. |
| Verify Playwright (`verify/design_base/`) | FAIL | ĐẠT 3, KHÔNG ĐẠT 1, BLOCKED 2, MANUAL 2. |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | Cập nhật 8 dòng và ngày/log. |

### Verify Playwright

- `bun run e2e:build`: exit 0.
- Playwright: exit 1; 3 passed, 1 failed (25.7s). MinIO/MySQL healthy; E2E_S3_* có trong process. Suite dừng tại VF-DSB-05 nên VF-DSB-06 chưa chạy.

| Case | Kết quả | Ghi chú (bước lỗi, mong đợi/thực tế, ảnh/trace, agent nên sửa) |
|---|---|---|
| VF-DSB-01 | ĐẠT | Thanh tiêu đề và trạng thái hover đạt; ảnh `out/VF-DSB-01-01.png` đến `out/VF-DSB-01-06.png`, vòng 10. |
| VF-DSB-02 | MANUAL | Cần so sánh hai cửa sổ Wails native. |
| VF-DSB-03 | ĐẠT | Chuyển SQL/S3 đạt; ảnh `out/VF-DSB-03-01.png`, `out/VF-DSB-03-02.png`, vòng 10. |
| VF-DSB-04 | ĐẠT | Hộp thoại chưa lưu hiển thị ở ba cỡ; ảnh `out/VF-DSB-04-01.png` đến `out/VF-DSB-04-03.png`, vòng 10. |
| VF-DSB-05 | KHÔNG ĐẠT | Mong đợi mở bucket fixture để tiếp tục kiểm modal; thực tế profile đã kết nối nhưng bucket chưa được chọn, nên `getByText(S3_BUCKET)` không thấy. Accessible snapshot cho thấy tab `New profile` và các thao tác bucket bị disabled; helper cần mở BucketPicker và chọn bucket. Agent nên sửa: e2e-writer. Không sao chép screenshot/trace vì có thể chứa endpoint/credential. |
| VF-DSB-06 | BLOCKED | Suite dừng sau VF-DSB-05; chưa chạy. |
| VF-DSB-07 | MANUAL | Cần hộp thoại OS, thả file thật và cửa sổ ERD native. |
| VF-DSB-08 | BLOCKED | test-env không có fixture AssumeRole MFA sắp hết hạn. |

### Lỗi

- [verify.spec.mts:370](sprints/sprint-22/verify/design_base/verify.spec.mts#L370): `expect(page.getByText(S3_BUCKET, { exact: true })).toBeVisible()` timeout; error-context cho thấy profile đã kết nối nhưng chưa chọn bucket, tab `New profile` còn selected và bucket actions disabled. Lỗi setup/test helper trước bước kiểm modal; agent nên sửa: e2e-writer. Screenshot/trace chỉ nằm trong `frontend/e2e/.run`; không sao chép vì có thể lộ endpoint/credential.