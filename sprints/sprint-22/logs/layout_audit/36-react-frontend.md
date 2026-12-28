# react-frontend — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 10 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/35-react-tester.md, 34-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
Cho react-tester (không chặn):
- Chưa có test: sau Esc, nhấn giữ một tab rồi `transitionend` (`transform`) hoặc `scroll` không xê dịch tới trong 300ms, tab đang chọn mất chân trái (gap 0..32) thì dải vẫn đứng yên.

Cho verifier (đo trong app, jsdom không mô phỏng được):
- Esc và thả sau autoscroll, hai chiều: nếu trình duyệt tự xê dịch `scrollLeft` sau khi thả (kẹp khi ô trượt về, neo cuộn khi đổi thứ tự) thì dải coi là đã bị đụng và không đưa tab về.
- Sáu ca của log 34/35: cuộn ngang, gán `scrollLeft`, cuộn còn đà, giảm chuyển động (mũi tên, bánh xe dọc), nhấn giữ tab.

Ghi nhận còn lại (suy luận, không sửa): nhấn nút đóng một tab bên trái trong 300ms sau khi thả, và sau khi đóng tab đang chọn rơi đúng vào khoảng 0..32px thì chân trái không được chỉnh cho tới lần cuộn hoặc đổi cỡ kế tiếp.

## Thiết kế
- F2: `TabScroller` (sửa) — vào: `isDragging` về `false`, sự kiện scroll/resize/transitionend, nhấn và lăn chuột trên dải; ra: sau 300ms đưa tab đang chọn về chỉ khi từ lúc thả/Esc không ai xê dịch, nhấn hay lăn trên dải; lỗi: không có.
  Vì sao: gộp hẹn giờ `settle` và hẹn giờ kết thúc kéo thành một (`timerRef`); trong cửa sổ chờ, sự kiện không xê dịch dải bị bỏ qua nên chỉ còn một việc tự chỉnh đang treo; so `scrollLeft` phủ mọi cách cuộn. Đã thử hai hàm huỷ (bỏ: nhấn xong `transitionend` vẫn hẹn `settle`). Ước lượng: +15 dòng, 1 callback nhỏ. Component đã dài hơn 150 dòng từ trước.

## Kết quả
- Đã làm: F2 (CUON-NGANG, CUON-KHONG-WHEEL, CUON-CON-DA, GIAM-CHUYEN-DONG, NHAN-GIU): đã sửa. Không có task bỏ lại.
- Nguyên nhân: hẹn giờ kết thúc kéo luôn cuộn tab đang chọn, không xét người dùng đã làm gì từ lúc thả/Esc.
- File đã sửa: `frontend/src/components/tabs/TabScroller.tsx`. Không đổi locale, test.
- Test viết trước → pass: `src/test/components/tabs` 346/346 (gồm 21 ca đang fail); `vitest related` 435/435 (23 file), không thấy warning.
- Coverage `TabScroller.tsx`: dòng 100%, nhánh 97,1%; dòng đã đổi đều được phủ.
- `tsc --noEmit` PASS. `s3b-check verify --only fe --skip-tests`: tsc, oxlint, knip, có test, không console.* PASS; biome FAIL do `frontend/tsconfig.json` format (ngoài file của vòng này, như log 33); CẢNH BÁO test cũ: `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` (plan đã cho phép, vòng này không sửa).
- Đã rà lại: 1/1 file đã đổi; lỗi tự tìm thấy và đã sửa: bản đầu cho `transitionend` hẹn lại `settle` sau khi người dùng đã nhấn giữ.
- Function/hook đã sửa: `TabScroller` (effect kết thúc kéo, `schedule` trong effect theo dõi cuộn, `onWheelViewport`, thêm `markTouched` gắn `onPointerDownCapture`).
- Test cũ cần cập nhật theo plan: không có.
- Cỡ giao diện: chưa xem tay (không đổi bố cục).
- Log đã đọc: `35-react-tester.md`, `33-react-frontend.md`, `34-verifier.md`.
