# react-tester — SP-22/mongo_documents — UI-10 (đỏ) — vòng 1 — 2026-12-23

- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-22/logs/mongo_documents/049-react-frontend.md`
- Tiếp tục từ: không có

## Cần xử lý

1. **Lỗi cho react-frontend** — UI-10 (a)–(d): 24 test đỏ bên dưới. Người dùng chọn gom ‹ › về bên phải, cạnh `+` (thay cho bảng hành vi (b) của log 049).

## Kết quả

### Test trông đợi (tên, thuộc tính)

- Không thêm prop, hàm export hay testid mới. `TabScroller({ ref, children })` giữ nguyên chữ ký; hai nơi dùng không cần đổi.
- Nút giữ `aria-label` hiện có (`Scroll left`, `Scroll right` qua `tooltip={t('tab.scrollLeft' | 'tab.scrollRight')}`), khoá bằng prop `disabled` của `ActionIcon`.
- Thứ tự DOM: vùng cuộn, rồi ‹, rồi ›, rồi nút `+` (TabStrip và ErdTabs). Không có nút nào đứng trước vùng cuộn.
- Tràn: luôn đủ hai nút, cùng một phần tử DOM khi cuộn từ đầu tới cuối; `disabled` theo đích đang cuộn tới. Hết tràn: không có nút.
- (a) `button.parentElement` của mỗi nút có inline style `display: 'flex'` và giữ `whileTap={{ scale: 0.9 }}` (test cũ); không có `exit`.
- (b) Bấm liên tiếp tính từ đích đang chạy, cả hai chiều.
- (c) `TabScroller` tự gọi `scrollIntoView({ block: 'nearest', inline: 'nearest' })` trên `[data-active]:not([data-exiting])` trong vùng cuộn, mỗi lần tràn chuyển `false` -> `true`, **sau khi** hai nút đã ở trong DOM; không gọi lại khi cuộn.
- (d) Bấm nút: thời lượng 300ms tính từ `performance.now()` lúc bấm, ease-in-out (frame 16ms đi < 5% quãng đường, 150ms đi 40–60%); ngay khung đạt 300ms `scrollLeft` bằng đích và không xin thêm rAF. Con lăn giữ `1 - exp(-dt / 90)`, `dt` không âm.

### Test đỏ

| File / tên test | Mã | Code hiện tại |
|---|---|---|
| `TabScroller.test.tsx` — 3 test cũ đã sửa: `at the start ... left arrow is disabled`, `at the end ... right arrow is disabled`, `keeps the same state ...` | UI-10 (b) | FAIL mới |
| `UI-10: arrows grouped after the viewport` (5 test: thứ tự, wrapper flex, cùng phần tử, disabled theo đích, không `data-exit`) | (a) (b) (c) | FAIL mới |
| `UI-10: repeated arrow clicks` — 2 lần ›, 2 lần ‹, › rồi ‹ | (b) | FAIL mới |
| `UI-10: scroll animation` — khung có timestamp cũ (nút, con lăn), khởi đầu êm, 300ms (200px, 600px) | (d) | FAIL mới |
| `UI-10: the active tab stays visible ...` — tràn lần đầu, không kéo về khi cuộn, tràn lần hai | (c) | FAIL mới |
| `TabScroller.consumers.test.tsx` (mới) — TabStrip: nút giữa tab và `+`, tab mới làm tràn, thu cửa sổ; ErdTabs: nút giữa tab và `+`, tràn lần đầu | (a)–(c) | FAIL mới |

Test giữ hành vi (PASS cũ, phải tiếp tục PASS): `clicking again half way never moves backwards ...`, `the wheel during an arrow scroll adds ...`, `the wheel keeps its own easing after an arrow scroll`, `a scroll heading to the end still reaches it when the content grows ...`, `does nothing when there is no active tab`.

### Test cũ được cập nhật

Ba test nêu ở log 049 (theo lựa chọn của người dùng: nút ở đầu/cuối có mặt và `disabled` thay vì vắng). Test cũ khác giữ nguyên assert. `setup()` thêm tuỳ chọn `active`, `exiting`.

### Đã chạy

- `vitest run src/test/components/tabs ErdTabs.test.tsx S3TabPageNoScroller.test.tsx`: 24 FAIL (đúng các test đỏ, lỗi assert / chưa có nút), 100 PASS, không có warning console.
- `tsc --noEmit` và `biome check` trên file test: sạch.
- Đối chiếu tính khả thi: chạy 2 file test với một bản `TabScroller` sửa thử tạm trong thư mục test: 64/64 PASS; đã xoá cả bản tạm và test tạm. Không sửa code production.

### Ngoài tầm vitest

- Độ lệch tâm thật của (a) và phần bù `scale 0.9` (`scroll-margin-inline` trong `SortableTab.module.css`) chỉ kiểm được trên trình duyệt: verifier kiểm tâm nút trùng tâm tab ở 3 cỡ, tab mới thêm hiện trọn, mép trái hàng tab không dịch.
- Ghi nhận, không có test: vùng cuộn bị hai nút chiếm chỗ nên khi nới cửa sổ, nút chỉ mất khi tab vừa cả phần còn lại (trễ bằng bề rộng hai nút). Code cũ cũng có hiện tượng này với một nút.

### File

- `frontend/src/test/components/tabs/TabScroller.test.tsx` (sửa)
- `frontend/src/test/components/tabs/TabScroller.consumers.test.tsx` (mới)
