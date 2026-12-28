# react-tester — SP-22/design_base — F2–F4, RG-F1–F5 — vòng 1 tiếp tục — 2026-12-18
- Trạng thái: ĐANG CHẠY
- Phản hồi log: logs/design_base/004-react-tester.md
## Cần xử lý
- H1: bọc reset `useSettingStore` trong `afterEach` của `HistoryModal.test.tsx` bằng `act`, giữ nguyên mọi case và assert; chạy verbose và kiểm console.
- Sau đó chạy full Vitest + coverage C1 ≥95% theo plan.
- F6 visual vẫn BLOCKED theo log 002; không thay đổi trạng thái.
## Kết quả
- Chưa có kết quả.
## Tiến độ

- 2026-12-18 — H1: HistoryModal.test.tsx --reporter=verbose: 25/25 pass, console sạch; bốn case size đều pass, không còn warning ct(...). Bọc đúng reset useSettingStore trong fterEach bằng ct; không đổi case/assert. Biome check --write: PASS, no fixes applied.
<!-- end -->