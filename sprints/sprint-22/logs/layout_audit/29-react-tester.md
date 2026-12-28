# react-tester — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 8 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/28-verifier.md (ghi nhận 2)
- Tiếp tục từ: không có

## Cần xử lý
Lỗi cho react-frontend (`frontend/src/components/tabs/TabScroller.tsx`):
1. Thả tab khi dải đang tự cuộn sang trái mà chỗ rơi vào khuất một phần bên trái: dải đứng yên, tab đang chọn bị cắt. `keepFoot` (dòng 100-110) chỉ chỉnh khi `gap >= 0`; kéo đổi chỗ không đổi `activeTab`/số tab nên effect `scrollIntoView` của `SortableTabRow` (dòng 242-247) cũng không chạy.
   - Vị trí 1, lúc thả khuất 30 / 20 / 10px: mong đợi `32 < gap <= 40`; thực tế `gap` = -30 / -20 / -10.
   - Vị trí 0 (tab đầu), lúc thả khuất 14px: mong đợi `scrollLeft = 0` (gap 16); thực tế `scrollLeft = 29.75`.
   - Test: `frontend/src/test/components/tabs/TabScroller.autoscroll.test.tsx` (4 FAIL; 1 ca đối chứng PASS: chỗ rơi vào hiện trọn thì dải không dịch).

Lưu ý khi sửa:
- Chỉ chỉnh ở lúc kết thúc kéo. Đừng cho `settle` kéo dải về tab đã khuất sau mọi lần cuộn: test cũ `TabScroller.test.tsx:932` ("does not pull the selected tab back once it is scrolled past") giữ hành vi đó.
- Sau khi thả, test không phát thêm `scroll`/ResizeObserver nào. `scrollIntoView` giả đổi `scrollLeft` đồng bộ (kiểu `nearest`, chừa 34px).

Ghi nhận cho orchestrator (không viết test, ngoài kỳ vọng được giao "sau khi thả"): ghi nhận 3 của log 28 (Esc sau autoscroll, tab đang chọn nằm ngoài vùng nhìn bên phải) chưa có test.

## Kết quả
- Chế độ: Sprint viết trước (vòng sửa 8), task F2 / RG-F2-01. Tái hiện được bằng vitest.
- vitest `src/test/components/tabs`: FAIL đúng mong đợi, 4 fail (đều là test mới, fail ở assert vị trí) / 297 pass (301).
- Kiểm kỳ vọng đạt được: bản sao tạm của file test gọi `scrollIntoView` trên tab đang chọn ngay sau khi thả: 5/5 PASS; đã xoá bản sao.
- Console: SẠCH. `tsc --noEmit`: PASS. `biome check`: không phải sửa.
- Không chạy `s3b-check verify`, không đo coverage (bước viết trước).
- Giới hạn mô phỏng: jsdom không có `scrollBy` và layout, test tự cấp `scrollBy` (đổi `scrollLeft`, phát `scroll`) và hộp của ảnh kéo; autoscroll là của dnd-kit thật. Tab giả rộng 100px nên chỉ khuất được tối đa 34px (app đo -27..-52px với tab rộng hơn). Chưa mô phỏng WebView thật; verifier đo lại 2 ca `ms=200/300 pause=false`.

### Test viết trước
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| TabScroller.autoscroll.test.tsx: shows the whole selected tab and its foot when it lands 30 / 20 / 10 px past the left edge | ND2 | FAIL mới (3) |
| TabScroller.autoscroll.test.tsx: goes back to the start of the strip when the tab lands first and partly hidden | ND2 | FAIL mới |
| TabScroller.autoscroll.test.tsx: does not move the strip when the tab lands whole | ND2 (đối chứng) | PASS |

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F2-01 | toàn bộ `src/test/components/tabs` (test cũ giữ nguyên) | PASS |

### File test sửa / tạo mới
- `frontend/src/test/components/tabs/TabScroller.autoscroll.test.tsx` (mới).
- `frontend/src/test/_helpers/tabStripLayout.tsx` (helper của branch): chỉ `export useStore` và sửa kiểu `moveTab` cho đúng chữ ký; hành vi mặc định không đổi.
