# Verify Playwright — SP-22/design_workspaces

## Kịch bản

Mỗi case tự tạo profile (và bucket seed) với tên riêng, nên chạy riêng bằng `-g` được.

### VF-DSW-01 — Thẻ profile S3 và SQL cùng màu đỏ
- Yêu cầu: R1. Chế độ: `auto-ui`. Docker profile: `s3`, `db`.
- Các bước: tạo profile MinIO màu đỏ, chụp và đo thẻ (trước khi đổi chế độ); tạo profile PostgreSQL màu đỏ, chụp và đo thẻ.
- Kết quả mong đợi: nền thẻ trung tính (không đỏ), vạch trái đỏ ở cả hai thẻ; nền, chữ, chiều cao hai thẻ bằng nhau.
- Ảnh: `out/VF-DSW-01-01.png`, `out/VF-DSW-01-02.png`.

### VF-DSW-02 — Duyệt bucket, object, chọn nhiều, hai drawer
- Yêu cầu: R1. Chế độ: `auto-ui`. Docker profile: `s3`.
- Các bước: tự tạo profile, seed bucket, kết nối. Giai đoạn 1: mở drawer chi tiết bucket (menu "Details"), lặp 2 theme x 3 cỡ. Đóng drawer, mở bucket, chọn 2 object, mở drawer chi tiết object (bấm tên object), lặp 2 theme x 3 cỡ.
- Kết quả mong đợi: không tràn ngang ở cả 12 tổ hợp; hai drawer hiển thị.
- Ảnh: `out/VF-DSW-02-01.png` đến `-06` (bucket + drawer; sáng rồi tối; nhỏ, vừa, lớn), `out/VF-DSW-02-07.png` đến `-12` (object + drawer, cùng thứ tự).

### VF-DSW-03 — Upload và tiến độ
- Yêu cầu: R1. Chế độ: `auto-ui`. Docker profile: `s3`.
- Các bước: tự tạo profile, seed bucket, kết nối, mở bucket; mở chọn upload, thêm một file bằng cách phát sự kiện backend `uploader:picker-files-dropped` (nút chọn file mở hộp thoại hệ thống, không có input file), bấm Upload, chụp panel tiến độ.
- Kết quả mong đợi: file xuất hiện trong danh sách chuyển; trạng thái xong dùng màu nghĩa (không đỏ).
- Ảnh: `out/VF-DSW-03-01.png`, `out/VF-DSW-03-02.png`.

### VF-DSW-04 — Ba trạng thái hàng bảng PostgreSQL, vùng chọn, dải editor/kết quả
- Yêu cầu: R1 (gồm B1 và Q2 của review 010). Chế độ: `auto-ui`. Docker profile: `db`.
- Các bước: tự tạo profile PostgreSQL, mở `orders`. Mỗi theme: sửa một ô, thêm hàng, đánh dấu xoá một hàng khác; bấm số hàng của hàng mới; bấm ô đã sửa rồi Shift+click ô cạnh (vùng 2 ô chứa ô đã sửa; click đơn chỉ đặt viền focus). Sau đó bấm nút "Add tab" để có tab query mới có editor; mỗi theme đo dải editor/kết quả của `SqlTabDetail` (`role=separator` `aria-orientation=vertical`, không lấy dải sidebar) và ghi annotation `Q2 dải editor/kết quả, theme ...` (rộng, cao, nền, độ dày và màu viền trên/dưới, màu `--ds-hairline`, nền editor).
- Kết quả mong đợi: nền hàng sửa, mới, xoá khác nhau từng đôi; hàng mới đã chọn và ô đã sửa nằm trong vùng chọn có nền khác lúc chưa chọn, ở cả hai theme; dải editor/kết quả có viền trên và dưới 1px màu `--ds-hairline`, khác nền editor, ở cả hai theme.
- Ảnh: `out/VF-DSW-04-01.png`, `-02` (sáng, tối), `-03`, `-08` (dải editor/kết quả, sáng/tối), `-04`, `-05` (hàng mới đang chọn, sáng/tối), `-06`, `-07` (ô đã sửa đang chọn, sáng/tối).

### VF-DSW-05 — MongoDB Grid, Tree, JSON
- Yêu cầu: R1. Chế độ: `auto-ui`. Docker profile: `db`.
- Các bước: (nếu PostgreSQL chạy) tạo profile PostgreSQL, mở `orders`, đọc màu chữ lưới; tạo profile MongoDB, kết nối và bung cây của chính profile đó (database `demo` > nhóm Collections, không có node schema), double-click collection `orders`, lần lượt chọn Grid, Tree, JSON. Mẫu màu: Grid là ô dữ liệu (không phải cột số hàng); Tree là chữ tên field của một node; JSON là chữ của khung JSON; cả ba lấy trong vùng `data-mongo-view` của view đó.
- Kết quả mong đợi: màu chữ ba dạng bằng nhau (và bằng lưới SQL nếu đọc được).
- Ảnh: `out/VF-DSW-05-01.png` đến `out/VF-DSW-05-03.png`.

### VF-DSW-06 — Danh sách rỗng
- Yêu cầu: R1. Chế độ: `auto-ui`. Docker profile: `s3`.
- Các bước: tự tạo profile, seed bucket, kết nối; gõ ô tìm bucket không khớp; chụp nhãn rỗng (và nhãn "không profile" nếu có).
- Kết quả mong đợi: các nhãn rỗng cùng màu và cỡ chữ.
- Ảnh: `out/VF-DSW-06-01.png`, `out/VF-DSW-06-02.png` (ảnh 02 chỉ khi có nhãn không profile).

### VF-DSW-07 — Dải chia sidebar/vùng tab của SQL và S3
- Yêu cầu: R1, Q18. Chế độ: `auto-ui`. Docker profile: `db`, `s3` (không cần profile hay kết nối: chỉ đo bố cục).
- Các bước: mỗi theme (sáng, tối) ở cỡ vừa, vào SQL rồi S3; lấy `role=separator` `aria-orientation=horizontal` đang hiện, đo và ghi annotation `Q18 dải sidebar ...`; kéo dải sang phải 100px, thả ra.
- Kết quả mong đợi: dải rộng 1px, nền `--ds-hairline` khác nền body, không thumb; sau khi kéo sidebar rộng thêm (dải dịch > 50px) và giữ độ rộng sau khi thả.
- Ảnh: `out/VF-DSW-07-01.png` đến `-04` (sáng: SQL, S3; tối: SQL, S3).

## Cách chạy

Chạy từ `frontend/` sau khi verifier bật Docker profile `s3`, `db`:

```powershell
$env:E2E_DIR = '../sprints/sprint-22/verify/design_workspaces'
node_modules/.bin/playwright test
```

Chạy một case: thêm `-g "VF-DSW-04"`. Thiếu `E2E_S3_*` hoặc DB thì case liên quan skip kèm lý do.

## Kết quả

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-DSW-01 | ĐẠT | out/VF-DSW-01-01.png, out/VF-DSW-01-02.png | vòng 8 |
| VF-DSW-02 | ĐẠT | out/VF-DSW-02-01.png đến out/VF-DSW-02-12.png | vòng 8 |
| VF-DSW-03 | ĐẠT | out/VF-DSW-03-01.png, out/VF-DSW-03-02.png | vòng 8 |
| VF-DSW-04 | ĐẠT | out/VF-DSW-04-01.png đến out/VF-DSW-04-08.png | vòng 10. Q2 dải editor/kết quả (SqlTabDetail, y=696): 1563x2, viền trên/dưới 1px đúng màu --ds-hairline (sáng rgb(224,224,224), tối rgb(66,66,69)), 1 thumb chấm kéo. |
| VF-DSW-05 | ĐẠT | out/VF-DSW-05-01.png, out/VF-DSW-05-02.png, out/VF-DSW-05-03.png | vòng 8 |
| VF-DSW-06 | ĐẠT | out/VF-DSW-06-01.png | vòng 8; không có nhãn "không profile" nên không có ảnh 02. |
| VF-DSW-07 | ĐẠT | out/VF-DSW-07-01.png đến out/VF-DSW-07-04.png | vòng 10. F6 dải sidebar SQL và S3 rộng 1px (cao 1035), nền = --ds-hairline (sáng rgb(224,224,224), tối rgb(66,66,69)), không thumb (0), kéo được. |

Chạy ngày 2026-12-21, log: logs/design_workspaces/039-verifier.md
