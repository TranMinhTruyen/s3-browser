# react-frontend — SP-22/layout_audit — B1, INFO-1 — vòng 14 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: logs/layout_audit/48-verifier.md, logs/layout_audit/49-code-reviewer-recheck.md, logs/layout_audit/50-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý

không có

## Thiết kế
- B1: `BucketItem` (sửa 1 thuộc tính), `<Text span inherit fw={500}>`. Không đổi vào/ra, không đổi `TruncatedText`.
  Vì sao: prop sẵn có của Mantine, đúng phương án của log 49. Ước lượng: 1 dòng.
- INFO-1: `DRAG_PICTURE_STYLE: CSSProperties` (thêm, cạnh `DRAG_SHIELD_STYLE`), `pointerEvents: 'none'` trên khung `data-tab-drag-picture`. Ảnh kéo chỉ để nhìn nên `wheel`, `pointerdown` tới thẳng phần tử bên dưới.
  Vì sao: sửa ở nguồn, đơn giản hơn việc tự cuộn theo `deltaX` trong `TabScroller`. Ước lượng: +3 dòng, không thêm hàm.

## Kết quả

### Theo mã lỗi
- B1: đã sửa (`frontend/src/pages/s3/bucket/BucketItem.tsx`).
- INFO-1: đã sửa (`frontend/src/components/tabs/SortableTabRow.tsx`). Nguyên nhân gốc theo log 50: ảnh kéo là portal trong cây React của `TabScroller`, nằm ngoài DOM của dải, nên `wheel` gọi `markTouched` mà dải không cuộn gốc.
- INFO-2, Q2, C2: không làm (theo yêu cầu).

### Hành vi đổi đi kèm INFO-1
- Trong 150ms ảnh kéo bay về, nhấn chuột vào vùng ảnh nay rơi vào tab bên dưới (trước bị ảnh nhận; hết chú thích a của log 48).
- Đang kéo: sự kiện chuột rơi vào lớp chắn (cursor vẫn `grabbing`) thay vì ảnh kéo; cả hai đều ngoài dải, lăn dọc vẫn cuộn (ca đối chứng PASS). Kéo sắp xếp tính theo toạ độ, không đổi.
- Lăn ngang **khi đang kéo** vẫn như trước (không sửa, ngoài phạm vi; ghi chú ở log 50).

### Kiểm tra
- Test viết trước: 2 file, 228/228 PASS (gồm 7 ca đang FAIL). Hai file test không đổi sau khi sửa code.
- `vitest related`: PASS, 26 file, 624 test. `test/components/tabs` + `test/pages/s3`: 96 file, 2348 test PASS; không thấy warning/stderr.
- Coverage `SortableTabRow.tsx`, `BucketItem.tsx`: 100% statements, branches, functions, lines.
- `tsc --noEmit`: 0 lỗi. `biome check --write` 2 file: không có sửa thêm.
- Đã rà lại: 2/2 file đã đổi (diff), lỗi tự tìm thấy: không có. `chromeTab.module.css` không có luật `:hover` trên `.picture`.
- Cỡ giao diện: chưa xem tay. `inherit` không đổi cỡ trong hàng (cha cỡ md).
- Trình duyệt thật: chưa đo; jsdom chỉ giả lập "chuột xuyên qua", `verifier` cần đo lại lăn ngang sau Esc/thả trong cửa sổ ERD.

### s3b-check verify (`--only fe --skip-tests --base 325b3f34`): tool kết luận CÓ FAIL

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| Test cũ không bị sửa | CẢNH BÁO | `TabFrame.endGap.test.tsx` 5 dòng, `TabScroller.test.tsx` 2 dòng (đúng plan); `BucketItem.test.tsx` 1 dòng (dòng import, không có ở log 48, do tester đổi; không do agent này) |
| File FE đổi có test | PASS | |
| Không console.* | PASS | |
| tsc, oxlint, knip | PASS | |
| biome | FAIL | chỉ format `frontend/tsconfig.json` (file được yêu cầu không đụng) |

### Function/hook/store action đã sửa
- `SortableTabRow` (chỉ JSX của portal), `BucketItem` (chỉ JSX dòng ngày tạo). Không đổi hook hay store action.

### File đã sửa
- `frontend/src/components/tabs/SortableTabRow.tsx`
- `frontend/src/pages/s3/bucket/BucketItem.tsx`

### Log đã đọc
- 48-verifier.md, 49-code-reviewer-recheck.md, 50-react-tester.md
