# code-reviewer — SP-21/erd_view — F29, kiểm mã 021 — vòng 4 — 2026-12-15
- Trạng thái: XONG, kết luận ĐẠT
- Phản hồi log: 021-code-reviewer.md, 022-react-tester.md, 023-verifier.md

## Cần xử lý
Không có phát hiện mới.

```
B6: đã sửa đúng
B7: đã sửa đúng
P1: đã sửa đúng
B8: không sửa (low, chủ ý, không chặn)
```

## Kết quả
- Phạm vi: chỉ các hunk khác nhau giữa `review-3.diff` và `review-4.diff`, đọc lại cả `openErd`, `pickTarget` và các handler của `ErdPickers`. Không chạy lại test; dùng kết quả của 023.
- B6: chọn lại hồ sơ hiện tại không gọi gì. Chọn lại database hiện tại giữ `schema`, nên `nextId === id` và nhánh trùng đích giữ nguyên vị trí, khung nhìn; vẫn gọi `OpenDatabase` để mở lại database đã đóng. Khi đang đổi schema dở mà chọn lại database thì giữ schema vừa chọn. Tab trống có database đăng nhập mở lỗi vẫn chọn được database ở ô database. MySQL/MariaDB không đổi hành vi.
- B7: `openErd` huỷ lượt chọn dở theo `pickKey(id)` và xoá `pick`, không đụng lượt nạp sơ đồ (khoá `id`). Khi `pickTarget` tự gọi `openErd` ở bước cuối, nó `return` ngay sau đó nên không bị ảnh hưởng.
- P1: danh sách schema chỉ dùng lại khi trùng cả hồ sơ và database với `tab.request`; chưa có danh sách thì đọc một lần. Mảng dùng chung giữa tab cũ và tab mới không bị sửa tại chỗ (`loadSchemaNames` gán mảng mới). Nút Refresh vẫn đọc lại danh sách.
- Test: các case ở 022 assert đúng tiêu chí xong của 021 (id tab, `positions`, `viewport`, `pick`, số lần gọi `loadSchemas`).
- 023: vitest 5551/5551, Playwright 16/16; điểm mở ở 021 về lần chạy đủ bộ sạch đã đóng.
- Còn mở ngoài review: VF-ERD-11 (người dùng kiểm tay).
- Kết luận: ĐẠT.
<!-- end -->
