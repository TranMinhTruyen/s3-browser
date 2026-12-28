# react-frontend — SP-22/layout_audit — F2, RG-F2-01 — vòng 11 — 2026-12-27

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/39-verifier.md, 40-react-tester.md
- Lỗi nhận: ESC-MAT-TAB, DOI-CO-KHI-KEO
- Tiếp tục từ: không có

## Cần xử lý

### Test cần tester xem
- `frontend/src/test/components/tabs/TabScroller.dragEnd.test.tsx`, `scrolling by hand right after $name` > `stays where a scroll without a wheel event left it ($delay ms later, position $to)` FAIL đúng 6 ca (dự kiến theo hướng được giao, log 40): `the drop` và `Escape` x (20ms, 476), (250ms, 0), (20ms, 632). Lý do: gán `scrollLeft` không kèm sự kiện người dùng, nay được coi là cuộn dư. Cần thêm `pointerDown` (hoặc `wheel`) trên vùng cuộn, giữ nguyên kỳ vọng.
- Chưa có test khẳng định hành vi:
  1. Cuộn dư tới sau 300ms (lượt thứ hai, `LATE_SCROLL_DELAY`): thả/Esc, chờ 400–900ms, đổi `scrollLeft` + `scroll` không kèm sự kiện, chờ quá 1000ms: tab đang chọn hiện đủ, đủ chân.
  2. Người dùng đụng giữa hai lượt (300–1000ms) rồi cuộn: dải đứng yên; nhấn giữ tab ở khoảng đó rồi có `scroll`/`transitionend` không xê dịch: dải không chạy khỏi con trỏ.
  3. Focus từ ngoài vào một tab trong 1000ms sau thả (`focus` + `scrollLeft` đổi): dải đứng ở vị trí trình duyệt cuộn tới.

### Cần verifier đo trong app
- Lặp lại các ca ESC-MAT-TAB (450/500/550ms, CPU x6 sau 1000ms) và DOI-CO-KHI-KEO.
- Yêu cầu "trong 300ms sau thả/Esc dải đứng yên khi người dùng cuộn": gán `scrollLeft` bằng script KHÔNG kèm sự kiện nay bị coi là cuộn dư (đổi có chủ đích). Đo bằng thao tác thật: wheel, bánh xe ngang, cuộn còn đà, cảm ứng, nút giữa, phím, hai mũi tên.
- Đóng tab bằng phím tắt khi con trỏ/focus ở ngoài dải trong 300–1000ms sau thả: chân trái được chỉnh ở mốc 1000ms thay vì sau 150ms.

## Kết quả
- Task đã làm: F2 (vòng 11). `ESC-MAT-TAB`: đã sửa. `DOI-CO-KHI-KEO`: đã sửa (cùng gốc). `ESC-MAT-TAB (test)`: của react-tester.
- File đã sửa: `frontend/src/components/tabs/TabScroller.tsx` (không đổi locale, không đổi file test).
- Nguyên nhân gốc: mọi thay đổi `scrollLeft` sau thả/Esc đều bị suy là người dùng cuộn, nên phần cuộn dư của autoscroll huỷ hẹn giờ đưa tab về.
- Cách sửa:
  - Chỉ sự kiện người dùng mới đặt `touched`: wheel, pointerdown, keydown, focus trên vùng cuộn, và hai nút mũi tên (nằm ngoài vùng cuộn).
  - Chưa `touched`: `scroll`/resize chỉ cập nhật `drop.left`, giữ hẹn giờ.
  - Đưa tab về ở 300ms, thêm một lượt ở 1000ms (300 + 700) cho cuộn dư tới muộn. Người dùng đụng sau lượt đầu thì huỷ lượt hai, dải cư xử như trước.
  - Giới hạn: cuộn dư tới sau mốc 1000ms không được đưa về.
- Test viết trước: 38/38 PASS. `components/tabs`: 420/426 PASS; `vitest related`: 509/515 PASS (23 file). 6 FAIL là 6 ca đã nêu ở trên. Coverage `TabScroller.tsx`: lines 100%, stmts 99.04%, branch 97.32%.
- `tsc --noEmit` PASS; biome trên file đã đổi không phải sửa gì.
- `s3b-check verify --only fe --skip-tests`: oxlint, knip, console PASS; biome FAIL chỉ do format `frontend/tsconfig.json` (có từ trước, ngoài phạm vi); "Test cũ không bị sửa" CẢNH BÁO cho `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` (có từ vòng trước, không phải vòng này).
- Đã rà lại: 1/1 file đổi ở vòng này; không phát hiện thêm lỗi.
- Function/hook đã sửa: `TabScroller` (`dropRef`, `markTouched`, effect theo `isDragging`, `schedule`, `onClickScrollLeft`, `onClickScrollRight`, JSX vùng cuộn); hằng mới `LATE_SCROLL_DELAY`.
- Cỡ giao diện: chưa xem tay; không đổi CSS hay kích thước.
- Log đã đọc: 39-verifier.md, 40-react-tester.md.

## Thiết kế
- F2 (TabScroller): chỉ sự kiện người dùng (wheel, pointerdown, keydown, focus, hai nút mũi tên) mới đặt `touched`; chưa `touched` thì `scroll`/resize chỉ cập nhật `drop.left`, không huỷ hẹn giờ. Lượt đưa tab về ở 300ms, thêm một lượt ở 1000ms; người dùng đụng sau lượt đầu thì huỷ lượt hai.
  Vì sao: dùng lại `dropRef`/`timerRef`/`markTouched`; đã cân nhắc hẹn lại theo từng `scroll` (phải chặn thêm khi vòng lặp cuộn đang chạy, có thể lặp mãi) và theo dõi tới khi người dùng đụng (vỡ test cũ "cuộn qua tab sau Esc" ở 1500ms). Ước lượng: +25 dòng, 0 component mới.
  Giới hạn: `TabScroller` đã dài hơn 150 dòng, vòng này thêm khoảng 18 dòng không tính comment (hơn mốc +10); không tách hook vì là vòng sửa lỗi, tách sẽ kéo theo `settle`, `timerRef` và `schedule`.
