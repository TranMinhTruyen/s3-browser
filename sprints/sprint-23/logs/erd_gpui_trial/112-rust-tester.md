# rust-tester — SP-23/erd_gpui_trial — U7 b5, RG-U7-01, U9 b2 — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: `111-planner.md` (việc 2)
- Tiếp tục từ: không có

## Cần xử lý
- Không có lỗi mới. Việc tiếp theo cho rust-ui (việc 3 của log 111): thêm `TabPlace`, `has_left_foot` (`gc/tabs/sortable_tab.rs`), `fixed_gap` (`gc/tabs/fixed_tab.rs`), rồi chạy `--test gallery_tabs` và `--test gallery_u7`.

## Kết quả
Chế độ: viết trước. Chỉ chạy hẹp, không chạy `verify`.

### Test viết trước (`tools/erd-gpui-trial/tests/gallery_tabs.rs`, mới)
| Test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `u7_b5_the_fixed_tab_never_has_a_left_foot` | U7 b5 (b) | FAIL: E0432 |
| `u7_b5_the_first_tab_after_a_fixed_tab_has_a_left_foot_before_scrolling` | U7 b5 (a) | FAIL: E0432 |
| `u7_b5_after_a_fixed_tab_a_scrolled_strip_keeps_the_edge_rule` | U7 b5 | FAIL: E0432 |
| `u7_b5_the_gap_after_the_fixed_tab_is_one_and_a_half_gaps_rounded` | U7 b5 | FAIL: E0432 |
| `rg_u7_01_without_a_fixed_tab_the_left_foot_needs_room_from_the_edge` | RG-U7-01 | chưa chạy được: E0432 |

Lỗi biên dịch chỉ gồm `fixed_gap`, `TabPlace`, `has_left_foot` (đều trong hợp đồng U7).

### RG
| Mã | Kết quả |
|---|---|
| RG-U7-01 | `gallery_u7.rs`: PASS 27/27 trên code hiện tại. Phần `has_left_foot` chưa chạy được vì hàm chưa có; đã đối chiếu bằng cách đọc code: `tab_frame.rs:443` đang là `x >= metrics.foot`, khớp kỳ vọng của test |

### U9 b2
- `tests/gallery_u9.rs`, `u9_b2_apply_empty_text_is_only_a_value_for_string`: siết thành `(DocChanges::new(), None)`, bỏ ghi chú cũ. Chưa biên dịch được cho tới khi có code U9.

### Ghi chú
- Đã chạy `rustfmt` trên hai file test; `gallery_u9.rs` có thêm thay đổi chỉ về định dạng so với bản trước.
- Đã chạy `s3b-check recheck`.
- Không test được: phần vẽ chân tab và khoảng sau tab cố định (kiểm bằng ảnh, việc của rust-ui).
