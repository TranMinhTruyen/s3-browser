# e2e-writer — SP-22/cleanup_stable_tests — VF-CST-01..03 — vòng 1 — 2026-12-17
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có. Code lệch plan: không có (branch không đổi UI).
- Lưu ý cho verifier: VF-CST-02/03 chỉ tính đạt khi 10/10 lần `passed` dưới tải; `skipped` (container, cổng Redis, tạo bảng) là BLOCKED.
## Kết quả
- File: `sprints/sprint-22/verify/cleanup_stable_tests/scenario.md`, `verify.spec.mts` (biome, oxlint: sạch).
- Case: auto-ui 3 (VF-CST-01, 02, 03), manual 0. Docker profile: `db` (postgres `s3b-test-postgres`, redis `s3b-test-redis`) cho 02 và 03; 01 không cần.
- VF-CST-01 quét text node, aria-label, title, placeholder; chỉ coi là key thô khi khớp đường dẫn lá thật của locale hoặc dạng `a.b.c` có đoạn đầu là đoạn đầu key thật và không có đuôi file; host, tên file, version không bị bắt. Trả ngôn ngữ về en trong `finally`.
- VF-CST-02: khác spec gốc VF-TDC-06 ở điều kiện chờ (gốc chờ `Loaded rows: 3` vốn đúng từ trước Commit); spec mới chờ toast DBS001, Changed rows 0, id nạp lại (hàng 0 = 1, hàng 2 = 10) rồi mới đọc server.
- VF-CST-03: khác spec gốc VF-SEH-05: bỏ `toPass` bao bước gõ, bỏ `waitForTimeout(1500)` (thay bằng `waitForFunction` quan sát DOM), thêm kiểm TCP cổng Redis.
- Lệnh chạy lặp, tạo tải theo pid và dừng đúng pid: mục "Cách chạy" của scenario.md.
- Không chạy Playwright; không sửa file sprint-21.
## Tiến độ
<!-- end -->
