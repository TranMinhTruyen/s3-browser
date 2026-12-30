# rust-tester — SP-23/erd_gpui_trial — U9 — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có (lượt trước bị dừng, chưa có log; đã làm tiếp trên `tests/gallery_u9.rs` trong commit WIP)

## Cần xử lý

### Lỗi cho rust-ui: dải tab có tab cố định "Đối tượng" (người dùng báo)
Chuẩn React: CSS trong `frontend/src/components/tabs/`. Chưa có test tự động (xem "Không test được"), kiểm bằng gallery.

- **(b) "Đối tượng" đang chọn, góc dưới trái không liền khung.** `tools/erd-gpui-trial/src/gc/tabs/fixed_tab.rs:54` gọi `tab_box(.., left_foot = true, ..)`. React (`SortableTab.module.css`, `.wrapper:first-child .tab[data-active]::after`, cut-left = foot + 1px): tab cố định không có chân trái, cạnh trái đi thẳng xuống nội dung.
- **(a) "Đối tượng" không được chọn, chân giữa nó và tab đầu hàng cuộn vẽ sai.** `gc/tabs/tab_frame.rs:443` `let left_foot = x >= metrics.foot;` không xét `leading`, nên "Bucket 1" đang chọn có cạnh trái thẳng. React (`chromeTab.module.css`, `.strip > .fixed ~ .viewport .row > :first-child ... { --chrome-cut-left: 0px }`): khi có tab cố định đứng trước, tab đầu hàng cuộn có chân trái như tab giữa. `gc/tabs/tab_drag_preview.rs:11` dùng cùng điều kiện, cần xem lại.
- **Cắt chân ở (a)**: trang tĩnh dựng lại DOM với 2 file CSS React (chromium headless) cho thấy chân trái đó bị viewport cắt (`--chrome-spill-start: 1px`), chỉ còn một đoạn ngắn khoảng 3px; viền trên của khung nội dung dừng ở mép cắt. Rust đang chừa `clip_left = foot` (`tab_frame.rs:375`) nên chân có thể hiện đầy đủ.
- **Khoảng cách**: theo CSS, React cách tab cố định tới tab đầu 1.5 × gap (margin tab gap/2 + `.fixed` margin-right gap); Rust dùng `mr(gap)` (`tab_frame.rs:290`).
- Hai ý cuối suy từ CSS và bản dựng tĩnh, chưa đối chiếu trên app chạy thật.
- Tiêu chí xong: gallery ở 2 theme, 3 cỡ: chọn "Đối tượng" thì cạnh trái thẳng liền khung; chọn tab đầu hàng cuộn thì có chân trái như React; hàng không có tab cố định giữ tab đầu thẳng trái.

### Cần hỏi người dùng
1. `apply("")` (phím Delete) trên ô kiểu khác String: plan (§Dữ liệu và chữ ký, U9 và case U9 b2) ghi "lỗi"; React hiện tại (`useMongoDocs.ts:304-305`) bỏ qua ô, không lỗi. Test `u9_b2_apply_empty_text_is_only_a_value_for_string` hiện chỉ assert không ghi gì.
   - Theo React: bỏ qua, không lỗi (Recommended): đúng luật "file React hiện tại thắng".
   - Theo plan: trả `MongoEditError::Value`.
2. Test hồi quy tự động cho lỗi tab cần một hàm thuần public mà plan chưa đặt tên.
   - Planner bổ sung tên và chữ ký hàm quyết định chân trái (tab cố định, tab đầu hàng cuộn có/không có tab cố định), tester viết test trước khi rust-ui sửa (Recommended).
   - Không thêm hàm, chỉ kiểm tay ở gallery.

## Kết quả
- Chế độ: Sprint viết trước (U9).
- `cargo test --test gallery_u9`: FAIL (không biên dịch, 27 lỗi), đúng dự kiến. `--test assets`: PASS 6/6 (RG-U5-03, RG-U16-01). skipped: 0.
- Lỗi biên dịch, tất cả do API U9 chưa có:
  - E0433 (4): không có `gc::display::mongo_view`.
  - E0432 (1): `use BsonType::*`.
  - Kéo theo từ glob đó: E0425 (tên biến thể `Int32`, `Int64`, `Double`, `Decimal128`, `Boolean`, `Date`, `ObjectId`, `Null`, `Document`, `Array`) và E0423 (2, `String` bị hiểu là `std::String`).
  - Trình biên dịch dừng ở bước phân giải tên, nên kiểu và chữ ký trong test chưa được kiểm; `rust-ui` gặp lỗi kiểu trong test thì ghi "Test cần tester xem".

### Test viết trước (`tools/erd-gpui-trial/tests/gallery_u9.rs`)
| Test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `u9_b1_*` (9 test: kiểu BSON, biên số, hiển thị, `parse_input`, `get_at`/`set_at`/`remove_at`, `same_value`) | U9 b1 | - / FAIL (không biên dịch) |
| `u9_b2_*` (27 test: `Expansion`, `MongoDocs` cột, `apply`, `add_field`, `remove_fields`) | U9 b2 | - / FAIL (không biên dịch) |
| `u9_b3_*` (10 test, gồm `u9_b3_perf_u9_01_closed_documents_are_not_read`) | U9 b3, PERF-U9-01 | - / FAIL (không biên dịch) |
| `u9_assets_have_every_icon_of_the_mongo_view` | U9 icon | - / FAIL (cả file không biên dịch) |

### Kịch bản hồi quy của plan
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-U16-01, RG-U5-03 | `tests/assets.rs` (giữ nguyên) | PASS |

### Không test được
- Lỗi tab (a), (b): không tạo file test riêng. Quyết định chân trái nằm trong code vẽ và hàm private (`FixedTab::render`, `tab()` ở `tab_frame.rs`, `tab_box`, `outline`), hình được vẽ bằng path trên canvas; crate không có hạ tầng test render của gpui. Test đọc chuỗi mã nguồn hay chép lại công thức sẽ là test giả.
- U9 bước vẽ (`MongoTree`, menu, focus): kiểm bằng gallery.

### File
- `tools/erd-gpui-trial/tests/gallery_u9.rs` (đã nằm trong commit WIP, lượt này không sửa thêm). Không sửa code production.
- Đã chạy `s3b-check recheck`. Build test dùng `CARGO_TARGET_DIR` riêng ở thư mục tạm.
- Ngoài phạm vi: `git status` thấy `.claude/agents/planner.md`, `.claude/agents/rust-ui.md` đang bị sửa; không phải do lượt này.
