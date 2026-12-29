# rust-ui — SP-23/erd_gpui_trial — U11 6c (sửa theo 120 Hz), 6d — 2026-12-29

- Trạng thái: XONG; bảng "Mượt hơn React" KHÔNG ĐẠT cả 6/6 ô
- Phản hồi log: 35-rust-ui.md, 36-planner.md

## Thiết kế
- `measure-smooth.ps1`: một biến `$frameMs`, hai biểu thức trong `Measure-Run`, ba dòng kiểm `CurrentRefreshRate` trước `Assert-Idle`. Không thêm hàm, không đổi luật lọc và ngưỡng khác.
- `README.md`: ba dòng §So độ mượt. `REPORT.md` §3: thêm mục "Mượt hơn React".

## Kiểm bản sửa
- CSV viết tay (`out/selftest-120/`: 8,3; 16,7; 25,0; `NA`; 8,3 sau dòng đầu): 3 khung lỡ, chậm nhất 25,0. Đạt.
- `-Analyze out/smooth/20261229-212309`: bản thử 43, React 3. Đúng plan.
- Không còn số 25 hay 16.67 trong script.
- `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test PASS).

## Máy
- Màn hình 120 Hz (Intel Graphics), cắm điện, power plan Ultimate Performance; exe hai bên build ở lượt 35.
- Power plan tắt màn hình và ngủ sau 10 phút, nên chạy qua script bọc ở scratchpad gọi `SetThreadExecutionState` (hết hiệu lực khi process thoát, không đổi power plan). `measure-smooth.ps1` không đổi vì việc này.

## Đo
- Lần A: `out/smooth/20261229-213615/`, 21:36-22:17, đủ 6 ô x 5 lần, exit 0.
- Lần B (đo lại ô khác hẳn theo plan): `out/smooth/20261229-222128/`, 22:21-22:42, `-Zooms 1`, 3 ô x 5 lần hai bên, exit 0. Giữ cả hai bộ.
- Lý do đo lại: lần A, React zoom 1 lần 1 và lần 5 (cả pan, zoom, drag) có 488-571 trên khoảng 500-580 dòng `NA`, `PresentMode` 100% `Composed: Flip`, trung bình 400-800 ms; `rAF` của app vẫn 8,33 ms. Giống cửa sổ bị che, chưa xác định cửa sổ nào (lần A không ghi cửa sổ ở trước).
- Lần B ghi cửa sổ ở trước mỗi 2 giây (`out/6d-z1-foreground.log`): trong khoảng đo, React 38/38 mẫu là app, bản thử 35/37 mẫu là bản thử. Mẫu "vừa có nhập" lặp mỗi ô đúng lúc bản thử mở; nhiều khả năng là nhập tổng hợp khi bản thử giành focus (chưa kiểm source).

## Kết quả (thử / React)
| Ô | Khung lỡ | Chậm nhất | Trung bình | `drawMs` thử | Bảng | Lần |
|---|---|---|---|---|---|---|
| 0,1 pan | 1097 / 85 | 25,0 / 33,3 | 11,4 / 8,5 | 20,4 | 138 | A |
| 0,1 zoom | 818 / 22 | 25,0 / 33,3 | 10,7 / 8,4 | 18,5 | 138 | A |
| 0,1 drag | 1309 / 35 | 25,1 / 33,3 | 12,1 / 8,4 | 15,9 | 138 | A |
| 1 pan | 188 / 15 | 25,0 / 33,3 | 8,9 / 8,4 | 14,1 | 5 | B |
| 1 zoom | 525 / 20 | 25,0 / 33,3 | 9,9 / 8,4 | 16,1 | 5 | B |
| 1 drag | 364 / 16 | 25,0 / 33,3 | 9,4 / 8,4 | 13,0 | 5 | B |

Zoom 1 lần A, không dùng để chấm: pan 225 / 628, zoom 486 / 630, drag 245 / 628.

## Số dòng `NA` (tổng 5 lần) và `PresentMode`
| Ô | Thử | React | Lần |
|---|---|---|---|
| 0,1 pan | 9 | 22 | A |
| 0,1 zoom | 68 | 16 | A |
| 0,1 drag | 13 | 15 | A |
| 1 pan | 127 | 15 | B |
| 1 zoom | 341 | 15 | B |
| 1 drag | 233 | 15 | B |

`PresentMode` mọi ô: bản thử 100% `Composed: Flip`; React khoảng 88-93% `Hardware Composed: Independent Flip`, còn lại `Composed: Flip`. Mỗi lượt một SwapChain, mỗi lượt khoảng 600 dòng.

## Báo cho planner
1. 6/6 ô KHÔNG ĐẠT, làm bước 7. `drawMs` dài nhất 13,0-20,4 ms ở mọi ô (ngưỡng 8,3).
2. Bản thử không lần nào được Independent Flip, React đa số được. Chưa biết có ảnh hưởng khung lỡ không; nên xét ở bước 7.
3. `measure-smooth.ps1` không phát hiện cửa sổ bị che: lần đo React gần như toàn `NA` vẫn được tính "hợp lệ" và làm React thua giả (628 khung lỡ). Đề xuất: lần đo có tỉ lệ `NA` cao là không hợp lệ (planner chốt ngưỡng).
4. Script cũng chưa giữ màn hình sáng; máy để yên 10 phút sẽ tắt màn hình giữa lúc đo. Đề xuất thêm `SetThreadExecutionState` vào script.
