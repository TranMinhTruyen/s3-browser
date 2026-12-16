# Verify ba lỗi tab SQL (sửa thẳng trên SP-21/release)

PostgreSQL của test-env (`s3b-test-postgres`), hồ sơ `VF STF PostgreSQL` tạo qua backend, không lưu mật khẩu; mỗi case tự tạo và xoá.

| ID | Bước | Mong đợi | Chế độ |
|---|---|---|---|
| VF-STF-01 | Tab chọn hồ sơ chưa kết nối → Run SQL → Escape; Run SQL lại → nhập mật khẩu → Connect | Modal Connect mở; Escape: không chạy, nút Run bấm lại được; kết nối xong: một toast, câu SQL tự chạy | auto-ui |
| VF-STF-02 | Nút Connect của tab → nhập mật khẩu; gõ 2 câu, chọn câu 2 → Run SQL | Modal Connect mở, kết nối được; chỉ câu 2 chạy (một tab Result) | auto-ui |
| VF-STF-03 | Nhấp + tới khi báo giới hạn, nhấp thêm | Toast `sqlTab:toast.tabLimit`, số tab không tăng quá 100 | auto-ui |
