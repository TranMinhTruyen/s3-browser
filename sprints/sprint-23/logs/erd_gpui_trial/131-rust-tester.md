# rust-tester — SP-23/erd_gpui_trial — U7 bước 6 (viết trước), RG-U7-02 — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/130-planner.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả

### Test viết trước
Không có test đỏ, đúng theo plan (U7 "Test", bước 6): luật `has_left_foot` vốn đúng, lỗi nằm ở `tab_drag_preview.rs` không gọi nó và phần vẽ không test được.

### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả trên code hiện tại |
|---|---|---|
| RG-U7-02 | `rg_u7_02_a_first_tab_dragged_near_the_edge_keeps_the_foot_rule` | PASS |

`cargo test --locked --test gallery_tabs` (debug): 6 pass, 0 fail, 0 skip. Năm case cũ không sửa. `rustfmt --check` file test: đạt. `s3b-check recheck`: đã chạy. Không chạy `verify`, không build release, không chạy gallery.

### Không test được
- `tab_row` / `tab_drag_preview` truyền đúng `left_foot` cho hình đang kéo: RG-U7-02 không bắt được lỗi này. Bằng chứng đỏ rồi xanh là hai bảng `gallery.ps1 -TabDrag` của `rust-ui` (U7 6a, 6g), kể cả phần chạy thật của RG-U7-02 (dải 2 bằng 0 trước và sau).

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_tabs.rs`: thêm một case RG-U7-02 ở cuối file.
