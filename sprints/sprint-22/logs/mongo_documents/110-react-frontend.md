# react-frontend — SP-22/mongo_documents — UI-17, UI-18 — vòng 1 — 2026-12-24

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/108-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý

- T1 (medium, `react-tester`) 5 test F14 còn assert hành vi cũ, người dùng đã đổi: xem "Test cũ cần cập nhật theo plan".
- Báo cho planner: UI-17, UI-18 chưa có trong plan; `plan/history.md` (RG-F13-01, VF-MGD-15) còn ghi "tab cuối thẳng phải", "một tab thì thẳng hai bên".

## Thiết kế

- UI-17: bỏ quy tắc cắt chân phải của tab cuối (`SortableTab.module.css`) và của ảnh kéo/`[data-at-end]` (`chromeTab.module.css`); `useStripEnds`: `markStart(atStart)` thay `markEnds(atStart, atEnd)`, bỏ thuộc tính `data-at-end` (hết nơi dùng).
  Vì sao: chỉ xoá, không thêm cơ chế; đầu trái giữ nguyên. Ước lượng: ít dòng hơn trước, không thêm hàm.
- UI-18: khung cuộn `margin-inline: -foot -tab-gap` ở cả hai trạng thái (bỏ `margin-right: 0` của `[data-overflow]`), khoảng tab cuối tới nút đúng bằng một chân (15/16/18px).
  Vì sao: chỉ đổi lề, giữ đệm hàng tab nên cách tính cuộn, `view-timeline-inset` và `clip-path` không đổi; không tràn khung cắt trước mép 1px, đúng đầu chân.

## Kết quả

- Task đã làm: UI-17 (tab cuối có chân phải giống chân trái, gồm cả tab đang kéo tới cuối; tab đầu vẫn thẳng trái), UI-18 (thu khoảng tới nút cuộn "<" và nút +, chân không bị cắt, không chạy dưới nút). Không có task bỏ dở.
- File đã sửa (locale: không):
  - `frontend/src/components/tabs/SortableTabRow.tsx`
  - `frontend/src/components/tabs/SortableTab.module.css`
  - `frontend/src/components/tabs/chromeTab.module.css`
- Function đã sửa: `useStripEnds` trong `SortableTabRow.tsx` (`markStart` thay `markEnds`, `markPlace`, `onDragMove`).
- Test viết trước: mọi test UI-17/UI-18 của log 108 PASS. Toàn bộ vitest 6314/6319; `vitest related` 296/301; 5 test còn lại FAIL đúng là 5 test cũ dưới đây. Không thấy `Warning:`/`act(`/stderr.
- Coverage `SortableTabRow.tsx`: lines 100%, branch 98.03% (50/51).
- Đã rà lại: 3/3 file đã đổi; không tìm thấy lỗi.
- Dòng chưa có test: `SortableTabRow.tsx:205`, nhánh `?? ''` (huỷ kéo khi chưa bắt đầu kéo).
- Test cũ cần cập nhật theo plan (quyết định của người dùng: tab đang kéo tới cuối có chân phải):
  - `frontend/src/test/components/tabs/TabDragPreview.test.tsx` "inside a wrapper with data-at-end only the foot on that side is cut off": cũ cắt chân phải, mới `data-at-end` không cắt gì (hoặc bỏ dòng này).
  - `frontend/src/test/components/tabs/SortableTabRow.test.tsx` 4 test khối "SP-22 F14" ("when the drag of tab c starts", "when the picture is at left 485 while dragging", "marks the end the tab is dropped on", "marks the place of the tab itself when it is dropped outside"): cũ đặt `data-at-end`, mới chỉ còn đặt `data-at-start` (tab cuối: `[]`).
- Đổi nhìn thấy được cần biết: khi dải tràn, tab khuất một phần bên phải giờ bị cắt thẳng ngay mép trái nút "<" (trước cách nút một khe tab).
- Cỡ giao diện: chưa xem tay; 15/16/18px mới kiểm bằng test, phần nhìn chờ e2e VF-MGD-15/16.
- `s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT.

| Kiểm tra | Kết quả |
|---|---|
| FFI, Go | BỎ QUA (không đổi Rust, Go) |
| Test cũ không bị sửa (đối chiếu plan) | CẢNH BÁO (file test do tester sửa ở các task trước của branch; lượt này không sửa test) |
| i18n 7 ngôn ngữ, File FE đổi có test, console.* | PASS |
| tsc, oxlint, biome, knip | PASS |

- Log đã đọc: 108-react-tester.md, 109-e2e-writer.md, 104-react-frontend.md.
