# react-frontend — SP-22/mongo_documents — đặt hạn chung cho test frontend (sửa nhỏ) — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/167-verifier.md
- Tiếp tục từ: không có
## Cần xử lý
- V1, verifier / người dùng: `s3b-check verify --only fe --skip-tests` FAIL ở `biome` vì format của `frontend/tsconfig.json` (1 lỗi). Đây là thay đổi của người dùng, không thuộc task, không sửa. `frontend/vite.config.ts` qua `biome check`.
## Thiết kế
- Hạn chung: `test.testTimeout = 30_000` trong `frontend/vite.config.ts` (thêm) — vào: không; ra: mọi test không tự đặt hạn dùng 30 s; lỗi: không có
  Vì sao: lỗi hết hạn nhảy giữa các file, đặt một chỗ thay cho override từng file (người dùng đã chốt). Ước lượng: +2 dòng
## Kết quả
- File đã sửa: `frontend/vite.config.ts` (thêm `testTimeout: 30_000` và một dòng comment).
- `biome check vite.config.ts`: đạt, exit 0 (chỉ có thông báo lệch phiên bản schema của `biome.json`).
- `vitest run src/test/common/utils/ipcUtils.test.ts`: 17/17 PASS, config nạp được.
- Không chạy cả bộ test (theo yêu cầu, verifier chạy). Không có test viết trước, không có coverage (chỉ đổi config).
- Đã rà lại: diff của `vite.config.ts` đúng 2 dòng thêm; không có lỗi.
- Lưu ý: `testTimeout` không đổi hạn của `findBy`/`waitFor` (testing-library) và `hookTimeout`.
- `s3b-check verify --only fe --skip-tests`:

| Kiểm tra | Kết quả |
|---|---|
| Test cũ không bị sửa | CẢNH BÁO (liệt kê cả `rust/tests/**`, task này không đụng) |
| i18n 7 ngôn ngữ | PASS |
| File FE đổi có test | PASS |
| Không `console.*` production | PASS |
| tsc | PASS |
| oxlint | PASS |
| biome | FAIL (`frontend/tsconfig.json`, xem V1) |
| knip | PASS |

- Cỡ giao diện: không áp dụng (không đổi UI).
