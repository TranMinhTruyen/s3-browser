# code-reviewer-recheck — SP-22/layout_audit — C1, Q1 — vòng 2 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/45-code-reviewer.md, 46-react-tester.md, 47-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý

### Kết quả review lại
```
C1: đã sửa đúng (phương án của log 45 bỏ sót cỡ chữ trong tooltip, tách thành B1)
Q1: đã sửa đúng
Q2: chưa sửa (chấp nhận lý do: low, không chặn)
C2: chưa sửa (chấp nhận lý do: low, không chặn)
```

### B1 [medium] Tooltip của dòng ngày tạo có nhãn in đậm to hơn phần ngày
- Vị trí: [BucketItem.tsx:111](frontend/src/pages/s3/bucket/BucketItem.tsx#L111)
- Vấn đề: lỗi mới do sửa C1. `TruncatedText` dùng `children` làm `label`, nên `<Text span fw={500}>` được vẽ lại trong tooltip. `Text` của Mantine luôn đặt `font-size: var(--text-fz, var(--mantine-font-size-md))` (`node_modules/@mantine/core/styles/Text.css`, lớp `.m_b6d8b162`), còn tooltip dùng `--mantine-font-size-sm` (`Tooltip.css`). Span không có `size` hay `inherit` nên không theo cỡ chữ của tooltip.
- Kịch bản: dòng ngày bị cắt, rê chuột vào → một dòng tooltip có hai cỡ chữ: "Create date:" 17px, ngày giờ 14px (cỡ vừa); 14/12px (nhỏ), 21/17px (lớn). Xác minh bằng đọc CSS và token trong `common/theme/design.css`, chưa chụp màn hình.
- Phương án sửa:
  1. `frontend/src/pages/s3/bucket/BucketItem.tsx`, dòng 111:
  ```tsx
  // trước
  <Text span fw={500}>
  // sau
  <Text span inherit fw={500}>
  ```
  Trong hàng, cha là `Text` cỡ md nên hiển thị không đổi; `fw={500}` là style inline nên vẫn thắng `font-weight: inherit`. Không đổi `TruncatedText`, không ảnh hưởng nơi gọi khác.
- Phương án khác: truyền `label` là chuỗi ghép cho `TruncatedText`; không chọn vì phải tính chuỗi ngày hai chỗ và tooltip mất chữ đậm.
- Test cần thêm: `frontend/src/test/pages/s3/bucket/BucketItem.test.tsx`, trong `BucketItem cut text (SP-22 layout F2)`: hover hàng ngày bằng `hoverCutText`, assert `within(tooltip).getByText('Create date:')` có thuộc tính `data-inherit` (jsdom không tính được cỡ chữ).
- Tiêu chí xong: test trên PASS; `tsc` PASS; các ca cũ của `BucketItem` PASS mà không sửa.
- Agent sửa: `react-tester` → `react-frontend`

### Kế hoạch sửa
```
1. react-tester: tái hiện B1 → react-frontend: B1
Bỏ qua được (low, không chặn): Q2, C2
```

## Kết quả
### Đã kiểm
- Q1: dựng lại `TabScroller.tsx` của vòng 1 trong scratchpad từ `review-1.diff`, so với file hiện tại (blob `fe53f6a4`, khớp `review-2.diff`): chỉ di chuyển code và bỏ deps; thứ tự effect, hằng số, logic giữ nguyên. Thân component còn khoảng 175 dòng (ngưỡng 206), `useSettleTabs` khoảng 99 dòng. `viewportRef`, `animRef` thêm vào deps là ref ổn định. Khớp `## Thiết kế` của log 47.
- C1: `truncate="end"` chỉ còn trong `TruncatedText.tsx`; dòng ngày không còn `title`. Đổi `children` thành `ReactNode` không ảnh hưởng nơi gọi truyền chuỗi. Bỏ `miw={0}` không sao: `overflow: hidden` của `truncate` đã cho flex item co lại.
- Test mới và sửa trong `BucketItem.test.tsx`, `TruncatedText.test.tsx`: assert hành vi thật.
- Không chạy lại test, tsc, lint (việc của `verifier`).

### Ghi chú ngoài phạm vi
- Log 47: `s3b-check verify` có 1 FAIL `biome format` ở `frontend/tsconfig.json`; file này được báo là không thuộc branch nên không tính.

### Cần cập nhật CLAUDE.md
- Không.

**Kết luận**: CHƯA ĐẠT, chặn bởi B1.
