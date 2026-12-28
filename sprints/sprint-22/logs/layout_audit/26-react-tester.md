# react-tester — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 7 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/25-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
Lỗi cho react-frontend (`frontend/src/components/tabs/TabScroller.tsx`, `SortableTabRow.tsx`):
1. Kéo một tab chưa chọn đang cách mép trái 0..31px rồi thả tại chỗ: tab được chọn nhưng mất chân trái. Mong đợi 32 < gap <= 40; thực tế gap = d (0 / 8 / 16 / 31). Không có `scroll`/resize nào nên `settle` (dòng 198-207) không được hẹn lại. Test: `src/test/components/tabs/TabScroller.drag.test.tsx`, "shows the foot of the tab picked up N px from the edge" (4 FAIL).
2. Esc khi đang kéo sau khi dải đã cuộn, tab còn trượt về chỗ cũ: chân không được chỉnh. Mong đợi sau khi trượt xong 32 < gap <= 40; thực tế gap = d (0 / 8 / 16 / 32). `settle` đo giữa lúc trượt (thấy gap lớn) rồi không hẹn lại. Test: cùng file, "shows the foot once the tab has slid back to N px from the edge" (4 FAIL).

Lưu ý khi sửa (giới hạn của mô phỏng trong test):
- Sau khi thả hoặc Esc, test không phát `scroll`/ResizeObserver nào: phải tự hẹn đo lại khi kéo xong. `scrollIntoView` giả đổi `scrollLeft` đồng bộ nhưng không phát `scroll`.
- Ca Esc: trượt 200px về 0, tuyến tính, 200ms kể từ Esc; hộp của tab (`getBoundingClientRect`) và `style.transform` của khung bọc đổi theo, hết trượt phát `transitionend` (`propertyName: 'transform'`) trên khung bọc. Cách sửa dựa trên hẹn trễ, đo đến khi đứng yên, đọc transform hoặc `transitionend` đều được mô phỏng; `offsetLeft` và `getAnimations()` thì không.

## Kết quả
- Chế độ: Sprint viết trước (vòng sửa 7), task F2 / RG-F2-01.
- vitest `src/test/components/tabs`: FAIL đúng mong đợi, 8 fail (đều là test mới, fail ở assert gap) / 288 pass (296).
- Kiểm kỳ vọng đạt được: chạy một bản sao tạm của file test có thêm một lần `scroll` 250ms sau thao tác kết thúc (giả lập đo lại sau khi trượt): 13/13 PASS; đã xoá bản sao.
- Console: SẠCH. `tsc --noEmit`: PASS. `biome check --write` file test: không phải sửa.
- Không chạy `s3b-check verify`, không đo coverage (bước viết trước).

### Test viết trước
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| TabScroller.drag.test.tsx: shows the foot of the tab picked up 0 / 8 / 16 / 31 px | ND2 | FAIL mới (4) |
| TabScroller.drag.test.tsx: shows the foot once the tab has slid back to 0 / 8 / 16 / 32 px | ND2 | FAIL mới (4) |

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F2-01 | toàn bộ `src/test/components/tabs` (test cũ giữ nguyên, gồm 5 ca kéo/tạm dừng/thả/Esc cũ) | PASS |

### File test sửa / tạo mới
- `frontend/src/test/components/tabs/TabScroller.drag.test.tsx`: chỉ thêm hai `describe` và hàm `slideBack` ở cuối; không đổi dòng cũ, không đổi helper.
- Mục "Lỗi cho react-tester" của log 25 về 2 dòng `TabScroller.test.tsx`: plan đã bổ sung ngoại lệ, không cần sửa.
