# code-reviewer — SP-20/sql_file_io — vòng 2 — 2026-12-02
- Trạng thái: XONG
- Phản hồi log: 006-code-reviewer.md, 007-react-frontend.md, 008-react-tester.md, 009-verifier.md
## Cần xử lý

### 0. Kết quả review lại
C1: đã sửa đúng
C2: đã sửa đúng (đánh giá bằng đọc code; số đo thật 3 cỡ × en/ru/de chuyển thành việc test tay, xem "Kết quả")
B1: không sửa, bên gọi chấp nhận (low, hiếm, không mất dữ liệu)
T1: không sửa, bên gọi chấp nhận (low, code đã merge ở #59, để lần sau)

### 1. Danh sách phát hiện
Không có phát hiện mới. Phần đổi giữa `review-1.diff` và `review-2.diff` chỉ gồm 4 file:
- `SqlTabDetail.tsx`: 2 selector primitive `fileEncoding` (`?.file?.encoding ?? null`) và `fileBom` (`!!...?.file?.bom`) thay `file` nguyên object, truyền thẳng cho `SqlTabActionBar` (dòng 40-41, 228-229). Không còn chỗ nào dùng `file` trong component. Đổi `dirty`/`stamp` không còn render lại `SqlTabDetail`.
- `SqlFileChoiceModal.tsx`: `size = 'lg'` mặc định. Cả 2 nơi gọi (`sqlTabStore.ts:142` đóng tab, `:186` xung đột) không truyền `size` nên đều dùng `lg`. Footer padding thực tế `0.5rem` (không phải 1.125rem như ước lượng vòng 1), nên chỗ cho nút ≈ 620 − 16 = 604px ở root 16px, so với nhãn dài nhất ước lượng ≈ 478px (de) / 473px (ru): dư ~125px; mọi kích thước theo rem nên tỉ lệ giữ nguyên ở 14/18px.
- `SqlTabDetail.file.test.tsx`: case "rendering" dùng số lần render của mock `SqlResultPanel` (con trực tiếp, không memo, dòng 268) làm thước đo render của `SqlTabDetail`; đổi `dirty`+`stamp` → số không đổi, đổi `encoding` → tăng và nhãn nút cập nhật. Assert đúng mục tiêu C1, có `act`.
- `SqlFileChoiceModal.test.tsx`: assert `--modal-size` = `var(--modal-size-lg)` mặc định và khác khi truyền `size: 'sm'`. Đúng.

### 2. Kế hoạch sửa
Không có việc sửa.
Cần người dùng quyết trước: không có
Bỏ qua được (low, không chặn): B1, T1

## Kết quả
- Việc test tay (ghi vào checklist test tay của sprint): modal `SqlFileChoiceModal` 2 biến thể (đóng tab, xung đột deleted/modified) ở cỡ small/medium/large × en/ru/de, không nút nào bị cắt ellipsis; toolbar `SqlTabActionBar` ở cửa sổ 1024px cỡ large (nút encoding không bị cắt); chấm chưa lưu tròn đều ở 3 cỡ.
- Verifier 009: mọi kiểm tra PASS (tsc, oxlint, biome, vitest 4069 test, coverage per-file, vite build, i18n 7 ngôn ngữ, go build/vet).
- Vấn đề có sẵn và mục "Cần cập nhật docs/conventions" giữ nguyên như 006.

Kết luận: ĐẠT
<!-- end -->
