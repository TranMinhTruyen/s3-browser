# 011 e2e-writer — SP-22/user_bugs

Trạng thái: XONG

- Ghi `verify/user_bugs/scenario.md` và `verify/user_bugs/verify.spec.mts` (VF-UBG-01..06, đều auto-ui). Biome và oxlint sạch.
- Docker profile `db` cho 03, 04, 06. VF-UBG-02 cần MongoDB không xác thực (test-env bắt buộc mật khẩu): container tạm ở scenario.md §Chuẩn bị, cổng `E2E_NOAUTH_MONGO_PORT` (mặc định 10099); không có thì case tự skip BLOCKED.
- Chưa chạy Playwright (việc của verifier).

## Cần xử lý
- VF-UBG-04: plan không nói rõ thao tác "quay lại tab ERD đang lỗi"; spec dùng tab trống đã chọn profile + database, ngắt, rồi chuyển tab đi/về.
- VF-UBG-05: selector `aria-invalid` và nút Create profile dựa trên code, chưa chạy thử.
- Plan ghi Redis tạm nhưng case nêu MongoDB; spec theo bảng case (MongoDB).
