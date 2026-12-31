# rust-ui — SP-23/erd_gpui_trial — U7 bước 6, U9 bước 7 — vòng 2 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/128-planner.md, 130-planner.md, 129-rust-tester.md, 131-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý
Không có.

Người dùng cần thử (U7 6h), mở `erd-gpui-gallery --section tabs`:
- Dải 1: giữ tab đầu, kéo sang phải, kéo về chỗ cũ, thả: chân trái luôn còn.
- Kéo tab thứ hai về đầu dải.
- Cuộn dải rồi kéo một tab về mép trái: khi dải còn đang cuộn, chân bị cắt ở mép là đúng.

Người dùng xem lại dòng thêm trường và khung sửa: `--open mongo_add`, `--open mongo_edit`.

## Thiết kế
- U7: `tab_drag_preview` (sửa) thêm tham số `left_foot: bool`; `tab_row` tính bằng `has_left_foot` có sẵn. Một quy tắc chân trái cho cả tab đứng yên và hình kéo. Ước lượng +1 dòng.
- U9: `line_style` (bỏ `padding_top`, chiều cao chẵn), `line` (bỏ `pt`), `style_xs` (1.75), `OpenId::{MongoAdd, MongoEdit}`, `MongoSection::open` -> `MongoDocumentView::open_sample` -> `MongoTree::open_first`. `add_form`, `editor_box` đọc kích thước từ `line_style`. Ước lượng +60 dòng.

## Kết quả
Task: U7 6a–6g, U9 bước 7 a–h đã làm. Không thêm crate.

Scale màn hình: 1 (100%). Đường dẫn ảnh tính từ gốc repo, không commit:
`tools/erd-gpui-trial/out/tab-drag/`, `tools/erd-gpui-trial/out/mongo-row/`.

### U7 6a: "đỏ" (exe cũ, trước khi sửa và build)
| ảnh | scale | dải | vùng chân khác | vùng nút đóng khác |
|---|---|---|---|---|
| 1-held-light-small | 1 | 1 | 51 | 48 |
| 1-held-light-medium | 1 | 1 | 58 | 52 |
| 1-held-light-large | 1 | 1 | 66 | 60 |
| 1-held-dark-small | 1 | 1 | 50 | 48 |
| 1-held-dark-medium | 1 | 1 | 58 | 52 |
| 1-held-dark-large | 1 | 1 | 66 | 60 |
| 2-held-light-small | 1 | 2 | 0 | 48 |
| 2-held-light-medium | 1 | 2 | 0 | 52 |
| 2-held-light-large | 1 | 2 | 0 | 60 |
| 2-held-dark-small | 1 | 2 | 0 | 48 |
| 2-held-dark-medium | 1 | 2 | 0 | 52 |
| 2-held-dark-large | 1 | 2 | 0 | 60 |

### U7 6g: sau khi sửa (đạt)
| ảnh | scale | dải | vùng chân khác | vùng nút đóng khác |
|---|---|---|---|---|
| 1-held-light-small | 1 | 1 | 0 | 48 |
| 1-held-light-medium | 1 | 1 | 0 | 52 |
| 1-held-light-large | 1 | 1 | 0 | 60 |
| 1-held-dark-small | 1 | 1 | 0 | 48 |
| 1-held-dark-medium | 1 | 1 | 0 | 52 |
| 1-held-dark-large | 1 | 1 | 0 | 60 |
| 2-held-light-small | 1 | 2 | 0 | 48 |
| 2-held-light-medium | 1 | 2 | 0 | 52 |
| 2-held-light-large | 1 | 2 | 0 | 60 |
| 2-held-dark-small | 1 | 2 | 0 | 48 |
| 2-held-dark-medium | 1 | 2 | 0 | 52 |
| 2-held-dark-large | 1 | 2 | 0 | 60 |

Đã mở phóng to đủ 6 ảnh `1-moved-*`: chân trái cong đủ, liền khung nội dung, không đè chữ tab cố định.

### U9 7g (đạt, khớp bảng kích thước)
| ảnh | scale | phần tử | hở trên | hở dưới |
|---|---|---|---|---|
| mongo_add-light-small | 1 | name | 2 | 2 |
| mongo_add-light-small | 1 | value | 2 | 2 |
| mongo_add-light-small | 1 | type | 2 | 2 |
| mongo_add-light-small | 1 | ok | 6 | 6 |
| mongo_add-light-small | 1 | x | 6 | 6 |
| mongo_add-light-medium | 1 | name | 2 | 2 |
| mongo_add-light-medium | 1 | value | 2 | 2 |
| mongo_add-light-medium | 1 | type | 2 | 2 |
| mongo_add-light-medium | 1 | ok | 7 | 7 |
| mongo_add-light-medium | 1 | x | 7 | 7 |
| mongo_add-light-large | 1 | name | 2 | 2 |
| mongo_add-light-large | 1 | value | 2 | 2 |
| mongo_add-light-large | 1 | type | 2 | 2 |
| mongo_add-light-large | 1 | ok | 8 | 8 |
| mongo_add-light-large | 1 | x | 8 | 8 |
| mongo_add-dark-small | 1 | name | 2 | 2 |
| mongo_add-dark-small | 1 | value | 2 | 2 |
| mongo_add-dark-small | 1 | type | 2 | 2 |
| mongo_add-dark-small | 1 | ok | 6 | 6 |
| mongo_add-dark-small | 1 | x | 6 | 6 |
| mongo_add-dark-medium | 1 | name | 2 | 2 |
| mongo_add-dark-medium | 1 | value | 2 | 2 |
| mongo_add-dark-medium | 1 | type | 2 | 2 |
| mongo_add-dark-medium | 1 | ok | 7 | 7 |
| mongo_add-dark-medium | 1 | x | 7 | 7 |
| mongo_add-dark-large | 1 | name | 2 | 2 |
| mongo_add-dark-large | 1 | value | 2 | 2 |
| mongo_add-dark-large | 1 | type | 2 | 2 |
| mongo_add-dark-large | 1 | ok | 8 | 8 |
| mongo_add-dark-large | 1 | x | 8 | 8 |
| mongo_edit-light-small | 1 | editor | 3 | 3 |
| mongo_edit-light-medium | 1 | editor | 4 | 4 |
| mongo_edit-light-large | 1 | editor | 4 | 4 |
| mongo_edit-dark-small | 1 | editor | 3 | 3 |
| mongo_edit-dark-medium | 1 | editor | 4 | 4 |
| mongo_edit-dark-large | 1 | editor | 4 | 4 |

Đã mở phóng to đủ 12 ảnh: chữ nằm giữa ô, không cắt, không tràn đường kẻ, không ảnh đen.

### Kiểm tra
- Build release một lần sau khi viết xong code: exit 0, không warning. Sau đó chỉ có `cargo fmt` (một dòng khoảng trắng), không build lại.
- `s3b-check verify --only ui`: fmt, clippy, test đều PASS; kết luận ĐẠT. Cảnh báo "Test cũ không bị sửa" ở `gallery_u5.rs`, `gallery_u9.rs` là thay đổi của rust-tester theo plan.
- RG-U9-01: ba ô chọn ở `--section inputs` (medium) vẫn cao 36 như ảnh cũ. RG-U9-02: `--section mongo` không `--open` ở cả hai theme trùng 0 điểm ảnh với `report-images/components/mongo-*-gpui.png`.
- RG-U7-02: dải 2 vùng chân khác = 0 cả trước và sau.
- Đã rà lại: diff của mọi file production đã đổi. Tự tìm thấy và sửa: hàm `Measure-Diff` trong `gallery.ps1` 6 tham số (vượt giới hạn 4) thành nhận một mảng vùng, đã chạy lại `-TabDrag`, `-MongoRow`. `Send-Mouse` 5 tham số giữ nguyên vì plan yêu cầu chép từ `measure-ram.ps1`.
- Giao diện: sáng, tối; small, medium, large (ảnh chụp cửa sổ thật). Chưa thao tác chuột thật.
- RAM: không đo lại (U9 7h).

### Hàm đã sửa
- `tab_drag_preview` (`gc/tabs/tab_drag_preview.rs`): nhận `left_foot` thay vì tự tính `x >= foot`.
- `tab_row` (`gc/tabs/tab_frame.rs`): chân trái của hình kéo theo `has_left_foot`.
- `line_style` (`mongo_tree.rs`): chiều cao chẵn, bỏ `padding_top`; `MongoTree::open_first` (mới).
- `style_xs` (`select_input.rs`): cao 1.75 rem.
- `MongoDocumentView::open_sample`, `MongoSection::open`, `Gallery::open`, `parse_gallery`: thêm `--open mongo_add|mongo_edit`.

File khác đã sửa: `cli.rs`, `gallery/{mod,mongo,modals}.rs`, `scripts/{gallery.ps1,README.md}`, `COMPONENTS.md`, `REPORT.md`.

### Dòng chưa có test
Phần vẽ (`render`, `open`, `open_first`) và script đo: kiểm bằng số đo điểm ảnh ở trên.
