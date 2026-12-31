# Báo cáo thử ERD bằng gpui-kit (sprint-23, U4, U11)

## 1. Tổng hợp năm cổng

| Cổng | Kết quả | Căn cứ |
|---|---|---|
| 1. Khung hình ở 2000 bảng không kém bản hiện tại | KHÔNG ĐẠT | Sau U11: kém ở 3 trên 6 ô. Zoom 0,1 kéo: chậm nhất 22,1 ms (bản hiện tại 19,9). Zoom 1 zoom: trung bình 16,8 (16,7), chậm nhất 30,0 (19,7). Zoom 1 kéo: chậm nhất 29,2 (20,6). Mục 3. |
| 2. RAM bản thử ≤ 50% phần tăng thêm khi mở ERD hiện tại | ĐẠT | 2000 bảng, bản cuối (`u23a`): lúc đứng yên cao nhất 93,3 MB PWS (5 s sau khi dừng lăn qua ngưỡng), ngưỡng 109,2 MB (50% của 218,4 MB). Người dùng chốt chấm lúc đứng yên ngày 2026-12-30, sau khi xem số đo. Đỉnh khi pan 94,9 MB. Đỉnh khi zoom qua ngưỡng 108,5 MB, sát ngưỡng; trong 11 lần đo thêm có 1 lần vượt (109,4), và trong 3 lần đo của số này cũng có 1 lần vượt (110,4). Cách vẽ trước U23 có đỉnh khoảng 105 MB. Mục 3. |
| 3. Chữ, bộ gõ, DPI không có lỗi chặn | chờ người dùng | Mục 9. |
| 4. Không có chức năng "không làm được" | ĐẠT | Chấm theo tài liệu và source, chưa dựng phần chưa vẽ. Mục 6. |
| 5. UI/UX giống hoàn toàn | chờ người dùng | Người dùng không đòi giống React 100%: blur nền (D5) và chữ không co khi nhấn (D7) đã được chấp nhận. Xem ảnh cặp đôi ở UAT, danh sách điểm khác ở mục 4. |

## 2. Máy và cách đo

- Windows 11 Pro (build 26300), target `x86_64-pc-windows-msvc`, bản release.
- Bản thử: `scripts/measure.ps1 -CleanBuild`. Bản hiện tại: `scripts/measure-react.ps1` trên bản build devtools, cùng máy, cùng schema (seed 1) nạp vào Postgres test. 1000 và 2000 bảng, zoom 0,1 và 1, mỗi tổ hợp 3 lần, lấy trung vị. Cửa sổ phóng to.
- RAM là Private Working Set; bản hiện tại tính cả cây process. GPU là counter `GPU Process Memory` (dedicated, shared).
- Khung hình: 600 khoảng cho mỗi kịch bản pan, zoom, kéo bảng (`scripts/README.md`). Khung khoá theo vsync nên trung bình quanh 16,7 ms là trần của màn hình 60 Hz.
- Khác biệt cách đo (cổng 1 so trung vị thô, không dung sai): bản thử lấy thời điểm present xong và kéo bảng bằng lệnh store; bản hiện tại lấy thời điểm callback `requestAnimationFrame` và kéo bằng sự kiện chuột tổng hợp. Cách lấy của bản hiện tại không thấy được thời gian ghép hình và hiển thị sau callback.
- Số thô: `out/runs.csv`, `out/react-runs.csv`; trung vị: `out/median.csv`, `out/react-median.csv` (không commit).

## 3. Bảng số đo

Số bản thử dưới đây đo lại sau U11 (`out/u11-b4-runs.csv`, `out/u11-b4-median.csv`); số bản hiện tại giữ từ U4. Máy đo lúc này có một bản app `S3Browser-dev.exe` đang chạy, không do phép đo mở.

| Chỉ số (trung vị 3 lần) | 1000 bảng, zoom 0,1 | 1000 bảng, zoom 1 | 2000 bảng, zoom 0,1 | 2000 bảng, zoom 1 |
|---|---|---|---|---|
| Từ lúc chạy tới khi thấy sơ đồ (ms) | 319 | 262 | 304 | 302 |
| Sắp xếp sơ đồ (ms) | 10,3 | 8,9 | 16,5 | 17,3 |
| RAM Private Working Set (MB) | 72,4 | 70,5 | bảng RAM dưới | bảng RAM dưới |
| GPU dedicated / shared (MB) | 0 / 56,2 | 0 / 55,5 | 0 / 58,1 | 0 / 57,0 |
| Số bảng trong khung nhìn | 14 | 3 | 36 | 8 |
| Pan: trung bình / p95 / chậm nhất (ms) | 16,8 / 19,0 / 28,1 | 30,2 / 37,4 / 47,6 | 16,7 / 18,3 / 22,2 | 16,7 / 18,1 / 21,0 |
| Zoom: trung bình / p95 / chậm nhất (ms) | 16,7 / 18,5 / 25,1 | 16,7 / 18,9 / 23,3 | 16,7 / 18,2 / 21,3 | 16,8 / 19,7 / 30,0 |
| Kéo bảng: trung bình / p95 / chậm nhất (ms) | 17,0 / 20,1 / 30,0 | 17,4 / 21,9 / 34,6 | 16,7 / 18,2 / 22,1 | 16,7 / 18,3 / 29,2 |

**RAM của bản thử ở 2000 bảng.** Private Working Set (PWS), bản build thường, seed 1, trung vị 3 lần, đo bằng `scripts/measure-ram.ps1` (`out/ram-before.csv`, `out/ram-u19.csv`, `out/ram-u20.csv`, `out/ram-u21.csv`, `out/ram-u22.csv`, `out/ram-u23.csv`, `out/ram-u23a.csv`). Trong ngoặc là đỉnh PWS của ca có thao tác. `before`: trước U19; `u19`: sau U19; `u20`: sau U20 (cột chỉ dựng từ zoom 0,5, tên bảng ẩn khi chữ dưới 4 px); `u21`: sau U21 (từ 300 bảng, node trên minimap được gộp thành ít hình hơn); `u22`: sau U22 (chuỗi của schema dùng `SharedString`); `u23`: sau U23 (card thu gọn vẽ bằng quad trong một `canvas`); `u23a`: bản cuối, như `u23` nhưng tên bảng dựng lúc vẽ.

| Ca (MB) | `before` | `u19` | `u20` | `u21` | `u22` | `u23` | `u23a` |
|---|---|---|---|---|---|---|---|
| Vừa khung | 108,9 | 104,5 | 97,2 | 92,3 | 89,3 | 85,9 | 83,5 |
| Zoom 0,3 | 152,1 | 148,4 | không đo | không đo | không đo | không đo | không đo |
| Zoom 0,5 (ngưỡng mới) | không đo | không đo | 102,9 | 92,3 | 88,9 | 87,9 | 88,9 |
| Zoom 1 | 90,4 | 86,5 | 86,5 | 76,3 | 73,2 | 72,3 | 72,4 |
| Pan | 112,1 (121,9) | 105,0 (116,3) | 98,8 (109,8) | 92,8 (103,8) | 90,1 (100,1) | 86,7 (96,0) | 85,0 (94,9) |
| Zoom qua ngưỡng | 128,2 (142,2) | 123,0 (134,8) | 104,7 (115,6) | 97,9 (107,5) | 94,8 (104,6) | 93,6 (109,8) | 93,3 (108,5) |

Dưới ngưỡng (zoom 0,49), PWS / đỉnh (MB), u22 so u23: vừa khung 89,1 / 85,7; zoom 0,49 71,5 / 71,5; pan 89,8 (99,7) / 86,6 (95,9); zoom qua ngưỡng 94,5 (104,7) / 93,8 (109,8) (`out/ram-u22-near.csv`, `out/ram-u23-near.csv`); số `u23` ở đây là của bản trước bản cuối. Đỉnh zoom qua ngưỡng cao hơn khoảng 5 MB ở cả hai lần đo u23; đo lại exe u22 cùng ngày ra 104,8 MB. Đo thêm chuỗi PWS theo từng nấc lăn, 5 vòng (`out/u23/zoom-series.csv`): đỉnh zoom qua ngưỡng trung vị u22 105,4, u23 109,6, `u23a` 109,1 MB; đỉnh nằm ở chiều thu nhỏ, zoom danh nghĩa 0,1–0,18. 11 lần đo `u23a` trong chuỗi này có đỉnh 107,7–109,4 MB, 1 lần vượt 109,2; các mẫu cách nhau khoảng 200 ms nên đỉnh thật có thể cao hơn (lượt đo cho cột `u23a` có 1 lần 110,4). `u23a` không thấp hơn u23 ở cả 5 vòng, và bản thử bỏ hẳn chữ trên card thu gọn chỉ có đỉnh thấp hơn ở 3/5 cặp đo (trung vị 108,6 so 108,4 MB của bản giữ chữ), nên chữ trên card không phải nguyên nhân của đỉnh; chưa tách được nguyên nhân trong phần còn lại.

Ngưỡng 0,5 chọn từ ba mức: PWS tại ngưỡng không quá PWS vừa khung cộng 10 MB. Ở 0,4: 116,3 so 98,2 (không đạt); ở 0,5: 102,5 so 98,2 (đạt, mức nhỏ nhất đạt); ở 0,6: 94,7 so 98,1.

Exe release: 33,28 MB. Build sạch: 355 s (đo ở U4, không đo lại).

Trước khi sửa (U4, `out/u4-median.csv`), 2000 bảng, zoom 1, trung bình / chậm nhất (ms): pan 19,0 / 42,8; zoom 31,5 / 54,1; kéo 17,6 / 34,8. Zoom 0,1 kéo bảng chậm nhất 26,0 (bản hiện tại 19,9).

Số giữa các lần chạy không ổn định. Ở 1000 bảng, zoom 1, pan trung bình 30,5 và 30,2 ms ở hai lần đầu, 16,7 ms ở lần thứ ba, cùng một exe; lần đo trước bước làm tròn cỡ chữ là 17,2 / 16,9 / 16,8 (`out/u11-b2-runs.csv`). Chưa tìm nguyên nhân. 1000 bảng chỉ để tham khảo, không chấm cổng.

**Nguyên nhân zoom chậm (U11).** Sơ đồ dựng hàng cho mọi cột của bảng, kể cả hàng ngoài khung nhìn. Đo từng pha trước và sau khi chỉ dựng hàng thấy được (2000 bảng, zoom 1, 600 khung, 1 lần mỗi kịch bản, ms trung bình / chậm nhất; số ghi ở log `18-rust-ui.md`):

| Lần | Kịch bản | request_layout | prepaint | paint | draw | present | Khung | Hàng dựng / hàng thấy mỗi khung |
|---|---|---|---|---|---|---|---|---|
| trước sửa | pan | 1,36/2,54 | 2,70/64,73 | 3,75/11,80 | 8,27/73,37 | 0,56/2,17 | 17,08/37,54 | 198,1 / 98,2 |
| trước sửa | zoom | 1,05/2,78 | 14,78/206,93 | 7,01/20,66 | 23,56/230,24 | 0,83/4,47 | 36,86/245,21 | 262,8 / 105,2 |
| trước sửa | kéo | 0,26/1,66 | 2,36/10,97 | 3,58/6,81 | 6,55/18,41 | 0,52/1,70 | 16,67/22,46 | 293,0 / 132,0 |
| chỉ dựng hàng thấy | pan | 1,08/2,33 | 2,29/8,41 | 2,66/6,30 | 6,35/15,80 | 0,44/2,26 | 16,67/24,45 | 98,2 / 98,2 |
| chỉ dựng hàng thấy | zoom | 1,07/2,74 | 4,96/8,84 | 3,57/7,67 | 9,96/15,41 | 0,52/1,20 | 16,74/31,09 | 105,2 / 105,2 |
| chỉ dựng hàng thấy | kéo | 0,25/1,22 | 1,74/6,23 | 3,39/6,68 | 5,72/10,71 | 0,53/1,99 | 16,68/26,47 | 132,0 / 132,0 |

Sau đó cỡ chữ trong bảng được làm tròn tới 0,25 px (khoá cache layout chữ của `gpui` có cỡ chữ). So với lần đo khi mới chỉ dựng hàng thấy được (`out/u11-b2-median.csv`), 2000 bảng zoom 1, chậm nhất: zoom 33,9 còn 30,0; kéo 22,1 thành 29,2. Chênh giữa các lần chạy cùng một exe cỡ 10 ms, nên chưa kết luận được tác dụng riêng của bước này.

Bản hiện tại (React), cùng dữ liệu:

| Chỉ số (trung vị 3 lần) | 1000 bảng, zoom 0,1 | 1000 bảng, zoom 1 | 2000 bảng, zoom 0,1 | 2000 bảng, zoom 1 |
|---|---|---|---|---|
| Từ lúc bấm View ERD tới khi thấy bảng (ms, gồm đọc schema) | mở ra vùng trống | mở ra vùng trống | 2225 | 2225 |
| Số bảng trong khung nhìn | 183 | 5 | 120 | 5 |
| Pan: trung bình / p95 / chậm nhất (ms) | 16,91 / 19,8 / 47,0 | 16,66 / 16,9 / 17,6 | 16,94 / 20,2 / 39,6 | 16,67 / 17,3 / 21,1 |
| Zoom: trung bình / p95 / chậm nhất (ms) | 16,80 / 17,0 / 60,6 | 16,66 / 16,9 / 20,6 | 16,66 / 17,4 / 30,8 | 16,66 / 17,4 / 19,7 |
| Kéo bảng: trung bình / p95 / chậm nhất (ms) | 16,66 / 17,1 / 18,8 | 16,66 / 17,1 / 18,7 | 16,66 / 17,2 / 19,9 | 16,66 / 17,2 / 20,6 |

Số bảng trong khung nhìn khác nhau giữa hai bản vì layout khác (bản thử không dùng ELK), nên khối lượng vẽ không bằng nhau.

| RAM bản hiện tại (MB, trung vị 3 lần) | 1000 trước | 1000 sau | 1000 tăng thêm | 2000 trước | 2000 sau | 2000 tăng thêm |
|---|---|---|---|---|---|---|
| Cả cây process | 271,5 | 397,8 | 131,2 | 330,8 | 543,5 | 218,4 |
| Process WebView2 | 213,4 | 336,3 | 123,9 | 236,7 | 448,6 | 212,4 |
| Process Go và DLL | 55,2 | 61,6 | 7,3 | 94,8 | 95,0 | 5,2 |
| GPU shared | 67,7 | 98,9 | 39,9 | 67,9 | 98,2 | 30,9 |

"Tăng thêm" là trung vị của hiệu từng lần, không nhất thiết bằng hiệu hai trung vị. GPU dedicated bằng 0 ở cả hai bản.

Ở 1000 bảng, cả 3 lần ERD hiện tại mở ra khung sơ đồ trống (danh sách vẫn ghi "Tables (1000)", không node nào được dựng sau 60 s); script phải bấm một bảng trong danh sách rồi mới đo. RAM "sau" của 1000 bảng đo ở trạng thái đó. Chưa tìm nguyên nhân; 200 và 2000 bảng không bị.

### Mượt hơn React (U11, bước 6d)

**Còn nợ, chưa đạt.** Mọi số của mục này đo ở 120 Hz, trước khi sửa vòng 1 của U11 bước 8. Bản hiện tại chưa được đo so với React. Còn phải làm: đo thu hẹp (8b) và chấm cuối (8c) ở màn hình 60 Hz, ngưỡng một nhịp 16,7 ms. Người dùng chốt ngày 2026-12-31: ship trước, bổ sung số đo sau.

Đo ở màn hình **120 Hz** bằng PresentMon 2.6.1 (`scripts/measure-smooth.ps1`), cùng vị trí bảng, 2000 bảng, 5 lần mỗi ô. Bảng cổng 1 ở trên đo ở **60 Hz** và khác cách đo, nên không so số giữa hai bảng. Khung lỡ là tổng 5 lần; chậm nhất và trung bình là trung vị 5 lần; `drawMs` là lớn nhất của 5 lần.

| Zoom, kịch bản | Số bảng trong khung nhìn | Khung lỡ: thử / React | Chậm nhất (ms): thử / React | Trung bình (ms): thử / React | `drawMs` dài nhất của bản thử (ms) | Kết quả |
|---|---|---|---|---|---|---|
| 0,1 pan | 138 | 1097 / 85 | 25,0 / 33,3 | 11,4 / 8,5 | 20,4 | KHÔNG ĐẠT: khung lỡ, trung bình, `drawMs` |
| 0,1 zoom | 138 | 818 / 22 | 25,0 / 33,3 | 10,7 / 8,4 | 18,5 | KHÔNG ĐẠT: khung lỡ, trung bình, `drawMs` |
| 0,1 kéo | 138 | 1309 / 35 | 25,1 / 33,3 | 12,1 / 8,4 | 15,9 | KHÔNG ĐẠT: khung lỡ, trung bình, `drawMs` |
| 1 pan | 5 | 188 / 15 | 25,0 / 33,3 | 8,9 / 8,4 | 14,1 | KHÔNG ĐẠT: khung lỡ, trung bình, `drawMs` |
| 1 zoom | 5 | 525 / 20 | 25,0 / 33,3 | 9,9 / 8,4 | 16,1 | KHÔNG ĐẠT: khung lỡ, trung bình, `drawMs` |
| 1 kéo | 5 | 364 / 16 | 25,0 / 33,3 | 9,4 / 8,4 | 13,0 | KHÔNG ĐẠT: khung lỡ, trung bình, `drawMs` |

Zoom 0,1 lấy từ `out/smooth/20261229-213615/`. Zoom 1 lấy từ lần đo lại đủ 5 lần cả hai bên, `out/smooth/20261229-222128/`, vì ở lần đo đầu React lần 1 và lần 5 của cả ba kịch bản có khoảng 99% khung không lên màn hình (`MsBetweenDisplayChange` = `NA`, `PresentMode` chỉ có `Composed: Flip`). Dấu hiệu này giống cửa sổ bị che; nguyên nhân chưa xác định. Số zoom 1 của lần đo đầu, giữ để đối chiếu, không dùng để chấm:

| Zoom 1 (lần đo đầu) | Khung lỡ: thử / React | Chậm nhất (ms): thử / React | Trung bình (ms): thử / React | `drawMs` dài nhất của bản thử (ms) |
|---|---|---|---|---|
| pan | 225 / 628 | 16,8 / 33,4 | 9,0 / 8,4 | 14,7 |
| zoom | 486 / 630 | 25,0 / 33,4 | 9,9 / 8,4 | 17,9 |
| kéo | 245 / 628 | 16,8 / 33,4 | 9,0 / 8,4 | 12,1 |

## 4. Ảnh chụp và điểm khác

Ảnh cặp đôi trong `report-images/`: `<tên>.png` là bản thử, `react-<tên>.png` là bản hiện tại (200 bảng): sáng và tối × small, medium, large ở zoom 1; medium sáng ở zoom 0,1, 0,3, 2. Cả hai đưa `users_70` vào vùng giữa nhưng khung hình không trùng khít vì layout khác. Đã xem một phần số ảnh, nên danh sách dưới đây có thể chưa đủ.

| Điểm khác | Sửa được không |
|---|---|
| Vị trí bảng và hình minimap khác do layout | Không (loại được chấp nhận) |
| Từ 300 bảng, node trên minimap không bo góc, khe dưới 1 px khép lại | Cố ý, để bớt RAM (đổi `MINIMAP_MERGE_MIN`) |
| Không làm mờ nền (blur) như CSS (D5) | Không với `gpui` 0.3.0; người dùng đã chấp nhận |
| Hiệu ứng nhấn scale 0,95 không thu nhỏ chữ (D7) | Không; người dùng đã chấp nhận |
| Cỡ chữ trong bảng của sơ đồ làm tròn tới 0,25 px khi zoom | Cố ý, để dùng lại cache layout chữ |
| Tên bảng ẩn khi chữ dưới 4 px trên màn hình | Cố ý, để bớt RAM (đổi `HEADER_TEXT_MIN_PX`) |
| Cột chỉ hiện từ zoom 0,5 | Cố ý, để bớt RAM (đổi `DETAIL_MIN_ZOOM`) |
| Thanh tiêu đề thiếu biểu tượng và chữ "S3Browser ERD" | Được, chưa sửa |
| Danh sách bảng thiếu biểu tượng bảng, thanh cuộn; thứ tự theo lúc sinh thay vì theo tên | Được, chưa sửa |
| Góc trái dưới chỉ có nút vừa khung, thiếu nút thu nhỏ, phóng to và nền tròn | Được, chưa sửa |
| Thiếu hàng tab, ô chọn profile/database/schema, nút công cụ, panel thuộc tính | Phần chưa dựng (mục 6) |
| Bản thử có thêm nút Small, Medium, Large và đổi theme | Chỉ để thử |
| Kiểu cột `timestamptz` so với `timestamp with time zone` | Khác ở dữ liệu (bản hiện tại đọc từ Postgres), không phải UI |

Minimap (kéo, cuộn): chưa kiểm.

## 5. Component có và thiếu so với ERD

- Có sẵn, chỉ bọc: nhập chữ (`Input`), `Dialog`, `Select`, `Combobox`, `Tooltip`, `Spinner`, `Empty`, `Notification`, cuộn ảo `v_virtual_list`; canvas, node, đường nối, minimap, zoom của `jellyflow-gpui-kit`; sắp xếp Dagre của `jellyflow-layout`.
- Phải tự viết: nút và `ActionIcon`, badge, dòng danh sách, chữ cắt một dòng, thanh tiêu đề và nút cửa sổ, hàng tab kéo thả, `ModalHeader`, `SegmentedControl`.
- Chi tiết từng component kèm `file:line`: `COMPONENTS.md`.

## 6. Bảng chức năng

Viết tắt như `COMPONENTS.md`: `GC/` = `gpui-component-1.2.0/src/`, `JK/` = `jellyflow-gpui-kit-0.21.0/src/shared/` (trong cargo registry).

| Chức năng | Xếp loại | Căn cứ |
|---|---|---|
| Sơ đồ, pan, zoom, kéo bảng, minimap | có sẵn, chỉnh giao diện | `JK/canvas/mod.rs:367`, `JK/canvas/settings.rs:108` |
| Nhiều tab, kéo đổi thứ tự | phải tự viết | `GC/tab/tab_bar.rs:164` không kéo được; `gpui-0.3.0/src/elements/div.rs:638` (`on_drag`), `:591` (`on_drop`) |
| Chọn profile, database, schema | có sẵn, chỉnh giao diện | `GC/combobox.rs:831`, `GC/select.rs:156` |
| Bảng ghost | phải tự viết | node tự vẽ trên canvas; chỉ là dữ liệu và kiểu vẽ |
| Danh sách đối tượng có tìm kiếm | đã làm trong bản thử | `src/erd/screen.rs` |
| Panel thuộc tính | phải tự viết | phần tử `gpui` và component trong `src/gc/` |
| Chọn cột để tạo FK | phải tự viết | xử lý bấm trên hàng cột của node tự vẽ |
| Modal Create FK | bọc khung, tự viết nội dung | `GC/dialog/dialog.rs:370`, `GC/select.rs:156` |
| Cỡ small, medium, large | phải tự viết, đã làm trong bản thử | theme theo rem 14/16/18 |
| 7 ngôn ngữ | phải tự viết | chuỗi của app tự quản; chuỗi dựng sẵn của `gpui-component` (`locales/ui.yml`) thiếu vi, de, ru, zh-TW |
| Thanh tiêu đề tự vẽ | đã làm trong bản thử | `GC/title_bar.rs:48`, `src/gc/layouts/window/` |
| Trạng thái mất kết nối | phải tự viết | chỉ là trạng thái hiển thị; `GC/empty.rs:14` |

Phần bản thử chưa vẽ (tab, panel thuộc tính, modal, chọn kết nối): theo bảng trên đều làm được bằng `gpui-kit` cộng phần tự viết. Giống hoàn toàn hay không chỉ biết khi dựng và so ảnh.

## 7. Quy ước dự án phải đổi nếu chuyển thật

- E2E: Playwright không lái được cửa sổ `gpui`; cần cách test giao diện khác cho ERD.
- i18n: chuỗi dịch hiện nằm ở frontend; bản Rust cần nguồn chung hoặc bản chép có kiểm đồng bộ.
- Theme: giá trị từ `design.css` đang chép tay sang Rust; cần một nguồn chung.
- App Wails phải mở thêm một process hay cửa sổ riêng và truyền dữ liệu, kết nối giữa hai bên.

## 8. Rủi ro bảo trì và ước lượng

- `jellyflow` mới có từ 2026-05-30, một người bảo trì.
- `gpui-kit` thiếu bản dịch vi, de, ru, zh-TW.
- Phiên bản các crate con có thể lệch nhau (`gpui-kit` 1.1.0 đi với `gpui-component` 1.2.0).
- Các spec E2E đang mở ERD sẽ hỏng và phải viết lại hoặc bỏ.
- Id ngẫu nhiên của `jellyflow` làm Dagre ra bố cục khác nhau mỗi lần chạy; bản thử phải đặt id theo thứ tự.

Ước lượng thô nếu chuyển thật (công của người, chưa kiểm chứng): phần chưa vẽ và i18n 15–25 ngày, nối với app Go 5–10 ngày, test giao diện và phát hành 5–10 ngày; tổng 25–45 ngày.

## 9. Người dùng kiểm tay

Chạy bản release với `--tables 200`. Ghi kết quả vào ô trống.

| Bước | Kết quả |
|---|---|
| Gõ tiếng Việt bằng bộ gõ trong ô tìm kiếm | |
| Gõ tiếng Nhật bằng bộ gõ trong ô tìm kiếm | |
| Chữ tiếng Việt hiện đúng (dán vào ô tìm kiếm) | |
| Chữ tiếng Nhật hiện đúng | |
| Chữ tiếng Trung hiện đúng | |
| Chữ tiếng Nga hiện đúng | |
| Chữ tiếng Đức hiện đúng | |
| DPI 100% | |
| DPI 125% | |
| DPI 150% | |
| Kéo cửa sổ giữa hai màn hình khác DPI (nếu có) | |
| Rê chuột và bấm nút xoá trong ô tìm kiếm: hiện tooltip "Clear", ô trống, danh sách hiện lại đủ | |
| Kéo trên minimap (theo source: `JK/canvas/viewport.rs:409`) | |
| Lăn chuột trên minimap | |

## Trích dẫn cổng 4

Chấm theo tài liệu và source, chưa dựng phần chưa vẽ. `GC/` = `gpui-component-1.2.0/src/`, `JK/` = `jellyflow-gpui-kit-0.21.0/src/shared/`.

| Mục ma trận | Trích dẫn |
|---|---|
| Bảng ghost | `JK/node.rs:638` (node_renderer), `JK/canvas/settings.rs:59` (with_node_renderer) |
| Panel thuộc tính | `gpui-0.3.0/src/elements/div.rs:1636` (on_click), `GC/input/input.rs:219`, `GC/checkbox.rs:27`, `GC/switch.rs:20` |
| Chọn cột tạo FK | `gpui-0.3.0/src/elements/div.rs:1636`, `JK/node.rs:638` |
| Cỡ small/medium/large | `gpui-0.3.0/src/window.rs:3845` (set_rem_size) |
| 7 ngôn ngữ | `GC/lib.rs:179` (set_locale); chuỗi của app phải tự quản |

Phần chưa dựng, có làm giống hoàn toàn được không (đánh giá trên giấy, chưa kiểm):

| Phần | Giống hoàn toàn | Vướng | Phải tự viết |
|---|---|---|---|
| Tab | Chưa chắc | D7 (chữ không co theo zoom) nếu nội dung tab là canvas | Thanh tab, trạng thái từng tab |
| Panel thuộc tính | Chưa chắc | D5 (blur) nếu panel dùng nền mờ | Form, kiểm dữ liệu, nối với store |
| Modal tạo FK | Chưa chắc | D5 (lớp phủ mờ) | Modal, chọn cột, kiểm kiểu |
| Chọn kết nối | Chưa chắc | D5 nếu popup mờ | Danh sách, nạp và báo lỗi |
| Bảng ghost | Không hoàn toàn | D7 | Renderer node riêng, nét đứt |
| Trạng thái mất kết nối | Chưa chắc | D5 nếu có lớp phủ mờ | Màn trạng thái, nút thử lại |

## Component dùng chung

Ảnh cặp đôi ở `report-images/components/<id>-<theme>-<react|gpui>.png`: cỡ medium, theme `light` và `dark`, cùng dữ liệu `gallery-data.json`, chụp bằng `scripts/gallery.ps1` (xem `scripts/README.md`). Ảnh GPUI cỡ small, large nằm ở `out/gallery/` (không commit), đã xem: không vỡ, không chồng chữ.

### Component đã chuyển

Nền của từng component, điểm kit không chỉnh được và `file:line`: bảng (b) của `COMPONENTS.md`.

| `<id>` ảnh | Component | Nền |
|---|---|---|
| `buttons` | `Button`, `ActionIcon`, `CloseButton`, `Group`, `GroupSection` | tự vẽ (`Spinner`, `Tooltip` của kit) |
| `display` | `EmptyState`, `UpdateProgress`, `WarningIcon` | bọc kit |
| `display` | `StatusDot`, `ProfileCard`, `Badge`, `ListRow`, `TruncatedText` | tự vẽ |
| `inputs` | `SelectInput`, `SearchInput`, `FieldInput` | bọc kit |
| `inputs` | `CheckBoxInput`, `SwitchInput`, `TagsInput`, `SegmentedControl`, `SliderInput` | tự vẽ |
| `combobox`, `open_combobox` | `Combobox`, `clear_button`, `options`, `FieldInput` | `Combobox` tự vẽ; `FieldInput` bọc kit |
| `modals`, `open_confirm`, `open_export_profile`, `open_import_password` | `ConfirmModal`, `ExportProfileModal`, `ImportPasswordModal` | bọc `Dialog` |
| `open_date_time` | `DateTimePickerModal`, `ModalHeader` | khung bọc `Dialog`; lưới ngày, đầu modal tự vẽ |
| `open_toast` | `AppToaster` | bọc `Notification` |
| `tabs` | `TabFrame`, `SortableTab`, `SortableTabRow`, `TabDragPreview`, `TabScroller` | tự vẽ |
| `data_grid`, `open_grid_menu` | `DataGrid` | tự vẽ (menu, ô nhập của kit) |
| `mongo` | `MongoDocumentView`, `MongoGrid`, `MongoTree`, `JsonDocumentList` | tự vẽ trên danh sách ảo |
| – | `title_bar`, `window_controls` (không có ảnh cặp đôi) | `title_bar` bọc `TitleBar`; nút cửa sổ tự vẽ |

RAM đứng yên (Private Working Set, trung vị 3 lần) của mục `data_grid` với lưới 100.000 dòng × 12 cột: 101,3 MB trước khi nén dữ liệu lưới, 67,6 MB sau khi nén.

### D1–D10

"Đạt" ở đây là theo ảnh tĩnh. Hover, focus bằng phím, nhấn và tooltip không hiện trên ảnh: chưa xem tay.

| Mục | Kết quả | Điểm khác và khả năng sửa |
|---|---|---|
| D1 màu | Đạt, trừ một điểm | Rãnh của thanh tiến trình là màu nhấn mờ 20%, React màu xám. Không sửa được khi còn bọc `Progress` (`GC/progress/progress.rs:151`) |
| D2 bo góc | Đạt, trừ một điểm | Ô mẫu màu của `FieldInput` vuông, React tròn. Ô này của `ColorPicker` trong kit; chưa kiểm cách chỉnh |
| D3 chữ | Đạt, trừ vài điểm | `ProfileCard`: tiêu đề, dòng phụ nhỏ hơn React, badge không viết hoa: sửa được, chưa sửa. Menu chuột phải của lưới dùng `text_sm` cố định của kit (`GC/menu/popup_menu.rs:1612`): không sửa được khi còn dùng menu của kit. Chữ trong danh sách `Combobox` và thân modal xác nhận nhỏ hơn React: sửa được, chưa sửa |
| D4 cỡ | Đạt, trừ icon | Icon của `ActionIcon` mặc định 1 rem, React 1,5 rem (đã chỉnh cho `SearchInput`, `TabFrame`): sửa được, chưa đổi mặc định vì `src/erd/` của bản thử năm cổng dùng nó. Icon tìm của `FieldInput`, icon mắt của ô mật khẩu nhỏ hơn: sửa được, chưa sửa |
| D5 chiều sâu | Đạt (đã bỏ bóng của modal) | Không làm mờ nền: không sửa được, người dùng đã chấp nhận (Q17) |
| D6 trạng thái | Trạng thái khoá, đang tải, chọn: đạt trừ một điểm; hover, focus: chưa xem tay | Theme sáng: nút `Quiet`, `QuietDanger` đang tải vẫn hiện spinner, React không thấy gì; sửa được nhưng nên giữ. Nút gạt của switch khoá, switch theme tối khác hình: sửa được, chưa sửa |
| D7 nhấn | Không kiểm được trên ảnh | Chữ không co khi nhấn: không sửa được, người dùng đã chấp nhận (Q17) |
| D8 thanh tiêu đề | Đạt với màu nền `Nav` trên ảnh `buttons`; `title_bar` chưa có ảnh | – |
| D9 modal | Đạt | – |
| D10 chữ dài | Đạt phần cắt ba chấm; tooltip chưa xem tay | Nhãn dài của checkbox, switch bị cắt, React xuống dòng: GPUI đúng D10 |

### Điểm khác khác

Điểm khác của U5–U9 nằm ở cuối `COMPONENTS.md`. Thêm từ ảnh cặp đôi:

| Ảnh | Điểm khác | Sửa được |
|---|---|---|
| `buttons`, `display` | Spinner nan quạt của kit, React vòng cung | Được (tự vẽ), chưa sửa |
| `display` | Thanh chưa biết tổng dung lượng chạy qua lại, React sọc | Không, khi còn bọc `Progress` |
| `inputs` | Mũi tên của `SelectInput` chỉ xuống, React hai chiều; khoảng dòng của textarea khác | Được, chưa sửa |
| `tabs` | GPUI vẽ viền khung nội dung; chữ trong khung là id tab (dữ liệu của gallery) | Được, chưa sửa |
| `mongo` | Hàng đã xoá có gạch ngang; nút mở, thu cột không có nền; `SegmentedControl` lớn hơn | Được, chưa sửa |
| `mongo` (chế độ Cây, không có trong ảnh cặp đôi) | Dòng của cây cao hơn React 1 px, ô chọn kiểu cao bằng ô nhập, để hở trên và hở dưới bằng nhau | Không phải lỗi (người dùng yêu cầu) |
| `mongo` (chế độ Cây, không có trong ảnh cặp đôi) | Ô trên dòng thêm trường có nền ô nhập riêng và viền đậm hơn React, để không chìm vào nền hàng đang chọn | Không phải lỗi (người dùng yêu cầu) |
| `open_date_time` | Nhãn lịch tiếng Việt từ props (React locale `en`), luôn đủ 6 tuần; giờ, phút, giây là ba ô chọn | Không phải lỗi (dữ liệu gallery, thiết kế U6) |
| `open_confirm` | Nút đóng không có viền focus khi mở, React có | Chưa kiểm |
| `open_toast` | Icon viền (React tô đặc), nút đóng chỉ hiện khi rê chuột, theme tối nền tối (React giữ nền sáng) | Chưa kiểm |
| `open_grid_menu` | Menu mở ở góc dưới trái vì `--open` không có toạ độ chuột | Không phải lỗi (cách chụp) |

### Component không chuyển

| Component | Lý do |
|---|---|
| `layouts/MainLayout` | khung app: event Wails, workspace, cửa sổ tải của S3 |
| `modals/setting/*` | đọc `settingStore`, `updateStore`, mở URL qua Wails |
| `layouts/AppUpdateToast`, `providers/MotionProvider`, `modals/lazyModals`, `tabs/TabStrip` | không có hình riêng, chỉ là lớp nối |
| `pages/*/components`, `pages/*/modals` (gồm `SqlEditor`) | thuộc một màn hình, không nằm trong thư mục dùng chung |
| `modals/modalColors`, `modals/modalLayout` | chỉ là hằng |
| `dataGrid/{useGridSelection,useGridEdit}`, `mongoView/{mongoValue,useMongoDocs,expansion,pinnedRange}` | hook và logic, không có hình |
