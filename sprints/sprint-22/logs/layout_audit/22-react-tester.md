# react-tester — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 6 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/21-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
Lỗi cho react-frontend (`frontend/src/components/tabs/TabScroller.tsx`):
1. Cuối dải, tab chọn cách mép đúng 32px thì mất chân trái. Mong đợi gap > 32 (và <= 40) sau con lăn dọc, ngang, mũi tên phải; thực tế gap = 32. Dòng 166 `toEndRef.current = left >= max - EPS` coi đích `max - 1` của `keepFoot` là "tới cuối", dòng 137 kéo về `max`. Tab cuối được phép khuất. Test: `src/test/components/tabs/TabScroller.test.tsx`, "shows the foot after ... reaches the end with the selected tab 32 px in" (3 FAIL).
2. Giữ kéo tab rồi tạm dừng thì dải tự cuộn. Mong đợi `scrollLeft` đứng yên; thực tế bị dời về 383 (đang ở 416 / 408 / 384). `settle` chạy `keepFoot` trong lúc kéo. Test: `src/test/components/tabs/TabScroller.drag.test.tsx`, "does not scroll by itself while the tab is held 0 / 8 / 32 px from the edge" (3 FAIL).
   - Lưu ý khi sửa: sau khi thả hoặc Escape, chân tab vẫn phải được chỉnh lại (2 test guard đang PASS, phải giữ PASS). Thả/Escape không tự phát `scroll` hay ResizeObserver, nên nếu chỉ bỏ qua `settle` khi đang kéo thì phải chạy lại nó khi kết thúc kéo.

## Kết quả
- Chế độ: Sprint viết trước (vòng sửa 6), task F2 / RG-F2-01.
- vitest `src/test/components/tabs`: FAIL đúng mong đợi, 6 fail (đều là test mới, fail ở assert) / 282 pass (288).
- Console: SẠCH. `tsc --noEmit`: PASS. `biome check --write`: đã chạy trên file test đổi.
- Không chạy `s3b-check verify` (bước viết trước).

### Test viết trước
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| TabScroller.test.tsx: wheel / right arrow / sideways scroll, tab chọn vào 32px (thêm `32` vào bảng `[2, 8, 15]`) | ND2 | FAIL mới (3) |
| TabScroller.drag.test.tsx: held 0 / 8 / 32px | ND2 | FAIL mới (3) |
| TabScroller.drag.test.tsx: shows the foot again after the drop / Escape | RG-F2-01 | PASS (guard) |
| TabScroller.test.tsx: resize viewport -> scrollIntoView 1 lần, resize tab row -> 0 lần | coverage dòng 214 | PASS |

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F2-01 | toàn bộ `src/test/components/tabs` (test cũ giữ nguyên assert) | PASS |

### Coverage
| File | Branches (C1) | Lines | Đạt >= 95% |
|---|---|---|---|
| TabScroller.tsx (cả file) | 97.7% | 100% | Đạt |

Nhánh còn thiếu (chạy `src/test/components/tabs`): `if (!el) return;` ở dòng 163 (không thuộc dòng đã đổi theo diff, chỉ tới được sau unmount) và dòng 191 (thuộc dòng đổi nhưng không tới được: ref luôn có khi effect chạy). Với một nhánh thiếu trên dòng đổi, tỉ lệ dự kiến 33/34 (97.1%); chưa đo lại bằng `s3b-check`.

### File test sửa / tạo mới
- `frontend/src/test/components/tabs/TabScroller.drag.test.tsx` (mới).
- `frontend/src/test/_helpers/tabStripLayout.tsx` (mới): tách harness layout giả từ closeTab test để dùng chung.
- `frontend/src/test/components/tabs/TabScroller.closeTab.test.tsx` (file của vòng 5, chuyển sang helper, giữ nguyên assert).
- `frontend/src/test/components/tabs/TabScroller.test.tsx` (thêm case 32px và case resize; `FakeResizeObserver` nhận `entries`).
