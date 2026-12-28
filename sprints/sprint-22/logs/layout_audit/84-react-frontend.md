# react-frontend — SP-22/layout_audit — V5/B3 (lỗi 81) — vòng sửa — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/81-verifier.md, 82-code-reviewer-recheck.md, 83-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- **verifier**: đo lại trên app thật (build lại), jsdom không chứng minh được việc vẽ:
  - đổi cỡ chữ khi editor đang hiện (32 -> 14, 14 -> 32, 32 -> 8) và đổi cỡ giao diện khi cỡ chữ để mặc định: không còn khung trắng (CDP screencast);
  - Small -> Medium khi ẩn, cuộn 90%: không có cảnh báo "Measure loop".

## Thiết kế
- B3: `TopLine.scroll(range): boolean` (sửa) — vào: đích cuộn; ra: `true` nếu là đích của plugin; trong microtask đặt `scrollTop` rồi phát `scroll` trên `scrollDOM`; lỗi: không có.
  Vì sao: CodeMirror chỉ dựng lại DOM khi nhận `scroll`; dùng đường này (Phương án sửa của reviewer) thì không cần cờ ẩn/hiện. Ước lượng: +2 dòng, không thêm hàm.

## Kết quả
- B3 / lỗi 81: đã sửa theo Phương án sửa của reviewer. Nguyên nhân: cuộn trong microtask sau vòng đo, DOM vẫn dựng quanh vị trí cũ tới khi có sự kiện `scroll` ở khung sau.
- File đã sửa: `frontend/src/pages/sql/components/sqlEditor/keepTopLine.ts`. Không đổi locale, bindings, test.
- Test viết trước -> pass: vitest `sqlEditor/` 8 file, 146/146 (gồm 5 test mới và 2 test measure loop), không cảnh báo. `vitest related keepTopLine.ts`: PASS 168/168 (12 file).
- Coverage `keepTopLine.ts` + `SqlEditor.tsx`: statements 114/114, branches 47/47, functions 31/31, lines 95/95.
- `s3b-check verify --only fe --skip-tests --base 325b3f34`: ĐẠT (tsc, oxlint, biome, knip, file FE có test, không `console.*`). CẢNH BÁO "Test cũ không bị sửa": `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx`, do commit trước của branch (như log 81).
- `biome check --write` báo info lệch phiên bản schema của `biome.json` (2.6.11, CLI 2.6.12), không do thay đổi này.
- Đã rà lại: 1/1 file đã đổi trong vòng này, không có lỗi phát hiện thêm.
- Function đã sửa: `TopLine.scroll` (`keepTopLine.ts`).
- Cỡ giao diện: chưa xem tay; test jsdom phủ đổi giữa nhỏ/vừa/lớn.
