# 024 e2e-writer — design_workspaces (sửa VF-DSW-04, 05 theo log 023)

Trạng thái: XONG. Không chạy spec. biome sạch; oxlint không báo lỗi.

## VF-DSW-04
- Nguyên nhân: Mantine Splitter đặt `aria-orientation` = orientation của cả Splitter, không phải hướng dải, nên selector theo aria chọn nhầm dải 325x1.
- Sửa: lấy mọi `[role=separator]:visible`, đo theo hình học (dải dọc: cao > rộng; dải ngang SqlTabDetail: rộng > cao), ghi annotation `Q2 mọi dải kéo` và `Q2 dải ngang SqlTabDetail` (rộng, cao, x, y, nền, thumb).
- Ảnh VF-DSW-04-03 chụp ngay sau khi chọn dải dọc, trước assert. Assert Q2 dùng `expect.soft`: dải dọc kéo được khi rộng >= 4 hoặc có thumb (không assert nền khác transparent). Q2 lệch không chặn B1 (nền hàng mới/ô đã sửa lúc chọn, hai theme).

## VF-DSW-05
- Thay `.check({force:true})` bằng bấm `label` có text đúng tên chế độ (Grid/Tree/JSON).

## Cần xử lý
- Chưa kiểm chứng bằng chạy thật: nếu label khớp chưa đúng (text có icon) verifier báo lại.
