# verifier — SP-22/layout_audit — ND7, ND8, INFO-1 — vòng 16 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: logs/layout_audit/53-react-frontend.md
- Tiếp tục từ: logs/layout_audit/48-verifier.md

## Cần xử lý
- `react-tester`: `frontend/src/test/components/tabs/TabFrame.endGap.test.tsx` gây 1 unhandled error chập chờn (chạy riêng file: 1/3 lần exit 1, cả bộ cũng bị): `TypeError: Cannot assign to read only property 'scrollLeft'` tại `TabScroller.tsx:268` (vòng rAF ghi `scrollLeft`). Nghi helper `scrollToEnd` (dòng 189, `defineProperty` chỉ đọc; cần `writable: true`); dòng 237 cùng mẫu.
- `react-tester` / planner: `frontend/src/test/pages/s3/bucket/BucketItem.test.tsx` không nằm trong "Test cũ được phép sửa theo plan" (dòng cũ đổi: chỉ thêm `within` vào import, còn lại là case thêm mới, không đổi assert). `TabFrame.endGap.test.tsx` có trong danh sách nhưng thay case "<" theo ND7, plan chưa ghi.
- Môi trường (ngoài branch, người dùng quyết): 2 bản `@codemirror/view` (6.44.5 và 6.44.4 lồng dưới `@codemirror/autocomplete`) làm tsc 4 lỗi, vitest FAIL `SqlEditor.keys.test.tsx` "Tab accepts the highlighted suggestion", và `bun run e2e:build` FAIL. Chưa sửa được thì verify Playwright không build được bằng lệnh chuẩn.
- Verify Playwright (VF-LAY-01..03) BỎ QUA, chờ sửa FAIL trên; bảng `scenario.md` giữ kết quả vòng 12.

## Kết quả
`s3b-check verify --base 325b3f34 --require-db` (13 file FE): CÓ FAIL.
- PASS: FFI, file Rust/Go/FE đổi có test, alias.go, message code, không console.*, oxlint, knip, coverage FE (13 file), cargo fmt/clippy/build/test, go vet/build/test, golangci-lint.
- FAIL: tsc (4 lỗi SqlEditor*), biome (format `frontend/tsconfig.json`, đã biết), vitest (1 fail / 6745, SqlEditor.keys), console sạch (lỗi scrollLeft nói trên).
- CẢNH BÁO: Test cũ không bị sửa (endGap 11 dòng, TabScroller.test 2 dòng, BucketItem.test 1 dòng). BỎ QUA: i18n.
- `s3b-check hash`: fe=eb803bd14921 fetest=c5fa6e1f3a81, khớp checkpoint.

### Đo trong app thật (chế độ server, DPR 2, viewport 1280x800)
Build: `e2e:build` FAIL ở tsc nên build tay `vite build` (PRODUCTION=true) rồi `go build -tags server,production,portable` ra `build/bin/S3Browser-server.exe`. Spec và ảnh: `frontend/e2e/.run/nd54/`.

ND7 (S3, SQL, ERD x small, medium, large): ĐẠT.

| Cỡ | Khe giữa tab | Tab cuối → "+" (không tràn) | Tab cuối → "<" (cuối dải) |
|---|---|---|---|
| small | 4 | 4.00 | S3/SQL 4.39; ERD 3.50 |
| medium | 4 | 4.00 | 4.00 |
| large | 5 | 5.00 | S3/SQL 5.38; ERD 4.50 |

- Lệch tối đa 0.5px (làm tròn subpixel). Tab khuất bên phải (đầu, giữa, gần cuối dải): khe tới "<" 4.25/4.25/5.25.
- Chân phải: còn 14.5..18.38px cho chân (cần >= foot-1 = 14/15/17): không bị cắt. Tab cuối chọn và không chọn như nhau.
- Mép trái nút "<": 15/15 điểm thử trúng nút ở mọi vị trí; bấm thật ở mép x+1 cuộn được dải.

ND8 (S3, SQL, ERD x 3 cỡ; dải vừa, kéo quá mép, dải tràn, tràn kéo từ cuối): ĐẠT. Bán kính góc trên trái của panel = 0px khi đang giữ, đang bay về, sau khi thả, và ở mọi khung hình ghi được (91..102 khung). Ảnh phóng to đã xem (một phần): viền trái liền.

INFO-1 (lăn ngang trên ảnh kéo đang bay về; Esc và thả, trễ 0/20/50ms; ERD, S3, SQL x 3 cỡ): ĐẠT, dải cuộn đúng 200px và ở yên. Kiểm thêm theo khung hình (cỡ small; thả trễ 0..1000ms, Esc): scrollLeft đổi một lần, không bị kéo ngược.

Chưa đo: viewport rất hẹp (ca `keepFoot` khoá ">" ở mục Cần xử lý của log 53).

Container profile s3 (bật trong lượt này) và db vẫn đang chạy.
