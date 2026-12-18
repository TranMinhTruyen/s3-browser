# e2e-writer — SP-22/cleanup_stable_tests — VF-CST-01, VF-CST-02 — vòng 2 — 2026-12-17
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/cleanup_stable_tests/009-verifier.md
## Cần xử lý
- không có. Lỗi đều là của spec, không phải của app. VF-CST-03 không đổi.
## Kết quả
- VF-CST-01: Apply tìm theo nhãn ngôn ngữ mới (`lang`), vì SettingModal.tsx:80-84 setDraft đổi ngôn ngữ ngay khi chọn. Các chỗ khác dùng nhãn theo ngôn ngữ đã đúng (nút mở Settings dùng `current` vì chọn xong mới đổi). Thêm `test.use({ actionTimeout: 15_000 })`; `finally` bỏ qua khi page đóng hoặc khôi phục lỗi.
- VF-CST-02: bỏ double-click database (nguyên nhân: database đăng nhập tự mở và tự bung, dbTreeStore.ts:204,:121; double-click lên node READY là toggle, DbTreeRow.tsx:62-67, nên có thể đóng node). Thay bằng chờ READY + `ensureExpanded` đọc `chevronOpen` (DbTreeRow.tsx:85) và bấm mũi tên (DbTreeRow.tsx:53-59) khi chưa bung. Kiểm lưới sau Commit theo tập id, không phụ thuộc thứ tự server. `try/finally` xoá hồ sơ `VF CST PostgreSQL`; đầu case vẫn xoá hồ sơ cũ.
- Phần sau bước cây (tên bảng, lưới, sửa ô, Commit, toast, đọc psql) rà lại với spec gốc VF-TDC-06, chưa chạy được thực tế.
- biome, oxlint: sạch. scenario.md đã cập nhật.
<!-- end -->
