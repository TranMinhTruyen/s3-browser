# code-reviewer — SP-21/erd_view — kiểm mã 028 (B9, B10, B11) — vòng 6 — 2026-12-16
- Trạng thái: XONG, kết luận ĐẠT phần code; verifier chạy song song chưa có log lúc ghi
- Phản hồi log: 028-code-reviewer.md, 029-react-tester.md

## Cần xử lý
Không có phát hiện chặn.

```
B9: đã sửa đúng
B10: đã sửa đúng
B11: đã sửa đúng
```

- B12 [low, không chặn] `frontend/src/pages/erd/stores/erdStore.ts`, `loadDatabases` và `loadSchemaNames`: quay lại một tab PostgreSQL/SQL Server đang `error`, chưa có `schemas`, trong khi kết nối hỏng thì cả hai lời gọi cùng lỗi và hiện 2 toast. Đây là hệ quả của phương án B9 tôi đề xuất; chấp nhận được vì không che lỗi nào. Nếu muốn gộp: `loadSchemaNames` im lặng cả khi `status === 'error'`, vì sơ đồ của tab đã hiện lỗi đọc schema. Agent: `react-frontend`.

## Kết quả
- Phạm vi: các hunk khác nhau giữa `review-5.diff` và `review-6.diff`, kèm toàn bộ thay đổi của `dbTreeStore.ts`, `SqlWorkspace.tsx` và hai hàm `load*` trong `erdStore.ts`. Chỉ đọc code, không chạy lệnh kiểm tra; số liệu test lấy từ 029.
- B9: chỉ im lặng khi tab đang `loading` hoặc `pick` có database. `load` đặt `loading` đồng bộ trước khi nút Refresh gọi `loadSchemaNames`, nên Refresh và mở tab mới vẫn chỉ một toast khi cả kết nối hỏng. Giới hạn nêu ở 028 (kết nối đăng nhập hỏng đúng lúc mở tab mới thì lần đầu im lặng) vẫn còn, đã chấp nhận.
- B10: chỉ thêm tên khi đọc schema thành công và cây `ready`, nên không ảnh hưởng `databases.length === 0` của lần tải đầu và không để lại node giả khi mở lỗi. Thứ tự dùng cùng `sort()` với `loadTree`. Refresh lấy lại danh sách từ server như cũ.
- B11: `closeOnError` mặc định true nên cây, combobox và tab query giữ hành vi cũ. Từ event thì chỉ bỏ entry trên cây, kết nối ở backend còn nguyên; bấm mở lại trên cây thì `OpenDatabase` trả về ngay và đọc lại schema. Nếu người dùng tự bấm Refresh cây mà đọc schema lỗi thì database vẫn bị đóng như trước, đúng hành vi cũ.
- Test ở 029 assert đúng tiêu chí xong của 028: số lần gọi `CloseDatabase`, danh sách và thứ tự node, `showMessage` theo từng trạng thái, database đăng nhập vẫn tự mở một lần.
- Kết luận: ĐẠT phần code. Branch chỉ tính là đạt khi verifier lần này PASS (lớp fe và Playwright erd_view).
<!-- end -->
