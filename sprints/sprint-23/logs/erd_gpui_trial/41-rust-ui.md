# rust-ui — SP-23/erd_gpui_trial — U11 đo tổ hợp tắt phần vẽ (ý 7 log 40) — 2026-12-29

- Trạng thái: XONG; không sửa hiệu năng, bước 8 chưa làm
- Phản hồi log: 40-planner.md

## Thiết kế
- Chỉ code tạm, đã bỏ: như bước 7 (log 39), `ERD_OFF` nhận thêm tổ hợp nối bằng `+`. Không đổi code production.

## Cách đo
- Như bước 7: chỉ bản thử, release, vị trí bảng `out/smooth/20261229-222128/positions-2000-1.json`, mỗi lần 601 khung, ngưỡng 8,3 ms. 38/38 lần, khoảng 4 phút (23:05–23:09). Dữ liệu: `out/split41/`.
- `a`, `b` (đầu và cuối, không tắt gì, sáu ô) để kiểm trôi; `minimap` chỉ hai ô drag; bốn tổ hợp ở sáu ô, mỗi tổ hợp một lần.
- Cửa sổ ở trước: lấy mẫu mỗi 0,5 s, mỗi lần chỉ lệch nhiều nhất 1–2 mẫu (lúc process mới mở).
- `edges` bỏ cạnh khỏi canvas nên khi `minimap` đã ẩn, `minimap+edges` là tắt cạnh trên canvas chính.

## Kết quả
### draw toàn lần: trung vị/p95/max, số khung > 8,3

| Lần | 0.1 pan | 0.1 zoom | 0.1 drag | 1 pan | 1 zoom | 1 drag |
|---|---|---|---|---|---|---|
| a | 10.3/12.4/16.4 (601) | 9.5/12.2/18.2 (483) | 9.7/12.3/15.0 (601) | 7.5/8.7/13.0 (62) | 7.4/10.4/14.7 (193) | 6.7/8.4/11.2 (34) |
| minimap | - | - | 5.8/7.3/9.8 (6) | - | - | 2.8/3.6/5.2 (0) |
| minimap+node | 4.1/5.4/8.6 (1) | 3.6/5.1/8.0 (0) | 4.2/5.0/6.3 (0) | 1.4/2.5/3.8 (0) | 1.4/2.3/4.5 (0) | 1.6/2.5/3.5 (0) |
| minimap+chrome | 4.8/6.9/9.7 (8) | 3.9/5.9/10.2 (1) | 5.0/6.3/9.2 (3) | 1.7/2.9/4.4 (0) | 2.0/4.4/7.2 (0) | 1.7/2.5/5.0 (0) |
| minimap+node+chrome | 3.0/4.1/5.6 (0) | 2.6/3.8/5.4 (0) | 3.2/3.9/5.1 (0) | 0.4/0.7/1.4 (0) | 0.4/0.7/1.5 (0) | 0.6/1.1/1.6 (0) |
| minimap+edges | 3.9/5.0/6.7 (0) | 3.5/5.5/9.9 (1) | 3.9/5.3/7.6 (0) | 2.5/4.0/5.8 (0) | 2.9/5.2/8.8 (1) | 2.6/3.8/5.8 (0) |
| b | 10.3/12.6/17.1 (601) | 9.3/12.5/17.4 (474) | 10.1/12.0/14.5 (601) | 7.5/9.2/11.9 (77) | 7.4/10.3/16.0 (185) | 6.4/8.1/11.0 (24) |

### trung vị từng pha: request_layout/prepaint/paint; node, hàng (trung vị)

| Lần | 0.1 pan | 0.1 zoom | 0.1 drag | 1 pan | 1 zoom | 1 drag |
|---|---|---|---|---|---|---|
| a | 0.2/2.9/6.3; 184,0 | 0.2/2.5/6.1; 129,0 | 0.3/2.5/6.0; 200,0 | 0.3/1.6/4.8; 6,128 | 0.3/1.9/4.5; 5,87 | 0.2/1.1/4.6; 6,117 |
| minimap | - | - | 0.4/2.8/2.4; 200,0 | - | - | 0.3/1.4/0.9; 6,117 |
| minimap+node | 0.2/2.1/1.6; 184,0 | 0.2/1.8/1.4; 129,0 | 0.3/2.2/1.5; 200,0 | 0.2/0.6/0.5; 6,0 | 0.2/0.6/0.5; 5,0 | 0.3/0.7/0.5; 6,0 |
| minimap+chrome | 0.1/2.6/2.0; 184,0 | 0.1/2.1/1.7; 129,0 | 0.2/2.6/2.1; 200,0 | 0.1/0.9/0.6; 6,128 | 0.1/1.3/0.5; 5,87 | 0.1/0.8/0.6; 6,117 |
| minimap+node+chrome | 0.1/1.5/1.3; 184,0 | 0.1/1.3/1.2; 129,0 | 0.1/1.7/1.3; 200,0 | 0.1/0.1/0.2; 6,0 | 0.1/0.1/0.2; 5,0 | 0.1/0.2/0.2; 6,0 |
| minimap+edges | 0.2/2.5/1.0; 184,0 | 0.2/2.2/0.8; 129,0 | 0.2/2.5/1.0; 200,0 | 0.2/1.4/0.7; 6,128 | 0.2/1.8/0.6; 5,87 | 0.3/1.4/0.7; 6,117 |
| b | 0.2/2.8/6.3; 184,0 | 0.2/2.5/5.9; 129,0 | 0.3/2.6/6.4; 200,0 | 0.3/1.7/4.7; 6,128 | 0.3/1.8/4.5; 5,87 | 0.3/1.2/4.1; 6,117 |

## Đọc số
- `a`/`b` lệch trung vị draw ≤ 0,4 ms; khớp `a`/`b` của log 39 trong 0,3 ms.
- `minimap` ở drag: 9,7–10,1 -> 5,8 ms (zoom 0,1), 6,4–6,7 -> 2,8 ms (zoom 1); còn 6 khung > 8,3 ở 0,1 drag (max 9,8).
- `minimap+node+chrome`: 0 khung > 8,3 ở cả sáu ô, max ≤ 5,6 ms. Là tổ hợp duy nhất đạt max ≤ 8,3 ở mọi ô.
- `minimap+node`: p95 ≤ 5,4; 1 khung > 8,3 (0,1 pan, max 8,6).
- `minimap+edges`: p95 ≤ 5,5; 2 khung > 8,3 (0,1 zoom max 9,9; 1 zoom max 8,8).
- `minimap+chrome`: p95 ≤ 6,9; 12 khung > 8,3 (0,1 pan 8, 0,1 zoom 1, 0,1 drag 3), max 10,2.
- Mỗi tổ hợp chỉ đo một lần: chênh 1–2 khung > 8,3 chưa đủ để xếp hạng.

## Kiểm tra
- Bỏ code tạm: `git diff tools/erd-gpui-trial/src` rỗng; build lại release PASS, 0 warning.
- `s3b-check verify --only ui --base bcf8c200`: ĐẠT (fmt, clippy, test). Một CẢNH BÁO "Test cũ không bị sửa" ở hai file test frontend trong commit WIP, không do task này.

## Báo cho planner
- Số ở bảng trên, cho ý 7 của log 40. Cả bốn tổ hợp đều đưa p95 mọi ô dưới 8,3; chỉ `minimap+node+chrome` đưa max mọi ô dưới 8,3.
