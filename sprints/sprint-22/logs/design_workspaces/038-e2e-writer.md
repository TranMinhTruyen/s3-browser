# 038 e2e-writer (sửa spec theo 037-verifier)

- VF-DSW-04 Q2: `pickSeparator('wide')` chọn dải rộng có y lớn nhất (bỏ Divider 1x1563 ở y≈137), thêm điều kiện rộng > 100.
- VF-DSW-07: `pickSeparator` chờ bằng `expect.poll` (15s) tới khi có dải phù hợp, tránh chạy khi còn spinner.
- Chưa chạy biome/oxlint ở log này nếu mục dưới không ghi.
- Trạng thái: XONG
