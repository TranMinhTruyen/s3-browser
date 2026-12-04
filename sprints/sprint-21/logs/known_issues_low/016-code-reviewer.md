# code-reviewer — SP-21/known_issues_low — vòng 2 — 2026-12-04
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/known_issues_low/010-code-reviewer.md, 015-verifier.md

## Cần xử lý

### Kết quả review lại
B1: đã sửa đúng (`next_page` map lỗi `open_cursor` thành `cancelled()` khi `cancel.is_cancelled()`, giống nhánh `execute`; không đổi `common.rs`/`open_cursor`)
B2: đã sửa đúng (`rowsHeight(count, scale)` = `count * Math.round(36 * scale)` khớp `estimateSize`; `UploadLimitModal` truyền px `min(rowsHeight, 320 * scale)`; medium vẫn 36n/320; nơi gọi duy nhất là `UploadLimitModal.tsx:86`)
T1: đã sửa đúng (view vô hạn, 20 vòng, assert bắt buộc `cancelled` rồi `cursorNotFound`, `SELECT 8` vẫn chạy; bỏ nhánh chấp nhận `done`)
Q2: đã sửa đúng
T2: đã sửa đúng (mock `DbTreeRow` bọc `memo` đếm render, assert chỉ hàng "Tables" render lại)
Q3: đã sửa đúng (thẻ `h="100%"` lấp khung `Math.round(CARD_HEIGHT * scale)` ở `ConnectionProfiles.tsx:253`; test đổi assert `height: 100%`)
Q1: chưa sửa (low, cố ý giữ, không chặn)
C1: không cần sửa (như vòng 1)

### Phát hiện mới
- Q4 [low] [UploadFileList.tsx:198](frontend/src/pages/s3/modals/upload/UploadFileList.tsx#L198): JSDoc `rowsHeight` vẫn ghi "ở cỡ trung bình" trong khi hàm giờ nhận `scale` và làm tròn theo cỡ đang dùng → đổi thành "Chiều cao theo px của `count` hàng ở cỡ đang dùng (khớp `estimateSize` đã làm tròn), cho danh sách co theo nội dung." Agent: `react-frontend`

### Kế hoạch sửa
Cần người dùng quyết trước: không
Bỏ qua được (low, không chặn): Q1, Q4

## Kết quả
- Phạm vi: `git diff --no-index review-1.diff review-2.diff` (actor.rs, sqlite_table_rows.rs, UploadFileList.tsx, UploadLimitModal.tsx, ConnectionProfileItem.tsx và các test tương ứng, DbProfilesTree.test.tsx) cùng nơi gọi `rowsHeight`, `CARD_HEIGHT`.
- Không có hunk mới ngoài các mã cũ; không đổi chữ ký ngoài `rowsHeight` (một nơi gọi).
- Lệnh: không chạy lại; dùng bảng 015-verifier (tất cả PASS; timeout `sqlFormat.test.ts` là pitfall đã biết, chạy riêng PASS).

### Vấn đề có sẵn
- không có

### Cần cập nhật CLAUDE.md
- không có

Kết luận: ĐẠT
