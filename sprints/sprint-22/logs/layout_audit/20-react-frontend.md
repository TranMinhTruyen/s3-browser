# react-frontend — SP-22/layout_audit — F2 (ND2, ND6) — vòng sửa 5 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/18-verifier.md, 19-react-tester.md
- Tiếp tục từ: lượt trước (chạm giới hạn lượt, chưa ghi log; code ND2 và ND6 đã nằm trong git diff)

## Cần xử lý
- không có. Lưu ý cho verifier/reviewer ở "Lưu ý".

## Thiết kế
- `keepFoot(el, left): number` dùng chung cho hai mũi tên, `measure` và lần chỉnh sau khi cuộn: nhận viewport và vị trí định cuộn, trả vị trí giữ được chân trái; không có tab đang chọn thì giữ nguyên.
- Chỉnh sau khi cuộn bằng timer 150ms sau `scroll`/ResizeObserver (đóng tab bên trái không phát `scroll`); effect chuyển xuống dưới `animateTo`.
- `TabScroller.tsx` 257 -> 302 dòng: đã dài sẵn, phần thêm cần ref viewport và `animateTo`, không tách hook dùng một lần.
- ND6: chỉ CSS (`chromeTab.module.css`), không thêm biến.
- Đánh đổi ND2 (người dùng chốt chân cong đủ): cuối dải, d = 2..15px thì tab cuối khuất 17-d px; cuộn có thể nảy lại tối đa khoảng 33px.

## Kết quả
- ND2-a/b/c: đã sửa (`TabScroller.tsx`).
- ND6: đã sửa (`chromeTab.module.css`): `::before` không còn vạch ngang, `::after` chồng 1px vào tab nên hết vạch dọc.
- vitest `src/test/components/tabs/TabScroller*`: 4 file, 115/115 PASS. `vitest related` 2 file đã đổi: 23 file, 418/418 PASS.
- Coverage `TabScroller.tsx` (`src/test/components/tabs`, 278/278 PASS): stmts 98.11, branch 96.55, funcs 100, lines 100; nhánh chưa phủ ở dòng 163, 191, 214.
- Rà lại (5b): 2/2 file production của task, không thấy lỗi cần sửa.
- `s3b-check verify --only fe --skip-tests`: FAIL (exit 1)

| Mục | Kết quả |
|---|---|
| tsc, oxlint, knip, không `console.*`, file FE đổi có test | PASS |
| biome | FAIL: chỉ format `frontend/tsconfig.json` (file "KHÔNG commit" trong checkpoint, không phải của task, không đụng). `biome check` 2 file của task: sạch |
| Test cũ không bị sửa | CẢNH BÁO: `TabFrame.endGap.test.tsx` (tester đổi theo ND4) |
| i18n, Go | bỏ qua (không đổi locale/Go) |

## Đo ND6
- Playwright, S3 tối, 3 cỡ x tỉ lệ 1, 1.25, 1.5, 1.75, 2 x 5 độ lệch lẻ px: CSS cũ vạch ngang 1, vạch dọc 5-7 (tỉ lệ 1.25-1.75); CSS mới 0/0 mọi tổ hợp.
- Ảnh trước/sau bản build: S3/SQL tối 150% vạch dọc 7 -> 0, sáng 150% 1 -> 0.
- Ảnh phóng to: `sprints/sprint-22/verify/layout_audit/out/nd6-fe/`.

## Lưu ý
- ERD (1 tab): đường màu viền chạy dọc dưới mép trái tab ĐẦU giống nhau trước và sau sửa; là viền khung chạy tiếp, giống ảnh tab đầu ở S3, không phải ND6. Verifier xem lại, kể cả ERD nhiều tab.
- Verifier đo tiếp: ND2 trong app (lượt này chưa xem tay), ND6 đủ tổ hợp SQL/ERD/sáng.
- Suy đoán chưa kiểm: timer chỉnh cuộn có thể chạy khi đang kéo tab (dnd-kit) mà tạm dừng, xê dịch dải tối đa khoảng 33px.
- `frontend/e2e/.run/v13/` không phải của lượt này, để nguyên. File tạm của F2 đã xoá.
