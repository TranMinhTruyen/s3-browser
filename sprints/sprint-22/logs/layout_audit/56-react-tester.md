# react-tester — SP-22/layout_audit — B2, T1 (viết trước, vòng sửa) — vòng 16 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: logs/layout_audit/55-code-reviewer-recheck.md, 54-verifier.md
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho react-frontend
- B2 [TabScroller.tsx:357](../../../../frontend/src/components/tabs/TabScroller.tsx#L357) (`data-more` lấy từ `!state.atEnd`, `atEnd` tính ở dòng 194). Kịch bản: dải tràn, tab đang chọn cách mép trái 2/8/16px khi cuộn hết, tới cuối bằng con lăn, nút ">" hoặc cuộn ngang. Mong đợi: ">" khoá, còn khuất hơn 1px thì vùng nhìn vẫn có `data-more`. Thực tế: ">" khoá, `data-more` mất. Test: `TabScroller.test.tsx`, `still marks hidden tabs on the right when $by locks the right arrow short of the end (selected tab $atEnd px in)` (9 case).

### Ghi nhận cho orchestrator
- Trong lúc tôi chạy test (khoảng 10:35-10:42), `frontend/node_modules` bị xoá và cài lại ít nhất hai lần bởi tiến trình khác (`package.json` đang đổi i18next, react-i18next, knip). Một lượt cả bộ trong khoảng đó lỗi hàng loạt "Cannot find module"; lượt chạy lại sau khi ổn định không còn lỗi này.
- Sau khi cài lại, `tsc --noEmit` không còn lỗi và `SqlEditor.keys.test.tsx` đã PASS (bản `@codemirror/view` lồng không còn lúc kiểm).

## Kết quả

### Test viết trước
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| TabScroller / `still marks hidden tabs on the right when $by locks the right arrow short of the end ...` (9 case) | B2 | FAIL mới |
| dragCorner / `has a square corner while tab $id is held at the start` (x3, thêm assert `animation` là `none`, và `chrome-corner` trước khi kéo) | T1 | PASS (code đã có `animation: none`; canh khi sửa) |

- Cả bộ `vitest run`: 282 file, 6754 test, 10 FAIL: 9 case B2 và 1 case `endGap` (race nói dưới, đã sửa sau lượt này). Sau khi sửa, `TabFrame.endGap.test.tsx` chạy 8 lần liên tiếp đều 21/21; không chạy lại cả bộ.
- Console của 4 file đã đổi: không có warning, error hay unhandled.
- tsc: sạch. Biome 4 file test: không lỗi (chỉ thông báo lệch phiên bản schema của `biome.json`).
- Không chạy coverage, `s3b-check verify` (chế độ viết trước).

### endGap: nguyên nhân chập chờn
- `overflow()` phát `scroll`, `TabScroller` hẹn `settle` sau 150ms; jsdom cho mọi rect bằng 0 nên nó tưởng tab đang chọn sát mép và cuộn lại. Máy chậm thì rAF ghi `scrollLeft`: ghi vào thuộc tính chỉ đọc (lỗi ở 54-verifier), hoặc khi đã `writable` thì đè vị trí test đặt (nút ">" không khoá).
- Sửa: `overflow()` đặt rect tab đang chọn cách mép trái 200px nên không còn lượt cuộn nào; `putAtEnd()` khai `writable: true`. Đã chèn tạm trễ 300ms để ép race: PASS 21/21, rồi bỏ.
- Assert của các case giữ nguyên.

### BucketItem.test.tsx
- Dòng import `@testing-library/react` đã trả về nguyên văn. Không thêm dòng import `within` riêng được: biome `organizeImports` báo lỗi khi hai dòng cùng module, làm `verify` FAIL. Thay bằng `screen.getAllByText('Create date:').find(el => tooltip.contains(el))` trong case mới của branch.

### File test sửa
- `frontend/src/test/components/tabs/TabScroller.test.tsx`
- `frontend/src/test/components/tabs/TabFrame.dragCorner.test.tsx`
- `frontend/src/test/components/tabs/TabFrame.endGap.test.tsx`
- `frontend/src/test/pages/s3/bucket/BucketItem.test.tsx`
