# e2e-writer — SP-22/user_docs — VF-DOC-01, VF-DOC-02 (R7) — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có
## Cần xử lý
- Lưu ý cho verifier: phần "server không mật khẩu" cần thêm container `s3b-vf-mongo-open` (lệnh trong `scenario.md` §Chuẩn bị), ngoài profile `db`. Thiếu thì case con tự skip `BLOCKED:`.
## Kết quả
- File: `verify/user_docs/scenario.md`, `verify/user_docs/verify.spec.mts` (VF-DOC-01: 10 `test()`); VF-DOC-02 chỉ ở scenario (manual).
- Kiểm: biome, oxlint không lỗi (biome chỉ báo sẵn có: `biome.json` khai schema 2.6.11, CLI 2.6.12). Chưa chạy Playwright.
- Docker: profile `db` và một container MongoDB không xác thực. Plan ghi thêm `s3`, nhưng không case nào cần kết nối MinIO.
- Giới hạn: hộp thoại lưu (Export) và hộp chọn file (Import) là native; spec không bấm Export với dữ liệu hợp lệ, và trả đường dẫn giả lập cho `ChooseDbImportFile`.
- Chưa kiểm bằng spec: bước Connect ở tab S3 chỉ kiểm có ô chọn và nút (khoá khi chưa chọn), không kết nối; kéo đổi chỗ tab và Ctrl+Shift+Left/Right, và các phím Ctrl+Q/F/O/S không thuộc phần mới của R7.
