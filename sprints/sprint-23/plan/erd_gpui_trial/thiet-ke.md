# Thiết kế chung của component — SP-23/erd_gpui_trial

- Phần chung của `plan/erd_gpui_trial.md`. Đọc cho U2, U5–U10 và khi review giao diện.

### Dữ liệu và chữ ký của U5–U9
Chữ ký ở mục Bước thực hiện của từng task và ở đây là hợp đồng giữa `rust-tester` và `rust-ui`. Mọi hàm là `pub`, thuần, không cần cửa sổ. Kiểu dưới đây có `Clone, Debug, PartialEq`; enum không chứa dữ liệu thêm `Copy, Eq, Hash`.

### Khung component (`gc/mod.rs`)
- Thư mục con như `FC/`, tên snake_case: `buttons/`, `display/{data_grid,json_list,mongo_view}/`, `inputs/combobox/`, `layouts/window/`, `modals/header/`, `tabs/`. Một component một file, struct cùng tên với React.
- `VisualState`, `ControlSize`, `ComponentStyle`, `ButtonVariant` và chữ ký `style` của component U2: §Dữ liệu và chữ ký của U2. Component U5–U9 có `style(state: VisualState, theme: &AppTheme) -> ComponentStyle`.

### Hợp đồng thiết kế
Giá trị chép từ `frontend/src/common/theme/design.css` (dòng ở `bs-4` §Token chung) vào `gt/src/theme/tokens.rs`; ngoài `theme/` không có mã màu, cỡ chữ, bo góc viết trực tiếp.

| Mã | Quy tắc |
|---|---|
| D1 màu | Một màu nhấn duy nhất. Nền chọn, nút chính: `accent_fill` `#06c` ở cả hai theme; chữ, viền, icon nhấn: `accent` (`#06c` sáng, `#2997ff` tối). Xanh lá, đỏ, vàng chỉ cho trạng thái và nút `Green`, `Red`. `color-mix` của CSS → `mix`, `fade` (§Dữ liệu và chữ ký của U2) |
| D2 bo góc | md 0,6875 rem cho mọi khung chữ nhật; sm 0,5 rem cho ô ≤ 22 px ở medium (checkbox, nút đóng, `ActionIcon` xs/sm); pill cho nút trong modal và `SearchInput` |
| D3 chữ | xs/sm/md/lg/xl bằng px theo cỡ giao diện: small 10/12/14/17/21, medium 12/14/17/21/28, large 14/17/21/28/34; micro 10 (large 12). Chỉ độ đậm 400 và 600 |
| D4 cỡ | Khoảng cách và khung tính bằng `rem(size, value)` (gốc 14/16/18 px); chiều cao, chiều rộng khung làm tròn về px chẵn, trừ node ERD và hàng danh sách (React không làm tròn); thanh tiêu đề `round(2,75 rem về bội 2 px) + 1 px`, phóng to thì bỏ 1 px |
| D5 chiều sâu | Không đổ bóng, không gradient (`Theme.shadow = false`): dùng màu bề mặt và viền 1 px `hairline`. GPUI không làm mờ nền: chỗ React dùng `--ds-frost` thì tô cùng màu nhưng đục 100% |
| D6 trạng thái | Hover: `Quiet` nền `ink` 8% (nguy hiểm: `danger` 10%), hàng danh sách nền `fill`, hàng chọn nền `accent_fill` chữ trắng; khoá: chữ `line`. Focus bằng phím: viền ngoài 2 px `#0071e3` |
| D7 nhấn | Mọi nút co 0,95 khi nhấn, giữ nguyên chỗ: nền và viền là lớp `absolute`, khi nhấn lùi vào 2,5% mỗi phía; icon × 0,95; chữ giữ cỡ. `reduced_motion`, khoá, đang tải → không co |
| D8 thanh tiêu đề | Nền `#000` ở cả hai theme, chữ trắng, chữ phụ `#a1a1a6`, mục chọn `#333336`, hover `#1d1d1f` |
| D9 modal | Tiêu đề ở giữa, dài thì cắt ba chấm; Cancel (viền) bên trái, nút chính (tô nền) bên phải, đều pill |
| D10 chữ dài | Một dòng, cắt bằng ba chấm, tooltip hiện đủ chữ khi bị cắt |

Các phần của SKILL.md không áp dụng vì frontend khác: chữ thân 17 px, vùng bấm 44 px, mọi nút pill, khối giới thiệu sản phẩm.

Khác biệt do D5 (làm mờ nền) và D7 (chữ không co) ghi vào `REPORT.md` là điểm khác không sửa được, người dùng đã chấp nhận (Q17).

Ngoại lệ M4: chỉ trong gallery và chỉ khi kính bật, D5 và D7 thay bằng [kinh.md](kinh.md); D1–D4, D6, D8–D10 giữ nguyên. `reduced_motion` của gallery chỉ lấy từ công tắc "Giảm chuyển động", không từ Windows, kể cả khi kính tắt (`kinh.md` §Nguồn chuyển động); ERD vẫn theo Windows.

### Quy tắc chung U5–U9 (Q11, Q14, Q15)
- Phụ thuộc: U18 và lượt test bổ sung (log 63), đều đã xong; rồi task liền trước. Không chờ 8b, 8c. Mỗi file `gc/` làm đúng hình, trạng thái, phím của file React cùng tên theo `bs-4` câu 3; nền theo `gt/COMPONENTS.md`.
- `frontend/` đã đổi sau khi điều tra: `bs-3`, `bs-4` lệch đường dẫn, số dòng hay hành vi → file React hiện tại thắng. Chữ ký và luật logic: §Dữ liệu và chữ ký của U5–U9.
- Icon chưa có trong bộ asset (`AppAssets::load` trả `Err`) → thêm tên vào `icon_assets!` ở `gt/src/assets.rs`, không nhúng cả catalog. U6–U9: trước khi vẽ, đối chiếu icon mà các file React của task import với `default-icons.txt` của crate `gpui-kit-assets` 1.2.0; tên không có ở đó và chưa có trong `icon_assets!` thì thêm ngay trong task, ghi tên vào log.
- Test của mỗi task ở file mới riêng: `gt/tests/gallery_u5.rs`, `gallery_u6.rs`, `gallery_u7.rs`, `gallery_u8.rs`, `gallery_u9.rs`; U7 bước 5 ở `gallery_tabs.rs`. Test cũ không sửa, trừ đúng một test: `u16_b1_list_merges_both_sources_sorted_without_duplicates` ở `gt/tests/assets.rs`, vì nó đếm đúng bốn icon thêm nên thêm icon là fail. `rust-tester` viết lại nó **một lần** ở lượt bổ sung của U5, theo dòng U16 b1 ở §Case mới; `rust-ui` không sửa. Từ đó U6–U9 thêm icon không phải đụng test này.
- Thiết kế: đọc file React đó trước khi viết; kết quả đúng §Hợp đồng thiết kế, kể cả phần bọc `gpui-kit` (màu, bo góc, focus của kit phải bị token ghi đè). File React khác một dòng D → theo file React, ghi vào `gt/COMPONENTS.md`.
- Nguồn case: `rust-tester` chuyển mọi case về logic trong test React của component đó (`frontend/src/test/components/**`) thành test Rust, cộng bảng "Case mới" và `style` ở 2 theme, 3 cỡ. Phần vẽ, focus, animation không unit test được: kiểm bằng gallery.
- Mỗi task thêm mục của mình vào `gt/src/gallery/<section>.rs` và dữ liệu mẫu vào `gt/gallery-data.json` (khoá = `section`): đủ biến thể và trạng thái, chữ dài bị cắt, chữ Việt, Nhật. Mục chạy đúng ở 2 theme, 3 cỡ là tiêu chí xong chung.
- Không được làm: sửa `frontend/`, số đo U4, U11; thêm tính năng React không có; để chữ hiển thị cố định trong `gc/`.
