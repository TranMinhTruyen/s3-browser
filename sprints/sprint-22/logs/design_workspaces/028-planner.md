# 028 planner — design_workspaces (thêm F6: làm rõ dải kéo Splitter, Q2)

Đầu vào: poll người dùng "Làm rõ dải ngay trong branch này"; số đo ở 027-verifier (dải dọc 2px, nền rgb(255,255,255) đặc, thumb 12x60 trắng, chỉ thấy chấm); Q2 gốc ở 010-code-reviewer §2 và 017.

## Kết luận
CẦN ĐIỀU TRA. Chưa sửa plan (không có `file:line` nào của component Splitter trong báo cáo; F6 không viết được mà không đoán).

## Vì sao chưa viết được F6
- Không báo cáo nào (`investigation/R1.md`, `bs-1.md`, 003, 011) nêu Splitter là component nào (Mantine extension hay component tự viết), file CSS/styles API của nó, nơi đặt nền trắng của dải và thumb.
- Dữ kiện mâu thuẫn: 022-e2e-writer ghi "theo code `SqlWorkspace` không bật `withHandle` nên không có chấm, nền `--mantine-color-body`"; 027-verifier đo được thumb 12x60 có 6 chấm. Chưa ai đối chiếu trên code.
- Chưa biết Splitter có dùng chung với `S3Workspace`, `SqlTabDetail`, ERD hay chỗ khác không. Sửa ở mức component chung thì đổi giao diện các nơi đó (phạm vi); sửa riêng `SqlWorkspace` thì khác F5 bước 5 ("cùng độ rộng Splitter" với S3). Cần dữ kiện trước khi quyết hay hỏi.
- Dải editor/kết quả của `SqlTabDetail` (`.handle`, `border-block: 1px`) chưa có số đo; chưa biết tab nào có editor để VF-DSW-04 đo được (tab `orders` mở từ cây là tab bảng, không có editor).

## Cần điều tra bổ sung
1. Component Splitter: file định nghĩa (hoặc gói npm + phiên bản), props đang dùng (`withHandle`, kích thước dải, `classNames`/`styles`/biến CSS), nơi sinh nền trắng của dải và của thumb (`file:line`), cách đổi màu được hỗ trợ (class, CSS var, data-attribute khi hover/kéo) — cần cho F6.
2. Mọi nơi dùng Splitter (`file:line`, có `withHandle` không, có `classNames` riêng không): `SqlWorkspace.tsx`, `S3Workspace.tsx`, `SqlTabDetail.tsx`, ERD, khác — cần cho F6 (phạm vi, RG) và quyết định có hỏi người dùng không.
3. `SqlTabDetail.module.css` `.handle` hiện tại (`file:line`) và test sẵn có kiểm class/style của Splitter (FE `test/**`) — cần cho F6 (test cũ phải pass, RG).
4. Thao tác UI ngắn nhất để mở một tab query có editor trong SQL workspace (nút/phím, `file:line` của handler) — cần cho VF-DSW-04 đo dải `SqlTabDetail`.
5. Thuộc tính trạng thái khi hover/kéo trên dải (vd. `data-*` hay `:active`) mà component đặt — cần cho màu hover/kéo `--ds-accent`.
