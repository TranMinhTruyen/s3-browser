# react-frontend — SP-22/mongo_documents — F14, F15 — vòng 1 — 2026-12-24

- Trạng thái: DỪNG: code F14, F15 đã xong; còn 1 test cũ đỏ (RF-090-01, chờ planner) và 1 lỗi oxlint trong file test (RF-090-02, chờ react-tester).
- Phản hồi log: `087-react-tester.md`, `089-react-tester.md`
- Tiếp tục từ: không có

## Cần xử lý

- **RF-090-01** | planner (rồi react-tester) | **Báo cho planner**, F14 bước 2.
  - Plan ghi: `style` của `TabDragPreview` "chỉ còn các khoá của `STRIP_STYLE` (`tabConst.ts`) và `cursor: 'grabbing'`". Code làm đúng: `style={{ ...STRIP_STYLE, cursor: 'grabbing' }}`.
  - Thực tế: test cũ F12 `frontend/src/test/components/tabs/TabFrame.test.tsx:291-317` đỏ ("is the only production file that builds the strip (SortableTabRow, chrome.strip, chrome.root, STRIP_STYLE)") vì nó đòi chỉ `TabFrame.tsx` dùng `STRIP_STYLE`. Test này không có trong "Test cũ được phép sửa".
  - Đã thử: không thử cách né test.
  - Lựa chọn:
    1. (Recommended) Thêm ca này vào "Test cũ được phép sửa": người dùng `STRIP_STYLE` là `TabDragPreview.tsx` và `TabFrame.tsx`; react-tester sửa; code giữ nguyên.
    2. Viết thẳng hai khoá `--chrome-join`, `--chrome-spill-start` trong `TabDragPreview.tsx`: test F12 xanh không cần sửa, nhưng giá trị bị chép hai nơi.
    3. Thêm hằng style cho ảnh kéo trong `tabConst.ts`: test F12 xanh, một nguồn giá trị, nhưng phải mở thêm file ngoài bốn file của F14.
- **RF-090-02** | react-tester | oxlint FAIL ở `frontend/src/test/components/tabs/SortableTabRow.test.tsx:34:7`: `react(immutability): This value cannot be modified` (`previewRenders.count += 1` trong thân component mock). Làm `s3b-check verify` FAIL.

**Test cũ cần cập nhật theo plan**: `TabFrame.test.tsx`, ca F12 nêu ở RF-090-01: "chỉ `TabFrame.tsx` dùng `STRIP_STYLE`" → "`TabFrame.tsx` và `TabDragPreview.tsx`" (F14 bước 2).

## Thiết kế

- F14: hook `useStripEnds(scrollerRef, getTabIds)` trong `SortableTabRow.tsx` trả `overlayRef`, `modifiers`, `startAt(id)`, `markPlace(id)`, `onDragMove`; `SortableTabRow` thêm prop `onChangeTab`; `TabDragPreview` dùng `chrome.tab` + `chrome.picture` + `data-active`. Vì sao: viết hết trong component sẽ vượt 150 dòng; chỉ dùng ref và DOM, không state.
- F15: `pickSlot(args, current): id` và `measureTab(node)` là hàm ngoài component, hằng `DROP_ANIMATION`, `MEASURING`. Vào, ra, nhánh theo F15 bước 1–3. Vì sao: hàm ngoài component giữ tham chiếu ổn định, dùng `getClientRect` sẵn có của dnd-kit.

## Kết quả

- Đã làm: F14, F15 (gồm RT-087-02: hai chỗ cùng phủ đúng một nửa thì chọn chỗ khác chỗ đang giữ).
- File đã sửa (trong `frontend/src/components/tabs/`): `SortableTabRow.tsx`, `TabDragPreview.tsx`, `TabFrame.tsx` (truyền `onChangeTab`), `chromeTab.module.css`. Không đổi locale.
- Test viết trước: 287/288 PASS (15 file). `vitest related`: 285/286, FAIL (chỉ RF-090-01). Cả bộ `vitest run`: 6280/6281 (chỉ RF-090-01).
- Coverage: `SortableTabRow.tsx` dòng 100%, nhánh 98.03%; `TabDragPreview.tsx`, `TabFrame.tsx` 100%.
- Dòng chưa có test: `SortableTabRow.tsx:213` nhánh `?? ''` (huỷ kéo khi chưa có tab đang kéo).
- Đã rà lại: 4/4 file đã đổi; lỗi tự tìm thấy: không có. `modifiers`, `measuring`, `dropAnimation`, `collisionDetection` ổn định tham chiếu; `onDragMove` không `setState`; `SortableTab.tsx`, `TabScroller.tsx`, store không đổi; không còn `OVERLAY_MODIFIERS`.
- Function/hook đã sửa (cho react-tester): `measureTab`, `pickSlot`, `useStripEnds` (`markEnds`, `markPlace`, `startAt`, `clampToStrip`, `onDragMove`); `SortableTabRow` (`collisionDetection`, `onDragStartTab`, `onDragCancelTab`, `onDragEndTab`, effect cuộn, prop `onChangeTab`); `TabDragPreview`; `TabFrame`.
- `s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: CÓ FAIL.

| Kiểm tra | Kết quả |
|---|---|
| Test cũ không bị sửa | CẢNH BÁO (file test do tester sửa; có cả thay đổi của các vòng trước) |
| i18n 7 ngôn ngữ | PASS |
| File FE đổi có test | PASS |
| Không `console.*` production | PASS |
| tsc | PASS |
| oxlint | FAIL (RF-090-02) |
| biome | PASS |
| knip | PASS |

- Cỡ giao diện: chưa xem tay (nhỏ, vừa, lớn). Kích thước dùng token `rem`; px mới chỉ là viền, bù 1px.
- Log đã đọc: `087-react-tester.md`, `089-react-tester.md`.
