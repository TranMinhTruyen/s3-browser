# e2e-writer — SP-22/mongo_documents — VF-MGD-14..17 (UI-14, UI-15) — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- `verify/mongo_documents/verify.spec.mts`: thêm VF-MGD-16 (6 biến thể theme × cỡ) và VF-MGD-17. biome, oxlint sạch (biome chỉ báo thông tin `$schema` của `biome.json` lệch phiên bản CLI). Chưa chạy Playwright.
- `verify/mongo_documents/scenario.md`: thêm hai case, danh sách ảnh, hai dòng kết quả "chưa chạy".
- VF-MGD-14, 15: không bước nào trông vào ảnh kéo bo tròn; chỉ sửa chú thích còn nhắc ngưỡng 90% (bước kéo giữ nguyên, kéo trọn một tab nên vẫn đổi chỗ với ngưỡng 50%). Phần làm dải tràn tách thành `overflowStrip`, dùng chung cho VF-MGD-15 và 16. Cần chạy lại cả bốn case.
- Số lượt kéo: trang chính tối đa 6 lượt giữa hai lần tải lại, cửa sổ ERD tối đa 3.
- Lưu ý cho verifier:
  - "Không thấy hai bản" đếm khung hình tab thật đã hiện mà ảnh kéo còn lệch hơn 1px; khung cuối ảnh chồng khít lên tab không tính.
  - Lúc chụp khi đang giữ kéo, spec chặn sự kiện `resize` (ảnh phóng to có thể phát sự kiện này và làm dnd-kit huỷ lượt kéo).
  - Trang sập khi kéo thì ghi "Lỗi", không chạy lại cho qua (log 084).
