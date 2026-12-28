# react-frontend — SP-22/layout_audit — V61-1 — vòng 19 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/61-verifier.md, 62-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- V61-1: rule riêng `.strip { width: round(down, 100%, 1px); }` trong `chromeTab.module.css` — vào: bề rộng khung chứa; ra: dải rộng số px nguyên, không rộng hơn khung; lỗi: không có.
  Vì sao: sửa ở nguồn (dải rộng lẻ làm viewport lẻ, `clientWidth` bị làm tròn), đúng cách verifier đã thử; chỉ CSS, không đo bằng JS. Ước lượng: +8 dòng, 0 hàm mới.

## Kết quả
- V61-1: đã sửa. File: `frontend/src/components/tabs/chromeTab.module.css`.
- Test viết trước: `TabFrame.stripWidth.test.tsx` 2/2 PASS; `vitest related` PASS (26 file, 551 test); `src/test/components/tabs` PASS (17 file, 531 test). Coverage: không áp dụng (chỉ đổi CSS).
- Đã rà lại: 1/1 file; lỗi tự tìm thấy: không có. `TabScroller`/`SortableTabRow`/`TabFrame` không đổi; dải là con của `Tabs` flex column, không margin ngang, nên `100%` bằng bề rộng kéo giãn trước đây.
- Dòng chưa có test: không có.
- Function/hook/store action đã sửa: không có.
- Test cũ cần cập nhật theo plan: không có.
- `s3b-check verify --only fe --skip-tests`: ĐẠT (test cũ không bị sửa, file FE đổi có test, console, tsc, oxlint, biome, knip PASS; Rust, Go, i18n bỏ qua).
- Cỡ giao diện: chưa xem tay sau khi sửa. Verifier (log 61) đã thử đúng khai báo này bằng CSS chèn vào app: sai số 0 ở cỡ small và large, rộng 1024-1280.
- Cần đo lại trong app thật (jsdom không tính layout): cuối dải `viewport.right - tabCuối.right = --chrome-foot` (±0,1) ở S3, SQL, ERD, cỡ small và large.
- Log đã đọc: 61-verifier.md, 62-react-tester.md.
