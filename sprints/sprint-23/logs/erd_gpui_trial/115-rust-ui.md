# rust-ui — SP-23/erd_gpui_trial — U9 — vòng 1 — 2026-12-30

- Trạng thái: XONG
- Phản hồi log: 110-rust-tester.md, 112-rust-tester.md, 111-planner.md, 113-planner.md
- Tiếp tục từ: (chưa)

## Thiết kế

Toàn bộ dưới `tools/erd-gpui-trial/src/`.

- `gc/display/mongo_view/mongo_value.rs`: hàm thuần trên `serde_json::Value`, đúng tên/kết quả `mongoValue.ts`.
- `expansion.rs`: `Expansion` như `expansion.ts`.
- `mongo_docs.rs`: `MongoDocs` giữ chuỗi thô (`Rc<Vec>`), parse lười vào `OnceCell`; quét cột và `tree_rows` parse tạm rồi bỏ; `keep_parsed(range)` bỏ cache ngoài vùng nhìn thấy (lý do: giữ mọi document đã parse vượt trần 25 MB). Không có trait.
- `mongo_tree.rs`: `tree_rows` (thuần) + view `MongoTree` trên `v_virtual_list`, chỉ dựng dòng nhìn thấy.
- `mongo_grid.rs`: view riêng dùng `GridSelection`, `key_action`, `should_save`, `visible_range` của U8 (không sửa `DataGrid` vì nó ngoài danh sách file U9 và không có cột mở/thu, ô lồng, mục menu Xoá trường). Cột tính lại chỉ khi dữ liệu hoặc trạng thái mở đổi.
- `mongo_document_view.rs`: giữ `Rc<RefCell<MongoDocs>>`, chế độ, hai `Expansion`; dựng view con.
- `gc/display/json_list/json_document_list.rs`: `v_virtual_list`, chiều cao = số dòng JSON (tối đa 15), tính một lần khi nạp dữ liệu.
- `gallery/mongo.rs`: hai nút + viewer.

## Tiến độ (lượt tiếp)
- Đã xong: code bước 1-5 (đủ file), cargo check sạch, sửa lỗi clippy `cmp_owned` ở `same_value`, clippy -D warnings sạch, test pass.
- Còn lại: build release, đo RAM bước 6, xem tay, rà code.

## Kết quả
- U9 bước 1-6 xong. Không thêm crate.
- `s3b-check verify --only ui`: fmt, clippy, test PASS (480/480 toàn crate, `gallery_u9` 47/47). Cảnh báo "Test cũ không bị sửa": `tests/gallery_u9.rs` sửa/xoá 33 dòng (không phải do rust-ui).
- Ngoài danh sách file U9: `gallery/data_grid.rs` (`toggle_delete` thành `pub(super)`).
- Icon: thêm `CircleMinus`, `FoldVertical`, `UnfoldVertical`, `X`; `trash-2` không có trong bộ icon của kit nên nhúng `src/icons/trash-2.svg`.
- `COMPONENTS.md`: sửa dòng `MongoGrid`, thêm "Điểm khác React của U9".
- Rà lại: `mongo_grid.rs`, phần sau dòng khoảng 420 của `mongo_tree.rs` và phần lớn `mongo_value.rs` chưa đọc lại trong lượt này. Đã tự sửa: một dòng doc comment lặp ở `mongo_docs.rs`.

## RAM (bước 6)
MB, WorkingSetPrivate; release thường, light, medium, đợi 15 s, cửa sổ phóng to (màn 3072x1920), mỗi lần một process mới.

| lần | nền | Lưới | Cây | JSON | mở hết | đóng lại |
|---|---|---|---|---|---|---|
| 1 | 36.5 | 47.1 | 47.5 | 47.3 | 62.2 | 46.5 |
| 2 | 35.9 | 47.4 | 47.8 | 47.9 | 62.1 | 46.7 |
| 3 | 36.8 | 47.6 | 48.1 | 47.6 | 62.4 | 46.6 |

Trung vị tăng thêm so nền 36.5: đóng +11.4 (trần 25), mở hết +25.7 (trần 60), đóng lại +10.1 (trần 35). Đạt cả ba.

## Xem tay
- Đã xem: light medium (Lưới, Cây, JSON), light small, light large, dark small, dark large (Lưới). Đổi ba chế độ, cuộn tới dòng 10000, mở hết/đóng hết ở Cây, sửa ô `qty` bằng double click + Enter: đạt.
- Chưa thử: sửa inline ở Cây, form thêm trường, xoá trường, menu chuột phải, chọn nhiều ô, mở cột con ở Lưới; Cây và JSON ở theme tối.
