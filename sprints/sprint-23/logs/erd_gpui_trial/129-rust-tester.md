# rust-tester — SP-23/erd_gpui_trial — U9 bước 7 (viết trước), lỗi thử tay chân tab khi kéo — vòng 1 — 2026-12-31
- Trạng thái: XONG (việc 1 đỏ; việc 2 đã tìm nguyên nhân, chưa viết được test vì cần hợp đồng mới)
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/128-planner.md
- Tiếp tục từ: không có

## Cần xử lý

### Cần hỏi người dùng (chuyển planner trước)

**Q1. Lỗi thử tay: nhấn giữ kéo tab đầu tiên (ngay sau tab cố định "Đối tượng", gallery `--section tabs`) thì chân bo trái của tab mất đường cong.**

Nguyên nhân nghi ngờ (đọc code, khớp ảnh chụp; chưa chạy app để xác nhận):
- `tools/erd-gpui-trial/src/gc/tabs/tab_drag_preview.rs:11`: hình tab đang kéo quyết định chân trái chỉ bằng `x >= metrics.foot`, không xét `TabPlace::Row { after_fixed }` và vị trí cuộn.
- `tools/erd-gpui-trial/src/gc/tabs/tab_frame.rs:419`: chỉ truyền `drag.left`; tab đầu có `drag.left = 0` nên `left_foot = false`, `outline()` vẽ cạnh thẳng (`sortable_tab.rs:167`).
- Tab không bị kéo (`tab_frame.rs:449`) dùng `has_left_foot(ctx.place, x, pos, foot)`, cho `true` khi `after_fixed && pos <= 0.5`. Vì vậy chân biến mất ngay lúc nhấn giữ.

Hai nguồn đang trái nhau:
- Plan dòng 1464 ghi giữ nguyên `tab_drag_preview.rs` vì "đã đúng luật của React".
- Đọc CSS của React (`chromeTab.module.css:139-175`, chưa kiểm trên trình duyệt): luật `[data-at-start] ... ::after` không loại trừ tab cố định, nên React có vẻ cũng cắt chân trái của hình đang kéo. `TabDragPreview.test.tsx:79-85` test việc cắt này.
- `COMPONENTS.md` §"Điểm khác React của U7" đã cho tab đầu sau tab cố định (khi không kéo) hiện đủ chân, khác React.

Vì sao chưa có test đỏ: `tab_drag_preview` nằm trong module private, trả `Div` không đọc lại được, và crate không có hạ tầng test render. Cần một hàm thuần `pub`.

Poll: hình tab đang kéo ở đầu dải, ngay sau tab cố định, phải thế nào?
1. (Recommended) Giữ đủ chân trái, cùng luật `has_left_foot` như khi không kéo. Thêm `pub fn` thuần (đề xuất `preview_left_foot(place: TabPlace, x: f32, pos: f32, foot: f32) -> bool` trong `sortable_tab.rs`), sửa plan dòng 1464 và ghi điểm khác React vào `COMPONENTS.md`.
2. Như trên nhưng không thêm hàm: `tab_drag_preview` gọi thẳng `has_left_foot`; không có unit test cho lỗi này, kiểm bằng ảnh và thử tay.
3. Giữ như React (cắt chân trái khi kéo ở đầu dải), coi là hành vi đúng, không sửa.

Case đề xuất nếu chọn 1 (đặt ở `tests/gallery_tabs.rs`, `FOOT = 11.0`):
- `after_fixed = true`, `x = 0`, `pos` = 0 và 0.5: `true` (đúng kịch bản lỗi).
- `after_fixed = true`, `pos = 0.6`, `x < foot`: `false`; `pos = 50`, `x = foot`: `true`.
- Không có tab cố định: bằng `x >= foot` như hiện tại (hồi quy).

### Lỗi cho rust-ui
- U9 bước 7: `TreeLineStyle` còn `padding_top` và kích thước cũ; `OpenId` chưa có `MongoAdd`, `MongoEdit` (test đỏ ở dưới).
- Chân tab khi kéo: chờ trả lời Q1. Nếu chọn 1 hoặc 2: truyền `ctx.place` và `state.pos` vào `tab_drag_preview` (`tab_frame.rs:419`), thay điều kiện ở `tab_drag_preview.rs:11`.

## Kết quả

### Test viết trước
RG chạy trên code trước khi sửa test (`gallery_u9`, `gallery_u5`, `gallery_u7`, `gallery_tabs`): 133 pass, 0 fail, 0 skip.

| Test | Mã | Code cũ | Lý do đỏ |
|---|---|---|---|
| `u9_b7_line_style_of_the_tree` | U9 b7 | FAIL (không biên dịch) | E0063 thiếu `padding_top` |
| `u9_b7_style_xs_is_the_small_select` | U9 b7 | FAIL (cùng file) | như trên |
| `u9_b7_every_control_is_centered_between_the_two_lines` | U9 b7 | FAIL (cùng file) | như trên |
| `gallery_u5` bảng `OPENS` (thêm `mongo_add`, `mongo_edit`) | U9 b7m | FAIL (không biên dịch) | E0599 `OpenId::MongoAdd`, `OpenId::MongoEdit` |

Mã đỏ E0063 không nằm trong danh sách của `testing.md`, nhưng case U9 b7 của plan ghi rõ đỏ vì `TreeLineStyle` còn `padding_top`. Các assert giá trị mới chưa chạy được lần nào (chỉ biên dịch được sau khi rust-ui bỏ field).

### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả trên code cũ |
|---|---|---|
| RG-U9-01 | `u9_rg_01_select_input_style_is_the_field_input_one` (không sửa) | PASS |
| RG-U9-02 | `gallery_u5`, bảy dòng `OPENS` cũ (assert không đổi) | PASS |

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_u9.rs`: ba case `u9_b7_*`. Case "nằm gọn trong dòng" đổi tên thành `u9_b7_every_control_is_centered_between_the_two_lines`, assert khoảng hở trên/dưới theo bảng của plan.
- `tools/erd-gpui-trial/tests/gallery_u5.rs`: `OPENS` thêm hai dòng, độ dài 7 thành 9.

`rustfmt --check` hai file: đạt. `s3b-check recheck`: đã chạy. Không chạy `verify` (chế độ viết trước).
