# e2e-writer — SP-22/user_docs — VF-DOC-01 (R7) — vòng 2 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: 005-verifier.md
- Tiếp tục từ: không có
## Cần xử lý
- không có
## Kết quả
- Sửa `verify/user_docs/verify.spec.mts`, `test()` "VF-DOC-01 bốn nút trên danh sách hồ sơ SQL và menu chuột phải theo trạng thái kết nối": vùng chứa nhóm nút là `div` trong cùng có cả nút Import và Refresh (thay `.locator('..')`). Kỳ vọng 4 nút, thứ tự, ảnh và `scenario.md` giữ nguyên.
- Kiểm: biome, oxlint không lỗi (biome chỉ báo sẵn có: `biome.json` khai schema 2.6.11, CLI 2.6.12). Chưa chạy Playwright; phần menu và 3 ảnh `VF-DOC-01-header`, `-menu-off`, `-menu-on` chờ verifier chạy `--grep "bốn nút"`.
