# react-tester — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 11 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/41-react-frontend.md ("Test cần tester xem")
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho react-frontend (`frontend/src/components/tabs/TabScroller.tsx:217-225` `markTouched`, `:269-274` `schedule`)
- PRESS-SAU-CUON-DU-MUON: thả/Esc, phần cuộn dư tới ở 400ms (sau lượt đầu) làm tab đang chọn mất chân trái (cách mép 0 hoặc 20px); người dùng nhấn giữ một tab ở 600ms; sau đó có `transitionend`, `scroll` không xê dịch hoặc hàng tab đo lại.
  - Mong đợi: dải đứng yên dưới con trỏ.
  - Thực tế: dải chạy từ 416 (hoặc 396) sang 383, tức dịch 33px (hoặc 13px).
  - Nguyên nhân theo code: `markTouched` sau lượt đầu đặt `dropRef = null`, `schedule` mất điều kiện "dải chưa xê dịch thì không hẹn `settle`".
  - Test: `dragEnd`, `keeps the strip still when pressed after a late leftover step and ...` (0px, 20px; 3 sự kiện; thả và Esc) = 12 FAIL. Ca -78px PASS.
  - Mức độ (suy luận, chưa đo trong app): hẹp, cần máy chậm (cuộn dư sau 300ms) và một sự kiện không xê dịch trong lúc đang nhấn.
  - Lưu ý khi sửa: test `closing a tab on the left ... 600 ms later` phải vẫn PASS (đóng tab sau lượt đầu vẫn được chỉnh chân).

## Kết quả
- Chế độ: Sprint bổ sung (vòng 11), task F2 / RG-F2-01.
- vitest `src/test/components/tabs`: 488 PASS / 12 FAIL (500); 12 FAIL đều là test mới nêu trên. Console: không thấy warning. `tsc --noEmit` PASS; biome không sửa gì.
- Không chạy `s3b-check verify`, không đo coverage (chỉ đổi file test; còn FAIL chờ react-frontend).

### Test viết thêm / sửa (`frontend/src/test/components/tabs/TabScroller.dragEnd.test.tsx`)
| Nhóm | Kết quả |
|---|---|
| 6 ca `stays where a scroll without a wheel event left it`: thêm `pointerDown` (cảm ứng) trên vùng cuộn, giữ nguyên kỳ vọng | PASS |
| `brings the selected tab back after a late leftover step` (cuộn dư 310/400/600/900ms; 8 ca x thả/Esc) | PASS |
| `the user takes over between 300 and 1000 ms` (wheel ngang, cảm ứng, nút giữa, phím ở 350/650/950ms; hai mũi tên, wheel dọc ở 650ms; cuộn liên tục qua mốc 1000ms) | PASS |
| `focus moving into the strip from outside` (50/250/400/900ms) | PASS |
| `keeps the strip still when pressed after a late leftover step` (9 ca x thả/Esc) | 12 FAIL / 6 PASS |

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F2-01 | toàn bộ `src/test/components/tabs` (assert cũ giữ nguyên) | PASS |

### Không test được
- Thời điểm thật trình duyệt áp phần cuộn dư và tự cuộn khi focus: jsdom không có layout, test mô phỏng bằng gán `scrollLeft`.
