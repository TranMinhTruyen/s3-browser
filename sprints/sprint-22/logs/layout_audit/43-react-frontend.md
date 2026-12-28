# react-frontend — SP-22/layout_audit — F2, RG-F2-01 — vòng 11 (tiếp) — 2026-12-27

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/42-react-tester.md
- Lỗi nhận: PRESS-SAU-CUON-DU-MUON
- Tiếp tục từ: không có

## Cần xử lý

### Cần verifier đo trong app
- Nhấn giữ một tab ở 300–1000ms sau thả/Esc khi có phần cuộn dư tới muộn (CPU x6): dải đứng yên.
- Đóng tab bên trái ở 300–1000ms sau thả/Esc (nút đóng hoặc phím tắt): chân trái tab đang chọn được chỉnh ở mốc 1000ms thay vì sau 150ms. Trước vòng này chỉ đóng bằng phím tắt mới chậm như vậy (log 41), nay cả nút đóng.
- Giới hạn (suy từ code, chưa đo): vẫn nhấn giữ quá mốc 1000ms rồi mới có sự kiện thì dải cư xử như bình thường (có thể chỉnh chân sau 150ms); cuộn dư tới sau 1000ms không được đưa về.

## Kết quả
- Task đã làm: F2. `PRESS-SAU-CUON-DU-MUON`: đã sửa.
- File đã sửa: `frontend/src/components/tabs/TabScroller.tsx` (không đổi locale, không đổi file test).
- Nguyên nhân gốc: `markTouched` sau lượt đầu xoá luôn `dropRef`, nên `schedule` mất điều kiện "dải chưa xê dịch thì không hẹn `settle`".
- Cách sửa: trạng thái sau thả/Esc chỉ còn một cờ `touched` (bỏ `shown`); `markTouched` chỉ bật cờ; mốc 300ms và 1000ms cùng chạy một hàm `bringBack`.
- Test viết trước: 12 ca FAIL nay PASS; `components/tabs` 500/500 PASS (15 file), gồm `closing a tab on the left ... 600 ms later`. `vitest related` 589/589 PASS (23 file).
- Coverage `TabScroller.tsx`: lines 100%, stmts 99%, branch 97.27%; dòng chưa phủ 176, 250, 281 không thuộc phần sửa vòng này.
- `tsc --noEmit` PASS; biome trên file đã đổi không phải sửa gì.
- `s3b-check verify --only fe --skip-tests`: tsc, oxlint, knip, console PASS; biome FAIL chỉ do format `frontend/tsconfig.json` (có từ trước, ngoài phạm vi được sửa); "Test cũ không bị sửa" CẢNH BÁO cho `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` (từ vòng trước).
- Đã rà lại: 1/1 file đổi ở vòng này; không phát hiện thêm lỗi.
- Dòng chưa có test: không có. Test cần tester xem: không có. Test cũ cần cập nhật theo plan: không có.
- Function/hook đã sửa: `TabScroller` (`dropRef`, `markTouched`, effect theo `isDragging`).
- Cỡ giao diện: chưa xem tay; không đổi CSS hay kích thước.
- Log đã đọc: 41-react-frontend.md, 42-react-tester.md.

## Thiết kế
- F2 (TabScroller): sau thả/Esc có một cửa sổ 1000ms với đúng một cờ `touched`. `markTouched` chỉ bật cờ. Hai mốc 300ms và 1000ms chạy cùng một hàm: chưa đụng thì đưa tab về; đã đụng thì chỉ chỉnh chân khi số tab đổi và dải chưa xê dịch. Đã đụng mà dải chưa xê dịch thì `schedule` không hẹn `settle` (cả hai nửa cửa sổ). Bỏ cờ `shown`.
  Vì sao: gốc lỗi là `markTouched` sau lượt đầu xoá luôn `dropRef`, mất điều kiện "chưa xê dịch"; gộp hai nửa cửa sổ về một quy tắc thay cho việc thêm nhánh. Ước lượng: âm dòng, 0 hàm mới.
  Giới hạn: `TabScroller` vốn đã dài hơn 150 dòng; vòng này làm ngắn đi.
