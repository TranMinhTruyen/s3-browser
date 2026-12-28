# code-reviewer — SP-22/layout_audit — F1, F2, RG-F2-01 — vòng 1 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/06-react-tester.md, 41-react-frontend.md, 43-react-frontend.md, 44-verifier.md
- Tiếp tục từ: không có

## Cần xử lý

### C1 [medium] Dòng ngày tạo của bucket dùng `Text truncate` + `title` thay cho `TruncatedText`
- Vị trí: [BucketItem.tsx:111](frontend/src/pages/s3/bucket/BucketItem.tsx#L111)
- Vấn đề: trái `docs/conventions/frontend.md` §Component ("Text một dòng có thể bị cắt: dùng `TruncatedText`, không dùng `Text truncate`") và cách sửa ưu tiên số 1 của plan. Đây là chỗ duy nhất trong `components/`, `pages/` ngoài chính `TruncatedText` dùng `Text truncate`. Nguyên nhân: `TruncatedText` chỉ nhận `children` kiểu `string`, còn dòng này có nhãn in đậm.
- Kịch bản: rê vào dòng ngày thì hiện tooltip gốc của hệ điều hành (chậm, khác kiểu, hiện cả khi chữ không bị cắt), trong khi tên bucket ngay phía trên dùng tooltip của app và chỉ hiện khi bị cắt.
- Phương án sửa:
  1. `frontend/src/components/display/TruncatedText.tsx`: đổi kiểu `children?: string` thành `children?: ReactNode` (import `ReactNode` từ `react`). Không đổi gì khác: `label = children` vẫn đúng vì `Tooltip` nhận `ReactNode`; nơi gọi truyền chuỗi giữ nguyên hành vi.
  2. `BucketItem.tsx`:
  ```tsx
  // trước
  <Text truncate="end" miw={0} title={`${labels.createDate} ${creationDate}`}>
    <Text span fw={500}>{labels.createDate}</Text>{' '}
    {creationDate}
  </Text>
  // sau
  <TruncatedText>
    <Text span fw={500}>{labels.createDate}</Text>{' '}
    {creationDate}
  </TruncatedText>
  ```
  Giữ comment phía trên. Hằng `creationDate` chỉ còn dùng một chỗ: đưa lại biểu thức `dayjs(...).format(...)` vào JSX như code gốc.
- Phương án khác: tách nhãn và ngày thành hai phần tử trong `Group`; không chọn vì nhãn dài (ru, de) không co thì ngày mất hết chỗ.
- Test cần sửa: `frontend/src/test/pages/s3/bucket/BucketItem.test.tsx`, hai ca trong `BucketItem cut text (SP-22 layout F2)` (test mới của branch) đang khoá `getByTitle`:
  - ca "gives the date row...": lấy hàng bằng `screen.getByText('Create date:').parentElement as HTMLElement`, gọi `hoverCutText(row)`, assert tooltip chứa `Create date: 02-01-2026 03:04:05` và `row` không có thuộc tính `title`; đổi tên ca bỏ chữ "native".
  - ca "still selects the bucket...": bấm vào cùng `row`, giữ assert `onSelectBucket`.
  - `frontend/src/test/components/display/TruncatedText.test.tsx`: thêm ca `children` là phần tử lồng nhau, bị cắt → tooltip chứa đủ chữ.
- Tiêu chí xong: `grep -rn 'truncate="end"' frontend/src/components frontend/src/pages` chỉ còn `TruncatedText.tsx`; các test trên PASS; `tsc` PASS.
- Agent sửa: `react-tester` → `react-frontend`

### Q1 [medium] `TabScroller` dài thêm khoảng 100 dòng, vượt giới hạn đơn giản (trả lời mục "Cần review" của log 41)
- Vị trí: [TabScroller.tsx:78](frontend/src/components/tabs/TabScroller.tsx#L78)
- Vấn đề: thân component từ 196 dòng lên 296 dòng (gồm comment). `review.md` §Giới hạn đơn giản cho hàm cũ đã dài thêm tối đa 10 dòng. Lý do trong Thiết kế ("là vòng sửa lỗi, tách sẽ kéo theo `settle`, `timerRef`, `schedule`") không đủ: chính nhóm đó là một việc có tên rõ (chỉnh lại dải khi đã yên), và việc này đã phải sửa qua nhiều vòng.
- Kịch bản: người đọc phải theo cùng lúc hai cơ chế (vòng lặp cuộn mượt và hẹn giờ sau thả) dùng chung ref trong một hàm; dễ sửa nhầm.
- Phương án sửa (chỉ di chuyển code, không đổi logic, hằng số thời gian hay thứ tự effect; giữ comment đi kèm):
  1. Đưa `getInset`, `keepFoot`, `getItemLefts` ra cấp module trong cùng file: chúng chỉ phụ thuộc tham số. Bỏ `useCallback` và bỏ tên chúng khỏi mọi mảng deps.
  2. Tách hook trong cùng file (không export), đặt trên `TabScroller`:
  ```tsx
  type SettleOptions = Pick<TabScrollerProps, 'draggingRef' | 'isDragging'> & {
    viewportRef: RefObject<HTMLDivElement | null>;
    animRef: RefObject<number>;
    animateTo: (left: number, isClick: boolean) => void;
    measure: () => void;
  };
  /** Theo dõi dải tab và chỉnh lại khi đã yên (chân trái, tab vừa kéo). Trả về hàm báo người dùng đã đụng tới dải. */
  function useSettleTabs(options: SettleOptions): () => void
  ```
  Chuyển nguyên vào hook, đúng thứ tự hiện tại: `settle`, `timerRef`, `dropRef`, `markTouched`, effect sau thả/Escape, effect theo dõi cuộn và đổi cỡ (có `schedule`, `ResizeObserver`, `transitionend`). Hook trả về `markTouched`.
  3. Trong `TabScroller`, gọi `const markTouched = useSettleTabs({ viewportRef, animRef, draggingRef, isDragging, animateTo, measure });` đúng chỗ khối cũ, tức sau `useEffect(() => () => cancelAnimationFrame(animRef.current), [])`. Mũi tên và con lăn dùng `markTouched` như cũ.
- Phương án khác: file hook riêng; không chọn vì phải export thêm `scrollActiveIntoView`, `countTabs` và các hằng số.
- Test cần thêm/sửa: không; toàn bộ test trong `frontend/src/test/components/tabs` phải PASS mà không sửa.
- Tiêu chí xong: thân `TabScroller` không dài hơn 206 dòng (196 cũ + 10); hook không quá 150 dòng; test tabs, `tsc`, `oxlint` PASS.
- Agent sửa: `react-frontend`

- Q2 [low] [navbarSize.ts:4](frontend/src/common/utils/navbarSize.ts#L4): `getRootPx` viết lại hàm đã export ở `frontend/src/pages/erd/utils/erdLayout.ts:18` → chuyển một bản sang `common/utils`, hai nơi cùng import. Agent: `react-frontend`.
- C2 [low] [navbarSize.ts:14](frontend/src/common/utils/navbarSize.ts#L14): file chỉ chứa một hook nhưng nằm trong `common/utils` (hook khác ở `common/hooks`), và `onSizeChange` không bọc `useCallback` → chuyển thành `common/hooks/useNavbarSplit.ts` (sửa import ở `S3Workspace.tsx`, `SqlWorkspace.tsx`, file test đi theo) và bọc `useCallback`. Agent: `react-frontend`, `react-tester` (chỗ của file test).

### Kế hoạch sửa
```
1. react-tester: sửa test C1 → react-frontend: C1, Q1
Bỏ qua được (low, không chặn): Q2, C2
```

## Kết quả
### Trả lời hai điểm "Cần review"
- Splitter 18% so với `miw` 15rem (log 06): đã xử lý đúng bằng `useNavbarSplit` (sàn = số lớn hơn giữa 18% và 15rem). Đã xét ca đổi cỡ giao diện khi app đang chạy: cao của header (`--ds-nav-height`) tính theo rem nên chiều cao Splitter đổi theo, `ResizeObserver` chạy lại và sàn được đo lại. Kết luận này từ đọc code, chưa chạy thử; bộ test không có ca này.
- `TabScroller` > 150 dòng (log 41): không chấp nhận lý do, xem Q1.

### Đối chiếu plan
- Checklist "mọi chữ bị cắt có tooltip; không giảm cỡ chữ": giữ (dòng ngày có `title`, sai cách làm chứ không thiếu tooltip: C1).
- Checklist "không đổi bản dịch, chiều cao hàng ảo, thứ tự nút, hành vi": không thấy vi phạm trong diff, ngoài các thay đổi người dùng đã duyệt ghi ở `checkpoint.md`.
- Test cũ bị sửa: chỉ hai file plan cho phép. Test mới assert hành vi thật.
- RG-F2-01: PASS theo log 44.
- F1 và tiêu chí "danh sách lỗi rỗng": dựa vào `audit.json` 0 lỗi của log 25; verifier vòng 11 không đo lại và tôi cũng không đo.

### Lệnh đã chạy
- `s3b-check hash`: `fe=9cf7ac254a27`, `fetest=0f39e0413422`, trùng code đã review với hash ghi trước đó. Còn lại chỉ đọc file; không chạy lại test, tsc, lint.

### Vấn đề có sẵn
- [SortableTabRow.tsx:242](frontend/src/components/tabs/SortableTabRow.tsx#L242): bản riêng của việc cuộn tới tab đang chọn, gần trùng `scrollActiveIntoView` trong `TabScroller.tsx`.

### Cần cập nhật CLAUDE.md
- Không.

**Kết luận**: CHƯA ĐẠT, chặn bởi C1, Q1.
