# e2e-writer — SP-22/mongo_documents — VF-MGD-18 (UI-16) — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- Thêm VF-MGD-18 vào `verify/mongo_documents/verify.spec.mts` (6 test: light/dark × small/medium/large, hàm `checkCorners`) và `scenario.md`. biome, oxlint: sạch (biome chỉ còn thông tin lệch phiên bản schema của `biome.json`, có sẵn). Chưa chạy spec.
- VF-MGD-01 tới 17 (spec và kịch bản) không có bước nào so giá trị bo cũ nên giữ nguyên.
- Docker profile: `s3`, `db`; cần biến `E2E_S3_*` như các case S3 cũ. Ảnh chỉ chụp ở cỡ medium, cả hai theme.
- Cho verifier: spec chỉ đo bo góc (góc trên phải, vì khung dưới tab đầu cố ý vuông góc trên trái). "Chữ và icon không bị góc cắt" không có assertion, phải xem ảnh zoom.
- Toast được giả lập bằng event `bucket:credential-expiring` qua `window._wails.dispatchWailsEvent`; nút trong toast không được bấm.
