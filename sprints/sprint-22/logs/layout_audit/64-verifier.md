# verifier — SP-22/layout_audit — V61-1, format tsconfig, VF-LAY-01..03 — vòng 20 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/63-react-frontend.md, 62-react-tester.md
- Tiếp tục từ: sprints/sprint-22/logs/layout_audit/61-verifier.md

## Cần xử lý
không có

## Kết quả

`s3b-check verify --base 325b3f34 --require-db` (13 file FE trong `--include`).

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | PASS | |
| File Rust / Go đổi có test | PASS | |
| alias.go | PASS | |
| Message code đủ 7 ngôn ngữ | PASS | không có message code mới |
| Test cũ không bị sửa | CẢNH BÁO | endGap 12 dòng, TabScroller.test 2 dòng; cả hai trong danh sách được sửa |
| i18n | BỎ QUA | không đổi file locale |
| File FE đổi có test, không console.* | PASS | |
| tsc, oxlint, biome, knip | PASS | biome đã hết FAIL ở `tsconfig.json` |
| vitest | PASS | 283 file, 6756 test; console sạch |
| FE coverage ≥ 95% dòng đổi | PASS | 13 file |
| cargo fmt/clippy/build/test | PASS | |
| go vet/build/test, golangci-lint | PASS | |
| bindings mới nhất | PASS | khớp |
| Kịch bản RG của plan | PASS | RG-F2-01 nằm trong vitest toàn bộ |
| Checklist verifier của plan | PASS | coverage đủ; `audit.json` 0 lỗi, mục chưa kiểm ghi dưới |
| Verify Playwright | PASS | ĐẠT 3, KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 3 dòng và dòng ngày |

`e2e:build` PASS (bản build mới, có CSS V61-1), dùng cho mọi lượt đo dưới.

### Verify Playwright
- VF-LAY-01: selftest 1/1; en, vi, de, ja, ru, zh-CN, zh-TW mỗi ngôn ngữ 16/16.
- VF-LAY-02: 11/11.
- VF-LAY-03: 12/12.
- `out/audit.json`: errors 0; tests 135/135, missing rỗng.
- Lượt chạy ghi lại nhiều ảnh `out/*.png` (file đã track, hiện ở trạng thái sửa).

Chưa kiểm (50 mục trong `audit.json`):
- font sf-pro: máy không có, số đo là của Inter.
- `progress-window` large@1024x700: 14.
- `data-grid`, `sql-error`, `structure-column`, `structure-index`, `structure-constraint` large@1024x700: mỗi màn 7 (chuỗi kết nối `127.0.0.1:10034/demo` trên card hồ sơ DB, không rê được để kiểm tooltip).

### V61-1 trong app thật (chế độ server), spec tạm `frontend/e2e/.run/v64/` (17/17 PASS, console sạch)
Cửa sổ 1024x768 (ERD 1024x640), DPR 2.

| Khe tab cuối tới nút "<" ở cuối dải | small (khe 4) | medium (khe 4) | large (khe 5) |
|---|---|---|---|
| S3 | 4,00 | 4,00 | 5,00 |
| SQL | 4,00 | 4,00 | 5,00 |
| ERD | 4,00 | 4,00 | 5,00 |

- Ca end-last, end-prev, after-add: sai số `viewport.right - tabCuối.right - --chrome-foot` = 0.
- ERD và S3, DPR 1, 1,25, 1,5, 2, rộng 1024 và 1280, ba cỡ: sai số 0.

Không hồi quy (9 tổ hợp):
- Khe tới "+" khi vừa: 4 / 4 / 5.
- Đầu, giữa dải: khoảng tab thấy được tới "<" 4,13 / 4,13 / 5,13 (bậc đo 0,125).
- "<", ">", "+" bấm trúng 9/9 điểm; cuộn đúng; disabled ở đầu/cuối.
- Tab chọn hiện trọn; chân cong không bị cắt (xem ảnh s3-small, erd-large cuối dải, sql-medium fit3); tab đầu được chọn: bán kính góc khung 0px, dx = 0.
- Trang không lăn ngang, không phần tử ngoài khung nhìn.

Container s3 và db đã chạy sẵn, để nguyên. App e2e đã tắt.
