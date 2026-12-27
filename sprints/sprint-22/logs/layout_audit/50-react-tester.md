# react-tester — SP-22/layout_audit — B1, INFO-1 (viết trước, vòng sửa) — vòng 13 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: logs/layout_audit/48-verifier.md, logs/layout_audit/49-code-reviewer-recheck.md
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho react-frontend

**B1** — [BucketItem.tsx:111](frontend/src/pages/s3/bucket/BucketItem.tsx#L111)
- Kịch bản: dòng ngày tạo bị cắt, rê chuột vào.
- Mong đợi: trong tooltip, nhãn "Create date:" cùng cỡ chữ với phần ngày (có `data-inherit`), vẫn đậm 500.
- Thực tế: nhãn không có `data-inherit` nên lấy cỡ md, phần ngày cỡ sm.
- Test: `BucketItem.test.tsx` > `writes the bold label in the same font size as the date inside the tooltip`.
- Cách sửa theo log 49: `<Text span inherit fw={500}>`.

**INFO-1** — [SortableTabRow.tsx:282](frontend/src/components/tabs/SortableTabRow.tsx#L282)
- Kịch bản: thả tab hoặc Esc, trong lúc ảnh kéo còn bay về (150ms) lăn ngang khi con trỏ nằm trên ảnh.
- Mong đợi: dải cuộn ngang tới chỗ người dùng lăn và ở nguyên đó (ND2).
- Thực tế: dải đứng ở 382 (mong 632 hoặc 0). Tái hiện cả khi thả lẫn Esc, ở 0 / 20 / 50ms: 6 ca FAIL.
- Test: `TabScroller.dragEnd.test.tsx` > `the wheel over the drag picture flying back after ...` > `scrolls the strip sideways and leaves it there`.
- Nguyên nhân (đã kiểm bằng test tạm, đã xoá): sau Esc, tab đang chọn khuất ở -20px, bắn `wheel` `deltaX` không làm dải xê dịch. Bắn vào ảnh kéo thì sau 2 giây tab vẫn ở -20 (FAIL); bắn vào `document.body` thì tab được đưa về (PASS). Đúng như suy luận của log 48: sự kiện qua portal tới `onWheel` của vùng cuộn, gọi `markTouched`; còn cuộn ngang gốc không xảy ra vì ảnh kéo nằm ngoài DOM của dải.
- Hướng sửa (đề xuất, chưa sửa thử trong code thật): `pointerEvents: 'none'` trên khung `data-tab-drag-picture`, để `wheel` tới thẳng tab bên dưới. Khi giả lập "chuột xuyên qua" trong helper của test, cả 9 ca mới của nhóm ảnh kéo đều PASS. Nên đặt bằng `style` inline (test chắc chắn đọc được; chưa kiểm với CSS module).
- Cách khác test cũng chấp nhận: code tự cuộn theo `deltaX` khi sự kiện tới từ ngoài DOM của dải. Không chọn cách bỏ qua mọi sự kiện từ portal: lăn dọc trên ảnh kéo / lớp chắn đang cuộn được dải, có 3 ca đối chứng giữ hành vi này.

## Kết quả

### Test viết trước
| File / tên test | Mã | Trên code hiện tại (PASS cũ / FAIL mới) |
|---|---|---|
| `BucketItem.test.tsx` / writes the bold label in the same font size as the date inside the tooltip | B1 | FAIL mới |
| `TabScroller.dragEnd.test.tsx` / scrolls the strip sideways and leaves it there (thả, Esc x 0, 20, 50ms) | INFO-1 | FAIL mới (6 ca) |
| `TabScroller.dragEnd.test.tsx` / still scrolls the strip with a vertical wheel (thả, Esc) | INFO-1, hồi quy | PASS cũ (2 ca) |
| `TabScroller.dragEnd.test.tsx` / still scrolls the strip with a vertical wheel over the drag picture while a tab is dragged | INFO-1, hồi quy | PASS cũ |

- vitest hẹp (`test/components/tabs/` và `BucketItem.test.tsx`): 541 PASS, 7 FAIL (đúng 7 ca mới). `tsc --noEmit` exit 0; `biome check` hai file test không lỗi.
- Console: SẠCH.
- Không chạy kiểm đầy đủ, không đo coverage (pha viết trước).

### Giới hạn của test INFO-1
- jsdom không xác định phần tử dưới con trỏ, không tự cuộn, không có Web Animations. Test giả lập: `Element.animate` và `transform` dạng `matrix` để ảnh kéo còn bay về; sự kiện tới ảnh kéo trừ khi ảnh để chuột xuyên qua (`pointer-events: none`); chỉ sự kiện trong dải mới cuộn ngang gốc. `verifier` cần đo lại trong trình duyệt thật.

### File test sửa
- `frontend/src/test/components/tabs/TabScroller.dragEnd.test.tsx`
- `frontend/src/test/pages/s3/bucket/BucketItem.test.tsx`

### Ghi chú ngoài phạm vi (suy luận, chưa kiểm trong trình duyệt, không có test)
- Đang kéo (chưa thả), lăn ngang rơi vào lớp chắn hoặc ảnh kéo, cả hai nằm ngoài dải, nên có thể dải cũng không cuộn. Ca cũ `when the user had only scrolled with the trackpad during the drag` bắn thẳng vào dải nên không phát hiện được.
- Chú thích a của log 48 (`pointerdown` rơi vào ảnh kéo đang bay về) sẽ hết nếu sửa bằng `pointer-events: none`.
