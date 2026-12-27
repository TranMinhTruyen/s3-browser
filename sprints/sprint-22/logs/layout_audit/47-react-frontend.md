# react-frontend — SP-22/layout_audit — C1, Q1 (vòng sửa review) — vòng 1 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/45-code-reviewer.md, 46-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- Ngoài phạm vi, agent nhận: orchestrator. `s3b-check verify --only fe --skip-tests --base 325b3f34` có 1 FAIL ở `biome`, lỗi duy nhất là `frontend/tsconfig.json format`. File này được dặn không đụng nên tôi không sửa. 3 file tôi đổi đã qua `biome check --write`.
- Dòng chưa có test: nhánh ở `TabScroller.tsx:154` (`if (!el) return` trong effect theo dõi), `:185` (`transitionend` khác `transform`), `:276` (`if (!el) return` trong `animateTo`). Cả ba là code cũ (hai nhánh đầu chỉ bị di chuyển vào hook), dòng đã phủ 100%.

## Thiết kế
- C1: `TruncatedText` đổi `children?: string` thành `children?: ReactNode` (sửa kiểu). Vào: chuỗi hoặc phần tử; ra: tooltip đủ nội dung khi bị cắt; lỗi: không có. `BucketItem` dùng `TruncatedText` thay `Text truncate` + `title`, bỏ hằng `creationDate`.
  Vì sao: dùng lại component có sẵn. Ước lượng: -3 dòng, không hàm mới.
- Q1: `getInset`, `keepFoot`, `getItemLefts` ra cấp module (bỏ `useCallback`); thêm `useSettleTabs(options): () => void` (trả `markTouched`) trong cùng file. Không đổi logic, hằng số, thứ tự effect.
  Vì sao: ba hàm chỉ phụ thuộc tham số; nhóm hẹn giờ là một việc có tên rõ. Kết quả: thân component 175 dòng (kể cả comment), hook khoảng 100 dòng.

## Kết quả
- C1: đã sửa đúng phương án log 45. `grep 'truncate="end"'` trong `components/`, `pages/` chỉ còn `TruncatedText.tsx`.
- Q1: đã sửa đúng phương án log 45. Khác duy nhất: deps trong hook có thêm `viewportRef`, `animRef` (ref ổn định, nay là tham số của hook), không đổi số lần chạy effect.
- Q2, C2: không làm (không được giao).

### Test
- Test viết trước và tabs: 18 file, 550/550 PASS (gồm 2 ca FAIL ở log 46); không sửa file test.
- `vitest related` 3 file đã đổi: PASS, 112 file, 2993/2993.
- Coverage (tabs + TruncatedText + BucketItem): lines 100%, branches 97.79% tổng; `TabScroller.tsx` lines 100%, branches 97.27%; `TruncatedText.tsx`, `BucketItem.tsx` 100%.
- Lưu ý lệnh coverage: `--coverage.thresholds.perFile` phải viết `=true`, nếu không nó nuốt đường dẫn test đứng ngay sau và cho số coverage sai.

### `s3b-check verify --only fe --skip-tests --base 325b3f34`
- PASS: File FE đổi có test, không `console.*`, tsc, oxlint, knip.
- BỎ QUA: i18n (không đổi locale).
- CẢNH BÁO: Test cũ bị sửa (`TabFrame.endGap.test.tsx` 5 dòng, `TabScroller.test.tsx` 2 dòng), đúng hai file plan cho phép.
- FAIL: biome, chỉ ở `frontend/tsconfig.json` (xem "Cần xử lý").

### File đã đổi
- frontend/src/components/tabs/TabScroller.tsx
- frontend/src/components/display/TruncatedText.tsx
- frontend/src/pages/s3/bucket/BucketItem.tsx

### Đã rà lại
- 3/3 file; lỗi tự tìm thấy: không có.

### Function/hook đã sửa (cho react-tester)
- `TabScroller`, `useSettleTabs` (mới, không export), `getInset`, `keepFoot`, `getItemLefts`; `TruncatedText` (kiểu `children`); `BucketItem`.

### Cỡ giao diện
- Chưa xem tay ở nhỏ/vừa/lớn. Q1 không đổi giao diện; C1 chỉ đổi cách hiện tooltip của dòng ngày tạo.

### Log đã đọc
- 45-code-reviewer.md, 46-react-tester.md.
