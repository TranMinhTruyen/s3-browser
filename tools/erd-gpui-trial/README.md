# erd-gpui-trial

Bản thử ERD viết bằng GPUI Kit, chạy song song với giao diện React. Crate đứng riêng, không nằm trong app.

Vẽ sơ đồ của schema sinh giả (để đo), hoặc của schema thật đọc từ stdin (app mở qua mục "View ERD (Rust)"). Bản thử không tự kết nối database.

Chuột: kéo nền để di chuyển sơ đồ, kéo bảng để dời bảng, click nền để bỏ chọn.

## Cách xếp bảng

Khi không nhận vị trí qua `--positions`, mỗi nhóm bảng nối nhau bằng khoá ngoại được xếp riêng, nhóm có tầng quá cao được bẻ thành nhiều cột, các bảng không có quan hệ gom thành một khối lưới, rồi các khối xếp thành hàng để sơ đồ gần chữ nhật nằm ngang.

Giới hạn đã biết: ở nhóm có tầng bị bẻ, đường nối chạy sau các cột nằm giữa.

Số đo cũ của `scripts/measure.ps1` (chạy không có `--positions`) lấy với cách xếp trước, không so trực tiếp được với bản hiện tại.

## Con trỏ

- Rê và kéo trên nền hay bảng là bàn tay ngón trỏ, khác bàn tay mở và nắm của React: `gpui` trên Windows vẽ hai hình đó thành mũi tên.

## Lệnh

Chạy ở thư mục này.

```
cargo build --release --locked
cargo test --release --locked
cargo build --release --locked --features measure   # bản đo: thêm --bench, --ready-file, --frames
cargo run --release --locked -- --emit-sql out/schema.sql --tables 2000 --seed 1
erd-gpui-trial --schema-stdin <tên schema> [--theme light|dark] [--size small|medium|large]
```

`--schema-stdin` đọc JSON `schemaMetadata` (UTF-8) từ stdin và chỉ vẽ schema đã nêu. Giới hạn đã biết: bảng của schema khác không được vẽ (ERD React vẽ chúng dạng bảng mờ), khoá ngoại trỏ tới chúng vẫn có trong danh sách; view không được vẽ.

App tìm `erd-gpui-trial.exe` cạnh exe của nó. Build và chép vào `build/bin/`, chạy ở gốc repo (đóng cửa sổ ERD Rust trước):

```
go tool wails3 task tools:erd-gpui-trial
```

`--emit-sql` cần thư mục đích đã có. DDL tạo mọi bảng trong schema `erd_trial`, khoá ngoại thêm sau cùng.

Mã thoát: 0 thành công, 1 đọc hay ghi dữ liệu lỗi, 2 sai tham số.

Script đo (độ mượt, RAM): `scripts/README.md`.

API component và nền dùng cho từng component: `COMPONENTS.md`.
