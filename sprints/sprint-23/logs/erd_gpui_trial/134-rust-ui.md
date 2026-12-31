# 134 rust-ui: đo RAM mục `data_grid` của gallery (chỉ đo)

Không sửa file production, không build lại exe của repo. Exe: `tools/erd-gpui-trial/target/release/erd-gpui-gallery.exe` (bản thường có sẵn), cửa sổ 1280x800, theme light, cỡ medium.

## Số đo (Private Working Set, MB, trung vị 3 lần, mỗi lần một process)

| Ca | PWS | Đỉnh | Sau 30 s | Commit |
|---|---|---|---|---|
| `buttons` đứng yên | 41,4 | - | - | 69,1 |
| `data_grid` đứng yên | 100,9 | - | - | 129,2 |
| `data_grid` sau khi cuộn nhiều (đọc sau 5 s) | 105,2 | 111,7 | 105,2 | 135,5 |
| `data_grid` sau "Tự vừa mọi cột" | 102,3 | 103,9 | 102,1 | 130,3 |

Cuộn: lăn 300 + 100 lượt, kéo thanh cuộn dọc tới hàng cuối và về nhiều lần, kéo ngang hết 12 cột, lăn dọc lưới rộng (chưa cuộn ngang lưới rộng). Đã xem ảnh: tới hàng 100.000.

## Phần dữ liệu

Đo bằng chương trình riêng trong scratchpad (rustc -O, cùng cách sinh hàng như `generate`, `wide_data`; allocator mặc định):
- Lưới chính 100.000 x 12: 60,5 MB (1.200.000 ô, 1.040.000 chuỗi, 16,4 MB chữ; `Option<String>` 24 byte nên khung ô 27,5 MB).
- Lưới rộng 200 x 100: 1,1 MB.
- `data_grid` trừ `buttons` = 59,5 MB, khớp phần dữ liệu. Phần vẽ, layout, cache chữ chênh không đáng kể so với `buttons` (suy ra, không đo riêng); cuộn nhiều thêm khoảng 4 MB rồi đứng.

## Đọc code

- Lưới đã ảo hoá cả hàng và cột (`visible_range`, `DataGrid::frame`): element mỗi khung không tăng theo số hàng.
- Không có cache theo số hàng đã cuộn. `GridData.rows` là `Rc`, không bị chép khi `set_data`; `Rc::make_mut` chỉ chép `GridEdit` (theo số thay đổi). `fit_columns` cache độ rộng theo ký tự, bỏ sau khi chạy.
- Chép tạm theo số hàng chọn: `DataGrid::copy` + `to_tsv` chép giá trị vùng chọn thành nhiều lớp chuỗi (chọn cả cột = 100.000 hàng). Chưa đo.

## Cách giảm (ước tính, chưa làm)

1. Gallery dùng 10.000 hàng: lưới chính còn khoảng 6 MB, mục còn khoảng 47 MB. Chỉ đổi mẫu thử (nhãn trong `gallery-data.json` đổi theo), app thật không lợi gì.
2. `Option<Box<str>>`: bớt khoảng 9 MB; đổi kiểu `GridData`, kéo theo test.
3. Mỗi hàng một bộ đệm chữ + mảng offset: dữ liệu còn khoảng 27 MB (bớt khoảng 33 MB); đổi API `GridData`, phức tạp hơn. Chỉ đáng khi app thật giữ cỡ 100.000 hàng.
