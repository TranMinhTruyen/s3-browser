# react-tester — SP-21/mongo_redis_connect — C1, Q5, T2 — vòng 2 — 2026-12-08
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mongo_redis_connect/010-code-reviewer.md, 012-react-frontend.md
## Cần xử lý
- Lưu ý (không phải lỗi code): lần chạy `verify --only fe` đầy đủ có 4 test timeout 5000ms ở ConnectModal.auth, ConnectModal, DbProfileModal (máy tải nặng, vitest song song). Chạy riêng 19 file liên quan: 525 test PASS. Đề xuất: người dùng/verifier chạy lại verify; nếu còn timeout thì cân nhắc tăng testTimeout.
## Kết quả
Trạng thái từng mã lỗi:
- C1: XONG. `base` trong SqlResultPanel.test.tsx thêm `provider: null`; assert không đổi; tsc PASS.
- Q5: XONG, không cần thêm. dbProfileSchema.test.ts đã có biên 65535 (chấp nhận) và 65536 (từ chối, `V000003:0,65535`) cho db Redis.
- T2: XONG. JsonDocumentList.test.tsx: `afterEach` đặt lại `mocks.scale=1`, `mocks.visible=undefined`; bỏ reset cuối từng test.
Coverage (s3b-check verify, 11 file): Branches/Lines >= 95% PASS. Console sạch PASS. tsc/oxlint/biome/knip PASS.
File sửa: frontend/src/test/pages/sql/components/sqlResult/SqlResultPanel.test.tsx, frontend/src/test/components/display/jsonList/JsonDocumentList.test.tsx
## Tiến độ
- Sửa 2 file test, biome sạch, chạy verify và chạy riêng 19 file.
<!-- end -->
