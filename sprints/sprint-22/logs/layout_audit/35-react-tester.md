# react-tester — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 10 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/34-verifier.md (CUON-TRONG-300MS)
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho react-frontend (`frontend/src/components/tabs/TabScroller.tsx:205-213`)
Hẹn giờ `DRAG_END_DELAY` luôn gọi `scrollActiveIntoView`, không xét người dùng đã làm gì từ lúc thả/Esc. Test: `frontend/src/test/components/tabs/TabScroller.dragEnd.test.tsx`, 21 FAIL / 40.

| Mã | Kịch bản (trong 300ms sau khi thả hoặc Esc) | Mong đợi | Thực tế | Số test FAIL |
|---|---|---|---|---|
| CUON-NGANG | `wheel` có `deltaX` rồi `scrollLeft` đổi (0 / 150 / 280ms) | giữ chỗ người dùng cuộn (632, 0) | bị kéo về (382, 150) | 8 |
| CUON-KHONG-WHEEL | chỉ `scrollLeft` + `scroll` (thanh cuộn, cảm ứng, phím, cuộn giữa), gồm ca tab chỉ bị cắt một phần | giữ nguyên | bị kéo về | 6 |
| CUON-CON-DA | cuộn ngang từng 10px suốt 500ms | dừng ở 632 | 492 | 2 |
| GIAM-CHUYEN-DONG | giảm chuyển động bật: mũi tên trái/phải, bánh xe dọc hai chiều | giữ vị trí đã tới | bị kéo về (382 thay vì 632; 150 thay vì 100, 82) | 4 |
| NHAN-GIU | tab đang khuất, sau khi thả nhấn giữ một tab (chưa đi đủ 5px) | dải không dịch dưới con trỏ | dịch 436 -> 382 | 1 |

Lưu ý khi sửa:
- Chỉ huỷ theo `wheel` (gợi ý của log 34) chưa đủ: CUON-KHONG-WHEEL và GIAM-CHUYEN-DONG vẫn FAIL.
- Huỷ theo mọi sự kiện `scroll` cũng sai: sự kiện `scroll` của bước autoscroll cuối có thể tới sau khi thả (test `a late scroll event arrives without any movement`).
- Hướng đã thử trên bản sao tạm (đã xoá): nhớ `scrollLeft` lúc `isDragging` về `false`, hẹn giờ bỏ qua nếu `scrollLeft` đã khác; `pointerdown` trên vùng cuộn thì huỷ hẹn giờ. 183/183 test `TabScroller*` PASS. Đây chỉ chứng minh kỳ vọng đạt được cùng lúc, không bắt buộc làm theo.
- Rủi ro của hướng đó mà jsdom không mô phỏng: trình duyệt thật có thể tự kẹp `scrollLeft` khi ô trượt về làm nội dung hẹp lại (transform), khi đó việc sửa vị trí của vòng 9 bị bỏ qua. Verifier cần đo lại Esc và thả sau autoscroll, hai chiều, trong app.

### Cần hỏi người dùng
1. Nhấn giữ chuột lên một tab (chưa kéo) trong 0,3 giây sau khi thả hoặc Esc, dải có được tự dịch không?
   - Không dịch (Recommended): giữ test `does not move the strip while the pointer is pressed on a tab`; tab không chạy khỏi con trỏ, không mất click.
   - Được dịch: bỏ test đó.
   Plan không nói ca này; test đang viết theo phương án đề xuất.

## Kết quả
- Chế độ: Sprint viết trước (vòng sửa 10), task F2 / RG-F2-01.
- vitest `src/test/components/tabs`: 325 PASS / 21 FAIL (346); cả 21 là test mới. `tsc --noEmit` PASS; biome không sửa gì ở file mới. Console: không thấy warning.
- Không chạy `s3b-check verify`, không đo coverage (bước viết trước).

### Test viết trước (`TabScroller.dragEnd.test.tsx`)
| Test | Mã | Trên code hiện tại |
|---|---|---|
| scrolling by hand right after the drop / Escape (8 ca mỗi bên) | ND2 | FAIL mới (16) |
| scroll controls, with reduced motion (mũi tên, bánh xe dọc) | ND2 | FAIL mới (4) |
| does not move the strip while the pointer is pressed on a tab | ND2 | FAIL mới (1) |
| scroll controls, with full motion | ND2 | PASS (đối chứng, 4) |
| still brought back: không làm gì / `scroll` trễ / `wheel` ngoài dải / cuộn trackpad trong lúc kéo / đã tự cuộn sau lượt kéo trước (thả, Esc) | ND2 | PASS (đối chứng, 10) |
| lượt kéo mới trong cửa sổ; bấm tab khác; thêm tab; đóng tab; unmount | ND2 | PASS (đối chứng, 5) |

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F2-01 | toàn bộ `src/test/components/tabs` (test cũ giữ nguyên) | PASS |

### File test sửa / tạo mới
- `frontend/src/test/components/tabs/TabScroller.dragEnd.test.tsx` (mới). Không sửa test cũ, helper.

### Không test được
- Trackpad, quán tính cuộn, sự kiện `scroll` bất đồng bộ và việc kẹp `scrollLeft` của WebView2: jsdom không có layout; verifier đo trong app.
