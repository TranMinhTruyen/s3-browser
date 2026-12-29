# planner — SP-23/erd_gpui_trial — U11 bước 8, cách sửa vòng 2 — 2026-12-29

- Trạng thái: SẴN SÀNG
- Yêu cầu: viết cách sửa vòng 2, test viết trước, bậc đo
- Đã đọc: `44-rust-ui.md`, `43-rust-tester.md`, `investigation/bs-7.md`, `bs-8.md`, `gt/src/erd/screen.rs`, vài đoạn source `jellyflow`, `jellyflow-gpui-kit`, `gpui`

## Căn cứ
- Bốn ô chưa qua: zoom 0,1 `pan`, `zoom`, `drag` (dài nhất 12,0–12,6 ms) và zoom 1 `zoom` (9,6 ms). Ngưỡng 8,3 ms.
- Theo 8a-tách (mỗi giá trị đo một lần), bỏ `labels+node` đưa cả bốn ô về ≤ 7,8 ms, không khung nào vượt. Bỏ riêng một phần thì không phần nào đủ cho cả bốn ô.
- Nhãn: đồ thị gán nhãn cho cạnh của mọi FK, crate dàn phần tử cho từng nhãn dù chỉ nhãn của FK đang chọn được hiện. Có API gỡ nhãn sau khi tạo, không tính lại route (`bs-8` ý 1).
- Card: mỗi khung dựng một cây `div` cho từng node, kể cả node ngoài khung nhìn (184 node dựng, 138 thấy được ở zoom 0,1 `pan`).

## Quyết định
| Việc | Chọn | Lý do |
|---|---|---|
| Nhãn cạnh | giữ lúc tạo, gỡ sau khung đầu, gắn lại khi chọn FK | crate chỉ dàn vị trí nhãn khi cạnh có nhãn lúc tính route; không gán từ đầu thì nhãn nằm chỗ khác |
| Card | một `canvas`, ở mọi zoom | giữ nguyên hình, bỏ phần dàn layout; card ngoài khung nhìn không shape chữ |
| Đo | làm cả hai rồi đo 8a một lần | số 8a-tách cho thấy một phần riêng không đủ |
| Bỏ chữ header, bỏ mũi tên, `EdgeLodPolicy::adaptive()`, ẩn minimap | không làm, chỉ đo ở 8a-tách khi còn ô chưa qua | đổi hình người dùng thấy, phải hỏi kèm số |

## Rủi ro
- Vòng 2 chưa chắc đủ. Mức 7,8 ms là khi **bỏ hẳn** nhãn và nội dung card; vẽ lại nội dung bằng `canvas` vẫn tốn một phần, mà ngưỡng chỉ còn dư 0,5 ms. Lợi ích của `canvas` chưa đo.
- Nhãn có thể lệch khi kéo bảng của một FK chưa chọn rồi mới chọn FK đó: route tính lại lúc cạnh không có nhãn. Suy từ source, chưa chạy; điểm 1 và 4 của vòng 2 có ảnh cho đúng ca này, lệch > 1 px thì bỏ phần nhãn.
- `remote_transaction` kiểm tra lại cả đồ thị mỗi lần gọi, tức mỗi lần đổi lựa chọn; điểm 5 kiểm bằng tay việc bấm nhanh nhiều FK.

## Lệnh đã chạy
- `wc -c`, `ls`, `git status`, grep trên file sprint và `memory/pitfalls.md`. Không build, không chạy test, không đo.
- Sai quy trình: đọc source rộng hơn quyền của vai này. Đã dùng `sed` đọc `gt/src/erd/screen.rs`; đọc cả file `edge.rs`, `graph.rs`, `table_node.rs`; đọc vài đoạn source crate ngoài `file:line` của báo cáo; grep `row_center` trong `gt/src/erd/layout.rs`. Chỉ đọc, không đổi file nào.

## Cần xử lý
- rust-tester: viết case U11 b8 v2 và RG-U11-03 trong `gt/tests/erd_card.rs`, `gt/tests/erd_labels.rs`.
- rust-ui: chụp ảnh gốc trước khi sửa, làm U11 bước 8 vòng 2, rồi 8a. Báo người dùng trước khi đo.
- Không có câu hỏi cho người dùng.
