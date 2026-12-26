# 084 - investigator - đo UI-14, UI-15 (Đ1-Đ4)

- Trạng thái: XONG
- Cách đo: build production (vite) của mã hiện tại (có UI-13) sang `frontend/e2e/.run/ui15/dist`, plugin chỉ lúc build chèn bộ đếm render và cờ bật/tắt biến thể (không sửa mã app); Playwright phục vụ bản này đè lên server exe portable; Edge headless (GPU Intel Iris Xe qua ANGLE D3D11), 1920x1080.
- WebView2: CHƯA đo (Edge headless cùng engine nhưng không phải WebView2).
- Lượt "Tiếp tục" chạy qua `s3b-check e2e --e2e-dir frontend/e2e/.run/ui15` (trace, screenshot của Playwright tắt).
- S3, ERD: bỏ đo (người dùng chốt).

## Dữ kiện phiên bản
@dnd-kit/core 6.3.1, modifiers 9.0.0, sortable 10.0.0, utilities 3.2.2; react 19.3.1; @mantine/core 9.9.1.

## Cách đọc số
- Ô: `frame>50ms/frame>17,5ms/frame dài nhất (ms) · script/style+layout/paint (ms)`. ms là tổng CPU luồng chính trong cả đoạn, trung vị các lần đo (bỏ lần nháp).
- Đoạn: start = nhấn + nhích 8px (~39 frame); move = 40 pointermove rung 20px (~80 frame); swap = 100 pointermove quét qua tab bên cạnh (~215 frame); drop = thả (~45 frame).
- cond: `base` = mã hiện tại; `a` = giữ DragOverlay vẽ như tab chọn + chọn tab khi bắt đầu kéo + ngưỡng 0,5 (hướng Q35, Q36); `b` = dịch tab thật + chọn khi bắt đầu kéo + ngưỡng 0,5; `no-viewtl`/`no-clip`/`no-has`/`no-transition` = base tắt khối `animation-timeline`/`clip-path` khung cuộn/luật `:has()`/`transition` tab; `stable` = base giữ nguyên thứ tự DOM của `Tabs.Panel`; `u-*` = kéo tab chưa mở lần nào.
- x4 = CPU throttle 4 lần (chỉ tham khảo).
- **Cột `b`, `u-b` ở Đ1, Đ2 không đại diện**: bản build lúc đó còn gắn `DragOverlay` rỗng nên tab thật nhảy theo ô, không bám con trỏ. Đ4 đã sửa biến thể; Đ1/Đ2 không đo lại.

## Đ1 + Đ3: SQL (xong)
| Tab | CPU | cond | n | start | move | swap | drop |
|---|---|---|---|---|---|---|---|
| 3 | x1 | base | 5 | 0/0/17 · 16/3/7 | 0/0/17 · 62/2/31 | 0/0/17 · 167/10/90 | 0/0/17 · 13/3/6 |
| 3 | x1 | a | 5 | 0/0/17 · 29/12/23 | 0/0/17 · 67/4/39 | 0/0/17 · 165/9/81 | 0/0/17 · 12/6/22 |
| 3 | x1 | b | 5 | 0/0/17 · 25/9/21 | 0/0/17 · 67/4/39 | 0/0/17 · 163/9/64 | 0/0/17 · 14/8/22 |
| 3 | x1 | no-viewtl | 3 | 0/0/17 · 17/3/6 | 0/0/17 · 66/2/31 | 0/0/17 · 182/10/90 | 0/0/17 · 13/3/5 |
| 3 | x1 | no-clip | 3 | 0/0/17 · 13/3/6 | 0/0/17 · 61/2/29 | 0/0/17 · 170/9/83 | 0/0/17 · 12/3/5 |
| 3 | x1 | no-has | 3 | 0/0/17 · 17/3/6 | 0/0/17 · 62/2/30 | 0/0/17 · 162/9/90 | 0/0/17 · 13/2/5 |
| 3 | x1 | no-transition | 3 | 0/0/17 · 19/3/8 | 0/0/17 · 61/2/28 | 0/0/17 · 176/9/92 | 0/0/17 · 12/3/5 |
| 3 | x1 | stable | 3 | 0/0/17 · 14/2/5 | 0/0/17 · 57/2/29 | 0/0/17 · 166/9/88 | 0/0/17 · 14/2/5 |
| 3 | x1 | u-base | 3 | 0/0/17 · 28/5/8 | 0/0/17 · 84/2/41 | 0/0/17 · 267/12/111 | 0/0/17 · 20/4/8 |
| 3 | x1 | u-a | 3 | 0/1/34 · 48/12/7 | 0/0/17 · 83/2/29 | 0/0/17 · 334/16/111 | 0/0/17 · 22/7/6 |
| 3 | x1 | u-b | 3 | 0/1/50 · 59/13/9 | 0/0/17 · 88/3/33 | 0/0/17 · 303/13/85 | 0/0/17 · 23/8/7 |
| 3 | x4 | base | 3 | 1/2/100 · 148/22/32 | 0/0/17 · 532/13/215 | 0/1/33 · 1472/65/694 | 1/1/83 · 111/33/51 |
| 3 | x4 | a | 3 | 1/3/100 · 174/79/168 | 0/0/17 · 549/24/266 | 0/0/17 · 1207/64/547 | 1/2/133 · 123/71/163 |
| 3 | x4 | b | 3 | 2/4/233 · 292/108/188 | 0/0/17 · 587/25/255 | 0/0/17 · 1173/48/399 | 1/1/133 · 128/66/191 |
| 3 | x4 | u-base | 3 | 1/1/133 · 157/38/41 | 0/0/17 · 478/10/167 | 1/3/133 · 1471/52/546 | 1/1/167 · 216/47/68 |
| 3 | x4 | u-a | 3 | 1/2/417 · 409/73/56 | 0/0/17 · 482/10/152 | 1/1/67 · 1574/67/620 | 1/1/117 · 120/47/42 |
| 3 | x4 | u-b | 3 | 1/1/450 · 400/118/53 | 0/0/17 · 548/11/162 | 1/1/50 · 1507/55/398 | 1/1/83 · 104/28/36 |
| 20 | x1 | base | 5 | 0/0/17 · 37/4/10 | 0/0/17 · 76/2/55 | 0/0/17 · 243/16/177 | 0/0/17 · 26/4/6 |
| 20 | x1 | a | 5 | 0/1/33 · 43/13/33 | 0/0/17 · 71/4/58 | 0/0/17 · 223/15/166 | 0/0/17 · 19/7/23 |
| 20 | x1 | b | 5 | 0/0/17 · 37/12/36 | 0/0/17 · 72/4/70 | 0/0/17 · 232/12/110 | 0/0/17 · 24/10/26 |
| 20 | x1 | no-viewtl | 3 | 0/0/17 · 41/5/10 | 0/0/17 · 73/2/45 | 0/0/17 · 264/15/167 | 0/0/17 · 23/4/7 |
| 20 | x1 | no-clip | 3 | 0/0/17 · 48/6/12 | 0/0/17 · 74/2/50 | 0/0/17 · 232/15/172 | 0/0/17 · 19/3/6 |
| 20 | x1 | no-has | 3 | 0/1/33 · 56/6/12 | 0/0/17 · 70/2/43 | 0/0/17 · 316/19/203 | 0/0/17 · 36/3/10 |
| 20 | x1 | no-transition | 3 | 0/1/33 · 49/5/14 | 0/0/17 · 76/2/51 | 0/0/17 · 203/15/170 | 0/0/17 · 21/5/6 |
| 20 | x1 | stable | 3 | 0/0/17 · 34/5/10 | 0/0/17 · 78/2/51 | 0/0/17 · 223/16/192 | 0/0/17 · 17/3/6 |
| 20 | x4 | base | 3 | 1/2/250 · 282/22/46 | 0/0/17 · 420/11/271 | 1/6/83 · 1444/81/958 | 1/1/100 · 145/21/40 |
| 20 | x4 | a | 3 | 1/3/333 · 355/92/231 | 0/0/17 · 451/20/355 | 3/8/83 · 1537/85/1072 | 1/1/150 · 173/50/169 |
| 20 | x4 | b | 3 | 1/5/250 · 305/82/243 | 0/0/17 · 379/22/324 | 2/9/100 · 1620/86/843 | 1/1/183 · 165/76/160 |
| 20 | x4 | no-viewtl | 2 | 1/2/292 · 370/38/54 | 0/0/17 · 398/10/223 | 1/10/67 · 1446/84/1034 | 1/2/200 · 233/33/51 |

## Đ2: số lần render, SQL (xong)
| Component | start (3 / 20 tab) | move, mỗi pointermove | swap, 100 pointermove (3 / 20 tab) | drop (3 / 20 tab) |
|---|---|---|---|---|
| `SortableTab` | 13 / 81 | 1 (cả 3 và 20 tab) | 115 / 240 | 6 / 40 |
| `TabDragPreview` | 1 (cond b: 0) | 0 | 0 | 0 |
| `renderLabel` (`SqlTabLabel`) | 1 (cond b: 0) | 0 | 0 | 0 |
| `TabStrip` | 0 (chọn tab khi kéo: 1; tab chưa mở: 2) | 0 | 0 | 1 |
| Nội dung `Tabs.Panel` (`SqlTabDetail`) | 0 (tab chưa mở + chọn khi kéo: 1) | 0 | 0 | 0 |

Khi thả, `base` chuyển chỗ 1 node `tabpanel` trong DOM; `stable` chuyển 0.

## Đ4: UI-14, ảnh kéo liền mép dưới (SQL, 3 và 20 tab, Edge headless, x1)
Biến thể: `a-raw` = ảnh kéo mang class tab chọn, không thêm biến; `a` = `a-raw` + chèn `--chrome-bg/line/join/foot`, bỏ bo góc dưới vào ảnh ở `body`; `b` = bỏ hẳn `DragOverlay`, dịch tab thật, `zIndex: 2`, tắt transition của tab đang kéo, `DndContext` dùng `OVERLAY_MODIFIERS`. Ảnh: `frontend/e2e/.run/ui15/look-sql-<3|20>-<a-raw|a|b>-i<0|1>-<mid|left|right|backleft>.png`.

| Tiêu chí | (a) giữ `DragOverlay` | (b) dịch tab thật |
|---|---|---|
| Chân cong | Đạt khi có biến: 2 chân cao 17px ở mọi vị trí. Không biến: mất chân và phần nối (`a-raw`). Ở mép dải không ẩn chân ngoài như tab thật | **Sai**: tab thứ nhất trong DOM mất chân trái cả khi ở giữa dải; sau tự cuộn mất chân phải (tab thứ nhất: mất cả hai) |
| Đường nối đáy | Đạt: nền trắng, nối tới đỉnh panel (y=92), cao bằng tab thật (54-88) | Đạt |
| Góc trên trái panel | Theo ô DOM của tab gốc ẩn, không theo ảnh kéo (lệch nhỏ) | Theo ô layout, không theo vị trí đang thấy (lệch tương tự) |
| Giới hạn trong dải | Ảnh đi tới x=330, dải bắt đầu x=346: lấn 16px (chân trái thêm 17px nữa) lên viền khung; 3 tab (không tràn) ảnh dừng ở 970, **đè nút +** (958-992) | **Sai**: phần lấn 16px bị `clip-path` của dải cắt (mất chấm màu, mép trái) |
| Tự cuộn tới mép (20 tab) | Đạt: `scrollLeft` tới đúng `scrollMax` 2641, kéo ngược về 0 | **Sai**: vùng cuộn phình (2641 → 3611), dải cuộn vào khoảng trống, không còn thấy tab khác. 3 tab vốn không tràn cũng phình (0 → 88, 0 → 260) và hiện mũi tên |
| Thứ tự chồng | Luôn trên (portal `body`, z 999) | Cần `zIndex` riêng (wrapper chỉ `position: relative`, `SortableTab.tsx:68`); có `zIndex: 2` thì đạt |
| `view-timeline` khi tab có `transform` | Không liên quan (ảnh ngoài dải) | Timeline tính theo ô layout, bỏ qua `transform` (suy từ `clip-path` chân và bo góc panel đo được) |

Nguyên nhân (b):
- Luật cắt chân và bo panel dựa vào thứ tự DOM (`SortableTab.module.css:30-36`, `chromeTab.module.css:72`) và `view-timeline` (`chromeTab.module.css:80-119`).
- `@dnd-kit/core` cộng độ cuộn **sau** modifier khi không có `DragOverlay` (`core.esm.js:2996`), nên `restrictToFirstScrollableAncestor`/`restrictToParentElement` không chặn được khi dải đã cuộn.

Chi phí và rủi ro:
| | (a) | (b) |
|---|---|---|
| Sửa | `TabDragPreview.tsx:23-30` dùng class tab chọn + đặt biến `--chrome-*` (đang khai ở `chromeTab.module.css:14-17`, `SortableTab.module.css:5-19`); tuỳ chọn modifier kẹp theo dải | `SortableTab.tsx:63-70`; `SortableTabRow.tsx:139-172` (chuyển modifiers, bỏ overlay); xoá `TabDragPreview.tsx`; viết modifier kẹp theo hàng có bù độ cuộn; ngoại lệ CSS cho tab đang kéo (chân, `view-timeline`, `:first/:last-child`, góc panel) |
| Test đổi (theo log 082) | `TabDragPreview.test.tsx:34-43` | thêm `SortableTab.test.tsx:109-120`, `ErdApp.tabDrag.test.tsx:190-212`, đếm bản sao nhãn ở `SortableTabRow.test.tsx` |
| Rủi ro | Thấp: kiểu tab lặp ở hai nơi (ngoài dải không có biến) | Cao: modifier kẹp và ngoại lệ CSS **chưa thử**, chưa biết có chặn hết lỗi phình vùng cuộn |

**Đề xuất: (a).**

Ngưỡng một nửa (cả `a`, `b`): tab bên cạnh nhường tại ~102-104px / 200px; rung -3/+1px quanh ranh giới thì đổi đích 30/30 lần (không có vùng trễ).

Thả: cả (a) và (b) giữ ở chỗ thả ~4-5 khung rồi nhảy 14px về ô (550), không có hiệu ứng.

## Phát hiện phụ: "Target crashed"
Trang (renderer) sập "Target crashed" ở lần kéo dài thứ 13 liên tiếp (mỗi lần ~140 pointermove, 1 lần/khung), tái hiện 3 lần trên bản frontend nhúng sẵn trong exe (không chèn đếm, không trace), cả khi tắt GPU. 40 lần kéo ngắn (~50 pointermove) không sập. Chưa biết do app hay do Edge headless/harness; chưa thử WebView2. Phép đo phải khởi động lại trang sau mỗi 8 lần kéo.

## Cần xử lý
1. UI-14: planner chốt cách làm; đề xuất (a) (xem Đ4).
2. (a) còn hai điểm planner quyết có đưa vào plan: ảnh kéo lấn 16px ngoài mép trái dải và đè nút + khi dải không tràn (cần modifier kẹp theo dải); ảnh kéo luôn đủ hai chân, kể cả ở mép dải.
3. UI-15 (giật): tab đã mở, x1, không có khung >50ms ở `base` - chưa tái hiện; chỉ có ở x4. Tab chưa mở + chọn khi kéo (`u-a`, x1) thêm 1 khung 34ms lúc bắt đầu.
4. Ngưỡng 0,5 (Q36) không có vùng trễ: tab bên cạnh đổi qua lại khi rung tại ranh giới.
5. Chưa đo WebView2; số `b`/`u-b` ở Đ1, Đ2 không dùng để so sánh.
