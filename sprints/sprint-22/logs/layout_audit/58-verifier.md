# verifier — SP-22/layout_audit — B2, ND7, ND8, VF-LAY-01..03 — vòng 17 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/57-react-frontend.md
- Tiếp tục từ: sprints/sprint-22/logs/layout_audit/54-verifier.md

## Cần xử lý
- Không có lỗi code của branch.
- `biome` FAIL chỉ ở `frontend/tsconfig.json` (format), thay đổi của người dùng ngoài branch, đã biết; không tính lỗi branch.
- Ghi nhận: VF-LAY-01 có 59 mục không rê được để kiểm tooltip (vòng 12: 14). Không tính là đạt, chi tiết ở dưới.
- Ghi nhận: plan không ghi việc ca "<" trong `TabFrame.endGap.test.tsx` được thay theo ND7 (file có trong danh sách được sửa).

## Kết quả

`s3b-check verify --base 325b3f34 --require-db` (13 file FE), hash rust=cec4875ee494 go=5eb91bffcfbd fe=556c35e1918f fetest=3c62b8b30ac5.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | PASS | |
| File Rust / Go đổi có test | PASS | |
| alias.go | PASS | |
| Message code đủ 7 ngôn ngữ | PASS | không có message code mới |
| Test cũ không bị sửa | CẢNH BÁO | endGap 12 dòng, TabScroller.test 2 dòng; cả hai trong danh sách được sửa |
| i18n | BỎ QUA | không đổi file locale |
| File FE đổi có test, không console.* | PASS | |
| tsc, oxlint, knip | PASS | |
| biome | FAIL | chỉ `tsconfig.json` (ngoài branch) |
| vitest | PASS | 282 file, 6754 test; console sạch |
| FE coverage ≥ 95% dòng đổi | PASS | 13 file |
| cargo fmt/clippy/build/test | PASS | |
| go vet/build/test, golangci-lint | PASS | |
| bindings mới nhất | PASS | khớp |
| Kịch bản RG của plan | PASS | RG-F2-01 nằm trong vitest toàn bộ |
| Checklist verifier của plan | PASS | coverage đủ; `audit.json` 0 lỗi, mục chưa kiểm ghi dưới |
| Verify Playwright | PASS | ĐẠT 3, KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 3 dòng và dòng ngày |

`e2e:build` PASS, `@codemirror/view` còn một bản 6.44.5.

### Verify Playwright
- VF-LAY-01: selftest 1/1; en, vi, de, ja, ru, zh-CN, zh-TW mỗi ngôn ngữ 16/16.
- VF-LAY-02: 11/11 (lần này meiryo-ui có chạy, không SKIP).
- VF-LAY-03: 12/12.
- `out/audit.json`: errors 0; tests 135/135, missing rỗng.

Chưa kiểm (60 dòng trong `audit.json`):
- font sf-pro: máy không có, số đo là của Inter.
- `progress-window` large@1024x700: 14 (như các vòng trước).
- `data-grid`, `sql-error`, `structure-column`, `structure-index`, `structure-constraint` large@1024x700: mỗi màn 7 (chuỗi kết nối trên card hồ sơ DB `127.0.0.1:10034/demo`).
- `sql-context-menu` large: 10 (card `127.0.0.1:10032/demo` và `10034/demo`, en/ja/ru/zh-CN/zh-TW).
- Nguyên nhân 45 mục mới chưa xác minh. Phần tử là card hồ sơ DB ở navbar, không thuộc các file tab branch sửa sau vòng 12. Ảnh cỡ medium cho thấy container PostgreSQL có thêm DB `e2e_seh`; suy đoán cây dài hơn đẩy card ra chỗ không rê được (chưa kiểm chứng).

### Đo trong app thật (chế độ server, DPR 2), spec tạm `frontend/e2e/.run/nd58/`
- B2: ĐẠT 9/9 (S3, SQL, ERD x small, medium, large). Tab đang chọn cách mép trái 2, 8, 16, 2x chân cong - 2 px; cuộn bằng wheel, nút ">", wheel ngang. Mọi ca: ">" khoá, `data-more` bật, còn khuất 3..35 px; khoảng tab thấy được tới nút "<" 4.25 (small, medium) / 5.25 (large), khe tab 4/4/5.
- ND7: 9/9 chạy xong. Khe tới nút bên phải khi vừa, đầu, giữa, gần cuối: 4.25/4.25/5.25. Cuối dải: S3/SQL 4.5/4.25/5.5; ERD 3.75/4.25/4.75 (ERD small hụt 0.25 px, large 0.25 px so với khe tab, dưới 1 px). Chỗ chân cong bên phải cuối dải 14.5..18.4 px (chân 15/16/18 S3, SQL; ERD như số đo). Mép trái nút "<" trúng 15/15.
- ND8: 9/9, bán kính 0px ở mọi trạng thái (vừa, kéo quá, tràn, tràn từ cuối).
- Chưa đo: viewport rất hẹp.

Container s3 và db đã chạy sẵn trước vòng này, để nguyên.
