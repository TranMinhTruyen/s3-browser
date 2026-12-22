# code-reviewer-recheck — SP-22/design_base — vòng 2 — 2026-12-21
- Trạng thái: XONG
- Phản hồi log: 045-code-reviewer.md (Q1, Q2, Q3, T1, T2, 4 mục "Báo cho planner"), 047, 048, 049
- Tiếp tục từ: không có

Phạm vi: diff-của-diff `review-1.diff` → `review-2.diff` và `git diff HEAD` (bỏ `.claude/settings.json`, `sprints/**`). Chỉ đọc code; không chạy vitest/lint (verifier).

## Cần xử lý

### 0. Kết quả review lại
Q1: đã sửa đúng (3 file harness xoá khỏi cây làm việc; `git grep harness-tmp -- . ':!sprints'` không còn tham chiếu nào ngoài chính 3 file đang ở trạng thái xoá chưa commit)
Q2: đã sửa đúng (`.close.close.close:global(.ds-quiet)` = 0,6,0 > 0,5,0 của `.ds-nav .ds-quiet`; comment nay đúng)
Q3: đã sửa đúng (comment `modalLayout.ts` khớp 44 + 2 + 52 = 98px; hằng `6.5rem` giữ)
T1: đã sửa đúng (xem đánh giá đột biến bên dưới)
T2: đã sửa đúng (xem đánh giá đột biến bên dưới)
Báo cho planner 1 (UpdateSection): đã xử lý, plan F5 bước 5 chọn (a); code khớp (check `ds-pill outline`, download/install `ds-pill filled`); 2 case T3 mới assert class và `data-variant`.
Báo cho planner 2 (UnsavedSettingModal `lg`): đã xử lý, plan F4 bước 10 ghi nhận. Chưa xác minh nhãn ở 7 ngôn ngữ (việc của verifier/e2e, không phải lỗi code).
Báo cho planner 3 (AuthOidcFields, DeleteKeyList): đã xử lý, plan F4 và F6 liệt kê hai file.
Báo cho planner 4 (`package.json` e2e): đã xử lý, script về `playwright test` (bằng staging), checklist plan thêm "không đổi `frontend/package.json`".

### 1. Phát hiện mới
Không có `medium` trở lên. Hunk mới là: 25 case test tên dialog, 1 case MainLayout, 2 case UpdateSection, CSS 1 dòng, 2 comment, `UpdateSection.tsx` thêm class/variant, xoá harness, revert `package.json`.

- C1 [low] [design_base.md](../../plan/design_base.md) mục "Test cũ được phép sửa": bullet đầu và bullet `modalColors.test.ts` bị dính thành một dòng (`... bên gọi truyền.  - \`modalColors.test.ts\`...`), render markdown lỗi → tách lại hai bullet. Agent: planner (file plan, ngoài phạm vi review code; không chặn).
- Q4 [low] `modalLayout.ts` chỉ đổi comment nên `s3b-check fe` báo thiếu test: chờ planner ghi lý do "Không test được" như đã nêu; không cần test.

### Đánh giá đột biến (lập luận, đã đọc code Mantine)
- T1 (RG-F3-01): `ModalBaseContent.mjs:38` chỉ đặt `aria-labelledby` khi `ctx.titleMounted`, tức khi `Modal.Title` có mặt. Đổi `Modal.Title` thành `Title` trong `ModalHeader` → dialog không còn `aria-labelledby` → tên rỗng → mọi `getByRole('dialog', { name })` đỏ (khác với assert heading cũ vẫn xanh). Truyền sai tiêu đề cũng đỏ vì `name` so khớp toàn chuỗi. Case có icon cũng bắt được icon lẫn vào tên nếu icon bị đưa vào trong `Modal.Title`. 19 modal đều có assert kèm `name` (ConfirmModal dùng "Info" theo `type: 'info'`, khớp tiêu đề thật; DateTimePicker 3 kiểu, DbProfile 3 chế độ). Bắt được hồi quy.
- T2 (RG-F2-02): bọc `<UploaderWindow />` hoặc `<DownloaderWindow />` bằng `mode === 'S3'` → sau click SQL, `getByText('uploader window')` ném lỗi (node bị unmount), `toBeVisible` trên node tách rời cũng đỏ; unmount rồi remount thì `toBe(node cũ)` đỏ. Phần hai workspace giữ identity cũng được kiểm. Bắt được hồi quy. Giới hạn: mock `div` nên không bắt được ẩn bằng CSS của cửa sổ thật, nhưng `toBeVisible` bắt `display: none` ở wrapper trong jsdom.
- Không có assert yếu hay phụ thuộc thời gian cố định; dùng `findBy*`/`flush` có sẵn.

### 2. Kế hoạch sửa
Bỏ qua được (low, không chặn): C1 (planner), Q4.

## Kết quả

### Vấn đề có sẵn
- Không có.

### Cần cập nhật CLAUDE.md
- Không có.

**Kết luận: ĐẠT** — mọi mã cũ đã đóng, không phát hiện mới từ `medium`, không còn "Báo cho planner"/"Cần người dùng quyết" mở (C1, Q4 là `low`). Kết quả vitest/lint/e2e do `verifier` gộp sau.
<!-- end -->
