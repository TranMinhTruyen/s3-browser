# react-tester — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 11 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/39-verifier.md (ESC-MAT-TAB, DOI-CO-KHI-KEO, ESC-MAT-TAB (test))
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho react-frontend (`frontend/src/components/tabs/TabScroller.tsx:228` và `:248-251`)
Sau thả/Esc, `scrollLeft` đổi mà không có thao tác người dùng (phần cuộn dư của autoscroll) bị coi là người dùng đã đụng: hẹn giờ 300ms bị huỷ, chỉ còn `settle` (chỉnh chân). 38 test mới FAIL.

| Mã | Kịch bản | Mong đợi | Thực tế (khoảng trống trái của tab) | FAIL |
|---|---|---|---|---|
| ESC-MAT-TAB | Thả/Esc, rồi `scrollLeft` + `scroll` đổi một hay nhiều lần sau 5/17/30/100ms, cả hai chiều, gồm ca lúc thả tab còn hiện đủ (`dragEnd`) | 32 < gap <= 284 | âm (-216, -24, -78...) hoặc 324/374/416 | 22 |
| ESC-MAT-TAB | Như trên, kèm chuột chỉ di trên dải và nhả trên một tab | như trên | âm | 2 |
| ESC-MAT-TAB | Autoscroll thật của dnd-kit, `scrollBy` có hiệu lực trễ 17/30ms (gộp hoặc từng lệnh), Esc và thả (`autoscroll`) | tab hiện đủ, đủ chân | -451, -22, -6, -2,5 | 12 |
| DOI-CO-KHI-KEO | Đổi cỡ cửa sổ giữa lúc autoscroll rồi Esc, có cuộn dư | như trên | khuất | 2 |

### Test cũ mâu thuẫn với cách mô phỏng thật (không sửa; cần tester xử lý nếu react-frontend làm theo hướng dưới)
`TabScroller.dragEnd.test.tsx`, `stays where a scroll without a wheel event left it` (3 ca x thả/Esc = 6 test): gán `scrollLeft` + `scroll` sau 20/250ms mà **không có sự kiện người dùng nào**. Trong app, dải ẩn thanh cuộn (`scrollbarWidth: 'none'`) nên cuộn luôn đi kèm `wheel`, `pointerdown` (cảm ứng, nút giữa), `keydown` hoặc nút mũi tên. Test mới ở cùng thời điểm có kèm các sự kiện đó.
- Nếu sửa theo "chỉ sự kiện người dùng mới tính là đã đụng": đúng 6 test này FAIL, mọi test khác (cũ và mới) PASS (đã chạy trên bản sao tạm trong thư mục test, đã xoá). Khi đó giao lại react-tester thêm `pointerDown` vào 6 ca, giữ nguyên kỳ vọng.
- Không bắt buộc theo hướng này: 6 test cũ khác test mới ở chỗ dải không tự cuộn trong lúc kéo, nên một cách sửa dựa vào dấu hiệu đó có thể giữ cả hai (chưa thử).
- Hướng đã thử trên bản sao: `onPointerDownCapture`, `onKeyDownCapture`, `onWheel`, `onClick` hai mũi tên gọi `markTouched`; trong 300ms sự kiện `scroll` chỉ huỷ hẹn giờ khi đã `touched`; hết 300ms chưa `touched` thì `scrollIntoView` dù `scrollLeft` đã khác.
- Lưu ý: nút mũi tên nằm ngoài vùng cuộn nên phải tính riêng (test `keeps the position reached with ... arrow`, giảm chuyển động).

### Cần verifier đo trong app
- Cuộn dư tới sau 300ms (CPU rất chậm) không được test nào phủ.
- Cuộn bằng phím sau thả/Esc: test chỉ mô phỏng `keydown` Tab trên một tab rồi đổi `scrollLeft`.

## Kết quả
- Chế độ: Sprint viết trước (vòng sửa 11), task F2 / RG-F2-01.
- vitest `src/test/components/tabs`: 388 PASS / 38 FAIL (426); cả 38 là test mới. Console: không thấy warning. `tsc --noEmit` PASS; biome không sửa gì.
- Không chạy `s3b-check verify`, không đo coverage (bước viết trước).

### Test viết trước
| File / nhóm test | Mã | Trên code hiện tại |
|---|---|---|
| `dragEnd`: `the autoscroll still moves the strip just after ...` / `brings the selected tab back` (11 ca x 2), `...mouse only moves over the strip` (x 2) | ESC-MAT-TAB | FAIL mới (24) |
| `autoscroll`: `the last autoscroll steps arrive after the drag has ended` (3 kiểu trễ x 4 ca) | ESC-MAT-TAB | FAIL mới (12) |
| `autoscroll`: `...window was resized during the drag` (2 chiều) | DOI-CO-KHI-KEO | FAIL mới (2) |
| `dragEnd`: trackpad sau cuộn dư; nhấn giữ tab sau cuộn dư; cảm ứng / nút giữa / phím rồi cuộn | yêu cầu cũ | PASS (đối chứng, 16) |

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F2-01 | toàn bộ `src/test/components/tabs` (assert cũ giữ nguyên) | PASS |

### File test sửa
- `frontend/src/test/components/tabs/TabScroller.dragEnd.test.tsx`: chỉ thêm cuối file.
- `frontend/src/test/components/tabs/TabScroller.autoscroll.test.tsx`: thêm nhóm mới cuối file; hai helper `dropWhileAutoscrolling`, `escapeAfterAutoscroll` nhận thêm tham số tuỳ chọn (không truyền thì như cũ), không đổi assert của test cũ.

### Không test được
- Thời điểm thật trình duyệt áp phần cuộn dư và việc đổi cỡ cửa sổ thật: jsdom không có layout; `scrollBy` trễ và lời gọi `ResizeObserver` là mô phỏng.
