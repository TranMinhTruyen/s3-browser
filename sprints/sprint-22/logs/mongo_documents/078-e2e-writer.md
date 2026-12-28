# e2e-writer — SP-22/mongo_documents — VF-MGD-15 (V1, V2) — vòng 7 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: 075-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
Không có.

## Kết quả
- File: `verify/mongo_documents/verify.spec.mts` (biome, oxlint: sạch; biome còn thông báo lệch phiên bản schema của `biome.json`, không do spec).
- V1: `setTabs` bấm `OK` hoặc `Don't save` (`sqlTab:fileChoice.dontSave`) tuỳ hộp hỏi, rồi chờ hộp đóng hẳn.
- V2: `checkStrip` chờ 100 ms sau `mouse.up` của kéo thả trước khi bấm tab.
- `scenario.md` không đổi. Chưa chạy Playwright: verifier chạy lại VF-MGD-15 chung cả spec (V1 chỉ lộ khi case trước để lại tab chưa lưu).
