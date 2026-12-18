# verifier — SP-22/design_base — vòng 3 — 2026-12-18
- Trạng thái: FAIL — VF-DSB-01 và VF-DSB-03 đạt; VF-DSB-04 timeout do selector ngôn ngữ không khớp locale đang dùng.
- Phản hồi log: logs/design_base/014-e2e-writer.md

## Kết quả verify

### s3b-check verify

- Phạm vi: 192 file (rust 0, go 0, fe 60); lớp chạy: fe; coverage: 33 file.
- Thời gian: 224s (các làn chạy song song).

| Kiểm tra | Kết quả | Thời gian | Ghi chú |
|---|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | BỎ QUA (không đổi Rust) |  |  |
| Go (vet, build, lint, alias, message code) | BỎ QUA (không đổi Go) |  |  |
| i18n đủ 7 ngôn ngữ (key + placeholder) | BỎ QUA (không đổi file locale) |  |  |
| File FE đổi có test | PASS |  |  |
| Không console.* trong code production | PASS |  |  |
| tsc | PASS | 4s |  |
| oxlint | PASS | 0s |  |
| biome | PASS | 0s |  |
| knip | PASS | 6s |  |
| vitest | PASS | 224s | Test Files  242 passed (242) · Tests  5638 passed (5638) |
| console sạch khi chạy test | PASS |  |  |
| FE coverage Branches/Lines ≥ 95% | PASS |  | 33 file đạt |

Kết luận tool: ĐẠT (exit 0; `verify --only fe --include <33 file> --require-db`).

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| bindings mới nhất | BỎ QUA | Không đổi Go; không cần chạy Part B. |
| Kịch bản RG của plan (đủ, PASS) | PASS | Log 006 ghi PASS cho RG-F1-01, RG-F2-01..04, RG-F3-01, RG-F4-01..05 và RG-F5-01..03; rerun chỉ thay spec Playwright. |
| Checklist verifier của plan | PASS | Coverage include 33/33 file; `design.css` chỉ import trong `main.tsx` (test chỉ mock module); knip PASS. |
| Verify Playwright (`verify/design_base/`) | FAIL | ĐẠT 2, KHÔNG ĐẠT 1, BLOCKED 3, MANUAL 2. |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | Ghi đè bảng sau lượt chạy toàn bộ; 8 dòng và dòng ngày/log. |

### Verify Playwright

- `bun run e2e:build`: exit 0.
- Playwright: exit 1; Chromium khởi chạy được; 2 passed, 1 failed, 2 did not run. Docker services `minio` và `mysql` healthy; không có biến môi trường `E2E_S3_*`.
- Ảnh VF-DSB-01 (6 ảnh) và VF-DSB-03 (2 ảnh) đều có kích thước 1920×1080.

| Case | Kết quả | Ghi chú (bước lỗi, mong đợi/thực tế, ảnh/trace, agent nên sửa) |
|---|---|---|
| VF-DSB-01 | ĐẠT | Đã đóng Settings trước khi hover; assert nút đóng chuyển đỏ đạt. Ảnh `out/VF-DSB-01-01.png` đến `out/VF-DSB-01-06.png`, vòng 3. |
| VF-DSB-02 | MANUAL | Cần so sánh hai cửa sổ Wails native; không chạy bằng server mode. |
| VF-DSB-03 | ĐẠT | Chuyển SQL/S3 và kiểm tra vị trí nút đạt. Ảnh `out/VF-DSB-03-01.png`, `out/VF-DSB-03-02.png`, vòng 3. |
| VF-DSB-04 | KHÔNG ĐẠT | Bước 1 lưu ngôn ngữ: mong đợi nút `Save`; thực tế app đang tiếng Việt nên nút là `Lưu`, locator chờ 60 giây. Ảnh `out/results/VF-DSB-04-failure.png`, trace `out/results/VF-DSB-04-trace.zip`; spec cần xử lý locale đã lưu, agent nên sửa: e2e-writer. |
| VF-DSB-05 | BLOCKED | Không chạy vì suite tuần tự dừng sau VF-DSB-04; thiếu `E2E_S3_*` cho fixture MinIO (MySQL healthy). |
| VF-DSB-06 | BLOCKED | Không chạy vì suite tuần tự dừng sau VF-DSB-04; thiếu `E2E_S3_*` cho fixture MinIO. |
| VF-DSB-07 | MANUAL | Cần hộp thoại OS, thả file thật và cửa sổ ERD Wails native; không giả chạy. |
| VF-DSB-08 | BLOCKED | `test-env` không có profile AssumeRole MFA sắp hết hạn theo điều kiện plan. |

### Lỗi

- [verify.spec.mts:311](sprints/sprint-22/verify/design_base/verify.spec.mts#L311): `Error: locator.click: Test timeout of 60000ms exceeded; waiting for getByRole('dialog').last().getByRole('button', { name: 'Save', exact: true })`; UI đang hiển thị `Lưu` do app mở sẵn ở tiếng Việt. Agent nên sửa: e2e-writer.
