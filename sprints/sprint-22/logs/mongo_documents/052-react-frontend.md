# react-frontend — SP-22/mongo_documents — UI-10 — vòng 1 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/051-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- Lỗi cho react-tester: `frontend/src/test/components/tabs/TabScroller.consumers.test.tsx:68:23` oxlint `unicorn(no-useless-spread)` (`[...observers]`). Đây là lỗi duy nhất làm `s3b-check verify` FAIL; tôi không sửa file test.
- `s3b-check` CẢNH BÁO "Test cũ không bị sửa": `TabScroller.test.tsx` 11 dòng cũ (tester cập nhật 3 test theo hành vi mới, log 051).

## Thiết kế
- (a)(b): thêm `ScrollArrow({ tooltip, disabled, onClick, children })` (dùng 2 lần); khi `overflow` render cả hai sau viewport, ở đầu/cuối thì `disabled`. Bỏ `AnimatePresence`/`exit`. Hai hàm bấm tính từ đích đang chạy qua `getHeading(el)`.
- (c): `useLayoutEffect` theo `state.overflow` gọi `scrollIntoView` cho `[data-active]:not([data-exiting])`; `scroll-margin-inline: 1rem` trong `SortableTab.module.css`.
- (d): `animateTo(left, isClick)`; bấm nút dùng tween 300ms (`tweenRef`), con lăn giữ ease mũ, `dt >= 0`. Bấm khi đang cuộn chỉ giảm tốc (ease-out) và tính giờ từ khung hình trước, để không khựng về vận tốc 0 (đánh đổi: bấm dồn thì vận tốc tăng thành bậc).
- Thêm sau khi đo: nút `disabled` không `whileTap` (trước đó vẫn thu 0.9 khi giữ); `.ds-nav` đổi biến màu disabled của Mantine vì trên thanh đen của ERD nút bị khoá ra gần trắng, nổi hơn nút đang bật.

## Kết quả
### File
- `frontend/src/components/tabs/TabScroller.tsx`, `frontend/src/components/tabs/SortableTab.module.css`, `frontend/src/common/theme/design.css` (chỉ `.ds-nav`; áp cho mọi control Mantine bị khoá trên thanh nav), `frontend/src/common/utils/settingUtils.ts` (chỉ comment dòng 93).
- Không đổi locale. `button.module.css` (UI-9) giữ nguyên.
- Đã build lại `frontend/dist` bằng vite để đo.

### Đo lại (Chromium headless qua bản server; 1024px; nhỏ/vừa/lớn; trước = log 049)
| Chỉ số | Trước | Sau |
|---|---|---|
| Tâm nút trừ tâm tab (px) | -0.84 / -1.17 / -2.27 | 0 / 0 / 0 (‹ › `+`, DPR 1, 1.25, 1.5; SQL, S3, ERD) |
| Tab mới bị che lúc bắt đầu tràn (px) | 68.6 / 77.9 / 86.8 (ERD 60/68/76) | 0, hiện trọn |
| Tab mới bị che ở các lần thêm sau | 9.1 / 9.9 / 11.3 | 0 |
| Thu cửa sổ 1400 về 1024, tab active bị che | 55.9 | 0 |
| Mép trái nội dung dịch | 30 / 34 / 38 | 0 |
| 3 lần bấm › cách 1000/100/30ms (vừa, 24 tab), vị trí cuối | 1834/1426/1018 | 1834/1834/1834 |
| 3 lần bấm ‹ cách 1000/100/30ms, vị trí cuối | 2242/2650/3058 | 2242/2242/2242 |
| Thời gian cuộn một lần bấm | 600–700ms, đuôi khoảng 20 khung 0–1px | 283–333ms, đuôi tối đa 2 khung dưới 1px |
| Dạng vận tốc | đỉnh ở khung đầu (100–118px) | hình chuông, khởi đầu 1–9px, đỉnh 53–62px/khung |
| Khung đi lùi / long frame | có `dt` âm ở khung đầu | 0 / 0 (kể cả CPU 4x, lúc đầu có 1–2 khung đứng yên) |

- Con lăn: giữ hành vi cũ (khoảng 780–830ms, không đi lùi).
- Đóng tab làm hết tràn (vừa): hai nút mất và `+` nhảy trái 72px trong một khung (trước 34px với một nút). Đúng lựa chọn "hết tràn thì không có nút", không có hiệu ứng thoát.
- Chưa đo trên WebView2 thật.
- Ảnh: `sprints/sprint-22/verify/mongo_documents/out/UI-10-{sql,erd}-{small,medium,large}.png` (giữa dải) và `...-end.png` (cuối dải, › bị khoá).

### Test
- `vitest run` toàn bộ (sau sửa cuối): 268 file, 6133/6133 PASS; test đỏ của log 051 đã xanh.
- `vitest related` (TabScroller, SortableTab.module.css, settingUtils): 1925/1925 PASS.
- Coverage `TabScroller.tsx`: statements 98.41, branches 96.61, functions 100, lines 100 (nhánh chưa phủ là guard `if (!el) return`).
- Dòng chưa có test: CSS trong `design.css`, `SortableTab.module.css` (jsdom không đo layout, đã xem trên trình duyệt); chưa có assert riêng cho `whileTap` khi `disabled` và mốc `start: lastTimeRef.current` khi bấm giữa lúc cuộn.

### Kiểm tra
- `s3b-check verify --only fe --skip-tests`: tsc PASS, biome PASS, knip PASS, file FE có test PASS, không `console.*` PASS, i18n bỏ qua (không đổi locale), oxlint FAIL (xem "Cần xử lý").
- Đã rà lại: 4/4 file production đã đổi. Tự tìm và sửa 3 lỗi: khựng một khung khi bấm giữa lúc cuộn; nút bị khoá vẫn thu khi giữ; màu nút bị khoá trên thanh đen ERD.
- Function đã sửa (cho `react-tester`): `TabScroller` (`ScrollArrow` mới, `getHeading` mới, `measure`, `step`, `animateTo`, `onClickScrollLeft`, `onClickScrollRight`, `onWheelViewport`, `useLayoutEffect` mới).
- Cỡ giao diện: nhỏ, vừa, lớn (root 14/16/18px) đã đo và chụp trên bản server cho tab SQL và ERD; tab S3 đã đo, không chụp.
- Log đã đọc: 049-react-frontend.md, 051-react-tester.md.
