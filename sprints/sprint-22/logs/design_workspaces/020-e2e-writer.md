# 020 e2e-writer: sửa spec theo log 019

Trạng thái: XONG (biome, oxlint sạch; không chạy spec).

File: sprints/sprint-22/verify/design_workspaces/verify.spec.mts

1. Tên profile DB trùng giữa 01 và 04: 01 dùng `${DB_PROFILE} 01`, 04 dùng `${DB_PROFILE} 04` (05 đã là `... 05`). `DB_PROFILE` đã có hậu tố `RUN` theo thời gian nên chạy lại vẫn ổn định.
2. `openOrders` mở nhầm `orders` của PostgreSQL: danh sách profile là cột phẳng ảo hoá. Thêm `markRow` đánh dấu hàng `.ds-row` có nhãn đúng trong nhóm hàng ngay sau thẻ của profile, trước thẻ kế tiếp. Dùng để tìm `orders` và nhóm Tables. Node database/schema giới hạn theo `[data-profile-key="<key>"]` (đối chiếu `DbTreeRow.tsx`, `DbProfiles.tsx`, `DbProfileItem.tsx`).
3. VF-DSW-06: key `empty` đổi thành `profile.empty` (khớp `locales/*/pages/s3/connectionProfiles.json`).

Code lệch plan / Báo cho planner: không có.
