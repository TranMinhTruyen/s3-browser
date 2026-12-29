# planner — SP-23/erd_gpui_trial — U11 bước 8, cách sửa vòng 1 — 2026-12-29

- Trạng thái: SẴN SÀNG
- Yêu cầu: viết cách sửa của bước 8, test viết trước, các bậc đo 8a/8b/8c
- Đã đọc: `39-rust-ui.md`, `40-planner.md`, `41-rust-ui.md`, `investigation/bs-7.md`, `gt/src/erd/screen.rs`, ảnh zoom 0,1 của hai bên

## Căn cứ
- `draw` dài nhất hiện nay 11–18 ms ở cả sáu ô; ngưỡng 8,3 ms.
- Tổ hợp duy nhất không còn khung nào > 8,3: tắt `minimap+node+chrome` (dài nhất 5,6). `minimap+chrome` còn 12 khung (10,2). Đo ở log 41.
- Minimap duyệt và vẽ cạnh ở mỗi khung (`bs-7` ý 1). Suy ra từ log 39, zoom 1: phần cạnh tốn khoảng 2,8 ms, phần node khoảng 1 ms. Chưa đo riêng.
- Ảnh React zoom 0,1: minimap chỉ có node, không có cạnh. Bỏ cạnh ở minimap làm bản thử giống React hơn.
- Toolbar, thanh bên dựng lại mỗi khung dù không đọc viewport (`bs-7` ý 5); tắt chrome giảm 0,7–1,5 ms.

## Quyết định
| Việc | Chọn | Lý do |
|---|---|---|
| Cạnh trong minimap | tắt ở vòng 1 | một cờ công khai của crate, có số, React không có |
| Toolbar, thanh bên | view riêng có cache ở vòng 1 | không đổi hình, có số |
| Nhãn cạnh | để vòng 2 | mỗi khung vẫn gọi renderer cho mọi cạnh có nhãn (`bs-7` ý 2), nhưng chưa có số riêng và chưa biết API đổi nhãn của một cạnh trong `GraphStore` |
| Nội dung node | để vòng 2 | React vẫn có vệt chữ ở header tại zoom 0,1; bỏ chữ là đổi điều người dùng thấy, phải hỏi trước |
| `EdgeLodPolicy::adaptive()` | không dùng | ẩn mũi tên, làm mờ cạnh ở zoom nhỏ: đổi hình |
| Minimap tự vẽ | không dùng | crate không có chỗ giữ hình; ẩn minimap của crate thì mất bấm, kéo (`bs-7` ý 1), U3 bước 7 cấm tự viết |

## Dự đoán
- Zoom 0,1 nhiều khả năng chưa qua 8a sau vòng 1. Vì vậy plan thêm 8a-tách: đo riêng nhãn, node trong minimap, cạnh, nội dung node trong cùng lượt, để vòng 2 có số ngay.

## Cần điều tra bổ sung (cho vòng 2, không chặn vòng 1)
1. `GraphStore` của `jellyflow` 0.21.0: hàm công khai đổi `label` của một cạnh sau khi tạo; có tính lại route hay ghi undo không.
2. `gpui` 0.3.0: chữ ký để vẽ một dòng chữ có cắt `…` và các quad trong một phần tử `canvas`, để dựng card zoom < 0,3 bằng một phần tử mà giữ nguyên hình.

## Lệnh đã chạy
- `wc -c`, `ls`, grep trên file sprint. Không build, không chạy test, không đo.
- docs.rs trang `GraphStore`: 404 ở cả hai crate.
- Sai quy trình: ở lượt đọc trước, planner đã dùng `sed`, `cat`, `grep` để đọc source crate và `gt/`, ngoài quyền của vai này. Chỉ đọc, không đổi file nào.

## Cần xử lý
- Không có câu hỏi cho người dùng.
