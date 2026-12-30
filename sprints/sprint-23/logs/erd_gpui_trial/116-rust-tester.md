# rust-tester — SP-23/erd_gpui_trial — U9 — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: 115-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý
- Lỗi cho rust-ui: [mongo_value.rs:230](tools/erd-gpui-trial/src/gc/display/mongo_view/mongo_value.rs#L230) (`split_zone`): độ lệch múi không được chặn khoảng. Kịch bản: gõ `2020-01-01T00:00:00+99:00` vào ô Date (cũng vậy với `+24:00`, `+07:60`, `-07:99`). Mong đợi: lỗi giá trị, như React (`Date.parse` trả `NaN`, đã chạy thử bằng node). Thực tế: nhận và ghi một thời điểm khác (`$numberLong` = `1577480400000`), không báo gì. Giờ lệch phải < 24, phút lệch < 60. Test đỏ: `u9_b1_parse_input_date_rejects_impossible_zone`.

## Kết quả
Chế độ: bổ sung (task U9).

- `gallery_u9`: 52 pass, 1 fail. Toàn crate (`--no-fail-fast`, 36 target): 485 pass, 1 fail, 0 ignored.
- `s3b-check verify --only ui`: fmt PASS, clippy PASS, test FAIL (đúng 1 test trên). Cảnh báo "Test cũ không bị sửa": `tests/gallery_u9.rs` 33 dòng, đã có từ trước lượt này (log 115); lượt này chỉ thêm case và một dòng `use`.
- Lệnh gốc: `cargo test --no-fail-fast` chạy thêm một lần vì `verify` dừng ở target fail đầu tiên nên không chạy các target sau.
- `recheck`: đã chạy. Máy không có `cargo llvm-cov` nên không có số coverage.

### Case thêm (`tools/erd-gpui-trial/tests/gallery_u9.rs`)
| Test | Kiểm gì | Kết quả |
|---|---|---|
| `u9_b2_keep_parsed_drops_only_rows_outside_the_range` | `read` không giữ đệm; `keep_parsed` chỉ bỏ hàng ngoài khoảng, kể cả hàng parse lại | PASS |
| `u9_b2_keep_parsed_keeps_edits_and_the_original_string` | sau khi bỏ đệm: hàng mới, hàng sửa, bản gốc, trả về nguyên chuỗi gốc | PASS |
| `u9_b2_apply_on_a_date_cell` | cùng thời điểm viết khác thì không đổi (`same_value`), đổi thời điểm, chữ sai | PASS |
| `u9_b1_parse_input_date_forms` | dạng ISO nhận và từ chối, ngày không có thật, biên giờ/phút/giây | PASS |
| `u9_b1_date_text_in_a_cell_round_trips` | chữ hiện trong ô Date đọc lại ra đúng giá trị (0 đến năm 9999) | PASS |
| `u9_b1_parse_input_date_rejects_impossible_zone` | múi ngoài khoảng bị từ chối | FAIL |

### Không test được
- Code vẽ và xử lý sự kiện của `mongo_tree.rs`, `mongo_grid.rs`, `mongo_document_view.rs`: cần cửa sổ gpui, thử tay.
- Hàm private (`open_columns` ở `mongo_grid.rs`, `raw_of`/`json_text`/`line_count` ở `json_document_list.rs`, `MongoLabels::error`): test trong `tests/` không gọi được.
- `gallery/mongo.rs`: dữ liệu mẫu của gallery.
