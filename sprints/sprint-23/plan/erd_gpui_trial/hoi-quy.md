# Test hồi quy — SP-23/erd_gpui_trial

- Phần chung của `plan/erd_gpui_trial.md`. Đọc khi viết hoặc chạy test, verify, review.

## Test hồi quy
| Mã | Tester | Hành vi cũ → assert |
|---|---|---|
| RG-U11-01 | rust-tester | `parse(&[])` và mọi tổ hợp cờ cũ: `positions`, `frames` là `None`, field khác như cũ |
| RG-U11-02 | rust-tester | `appearance(Light)`, `appearance(Dark)` sau khi chuyển file: `default_edge_labels` `false`, `ui_scale` `Some(1.0)`, `lock_simplified_lod_size` `true`, `theme.surface.background` là `palette(mode).page`, `theme.edges.selected` là `palette(mode).accent` |
| RG-U11-03 | rust-tester | Chỉ khi vòng 2 được mở. Với `generate(50, 1)` và mỗi lựa chọn (`None`, từng bảng, từng FK): `labelled_edges` trùng đúng tập cạnh có `edge_style(..).show_label` là `true`; `build_graph` vẫn gán `label` cho cặp cột đầu của mọi FK. Test hiện có của `node_style`, `column_view`, `visible_rows`, `quantize_font` pass nguyên trạng |
| RG-U12-01 | rust-tester | `parse(&[])`: `schema_stdin` là `None`; `--emit-sql` một mình vẫn đọc được |
| RG-U13-01 | rust-tester | Engine không cửa sổ, mode ban đầu `IDLE_MODE`, đổi sang mode của `press(Some(Node))` ngay trước khi nhấn: kéo bảng → chỉ bảng đó dời, viewport không đổi; click bảng → bảng được chọn. Với `press(Some(Edge))`: click đường nối → cạnh được chọn |
| RG-U13-02 | rust-tester | `press(Some(MiniMap), _)`: `background` false, `mode` `Hand` (minimap không bao giờ bỏ chọn); `press(Some(Canvas), _)`: `background` true (click nền còn bỏ chọn). Phần chạy thật: (e), (g) ở U13 bước 5 |
| RG-U15-01 | rust-tester | Một nhóm nhỏ giữ đúng bố cục cũ: chạy `layout_graph` hiện nay với 6 bảng nối nhau (chuỗi 4 bảng, 2 bảng rẽ nhánh từ bảng thứ hai) ở `Medium`, ghi 6 `Rect` vào test trước khi có code U15; sau U15 lệch ≤ 1 px. Test `u3_b2_*`, `u3_b3_*` pass nguyên trạng |
| RG-U15-02 | rust-tester | Đường `--positions`: test hiện có của `parse_positions` pass nguyên trạng. Phần chạy thật: `relayout` có vị trí vẫn không gọi `layout_graph` (reviewer đọc diff, `screen.rs:138-141` không đổi) |
| RG-U16-01 | rust-tester | Mọi đường dẫn trong `gpui_kit::assets::Assets.list("")`: `AppAssets.load` trả đúng từng byte như `Assets.load`. Đường dẫn rỗng → `Ok(None)`; `icons/khong-co.svg` → `Err`, như `Assets` |
| RG-U17-01 | rust-tester | `hand_cursor` với `Port`, `Edge`, `EdgeLabel`, `MiniMap` và `part` là `None`, mỗi loại × `Arrow`, `OpenHand`, `ClosedHand`, `PointingHand`, `Crosshair` → `None` (con trỏ của kit giữ nguyên). Test U13 pass nguyên trạng |
| RG-U18-01 | rust-tester | Khung đã đủ lớn thì không vẽ thêm: `lens_frame` với lens đúng 16×10, 22×13, lens bằng panel → `None`. Test hiện có của `minimap_size`, `appearance` pass nguyên trạng |
| RG-U5-01 | rust-tester | `parse` với `[]` và từng cờ cũ trả `Args` như trước; `parse` vẫn từ chối `--section`, `--open`. Phần chạy thật: `tools:erd-gpui-trial` chép đúng `erd-gpui-trial.exe`, exe mở cửa sổ ERD (`rust-ui` ghi log) |
| RG-U5-02 | rust-tester | `style`, `press_scale` của `ActionIcon`, `Button` khi không tải: test U2 hiện có pass nguyên trạng, 2 theme, 3 cỡ |
| RG-U5-03 | rust-tester | `icons/zoom-in.svg`, `zoom-out.svg`, `table-2.svg`, `spline.svg` vẫn load được sau khi thêm icon; RG-U16-01 pass nguyên trạng |
| RG-U6-01 | rust-tester | `field_input::style` ở mọi `VisualState`, 2 theme, 3 cỡ trả như trước. Phần chạy thật: nút xoá của ô tìm ERD như U5 bước 6 |
| RG-U6-02 | rust-tester | Mọi trường `Palette` và token có trước U6 giữ nguyên giá trị ở 2 theme, 3 cỡ: test U2 hiện có pass nguyên trạng |
| RG-U7-01 | rust-tester | Dải không có tab cố định: `has_left_foot(Row { after_fixed: false }, x, pos, foot)` bằng `x >= foot` với `x` âm, 0, ngay dưới `foot`, bằng `foot`, lớn hơn, ở `pos` 0 và 50; `gallery_u7.rs` pass nguyên trạng |
| RG-U7-02 | rust-tester | `gallery_tabs.rs`, thêm case, không sửa case cũ: tab đầu bị kéo đi giữa 0 và `foot` khi dải chưa cuộn. `after_fixed` true, `pos` 0 và 0,5, `x` 0, 5, `foot - 0,1`, `foot` → đều `true`; `after_fixed` false, cùng các số đó → chỉ `x` bằng `foot` là `true`. Phải PASS ngay trên code cũ. Phần chạy thật: dải 2 của `gallery.ps1 -TabDrag` có vùng chân khác = 0 cả trước và sau khi sửa |
| RG-U8-01 | rust-tester | 39 test có sẵn của `gallery_u8.rs` pass nguyên trạng. Thêm một case: cùng một bảng mẫu có NULL, ô rỗng, tab, xuống dòng, chữ Nhật, `to_tsv` trên các hàng dựng lại từ `GridRows::get` cho đúng chuỗi như trên hàng gốc, có và không header. Phần chạy thật: 8f |
| RG-U9-01 | rust-tester | `select_input::style` ở mọi `VisualState`, 2 theme, 3 cỡ bằng `field_input::style(false, ..)` như trước (cao 32 / 36 / 40); test sẵn có của `gallery_u5.rs` (trừ hai dòng thêm vào `OPENS`) và của `gallery_u9.rs` (trừ ba case `u9_b7_*`) pass nguyên trạng. Phần chạy thật: ba ô chọn ở mục `inputs` của gallery không đổi cỡ |
| RG-U9-02 | rust-tester | Bảy giá trị `--open` có trước U9 bước 7 vẫn ra đúng `OpenId` và mục như cũ (bảy dòng đầu của `OPENS` trong `gallery_u5.rs`, không sửa). Phần chạy thật, `rust-ui` mở một lần: `--section mongo` không có `--open` vẫn ở chế độ Lưới với dữ liệu mẫu cũ |
| RG-U19-01 | rust-tester | `parse` với từng cờ đo trả `Args` như trước (không tự từ chối); test hiện có của `cli.rs`, `bench.rs`, `trace.rs`, `positions.rs` pass nguyên trạng ở cả `cargo test` và `cargo test --features measure` |
| RG-U20-01 | rust-tester | `node_style` ở zoom 0,1 và 1, chọn và không chọn, 2 theme: màu nền, header, viền và độ dày 1,5 / 3 / 5 / 14 như cũ |
| RG-U20-02 | rust-tester | `shows_minor_grid` ở 0,1, 0,29, 0,3, 1, 2 trả false, false, true, true, true như cũ |
| RG-U21-01 | rust-tester | Test minimap hiện có trong `erd_canvas.rs`, `erd_pointer.rs` (`minimap_size`, `appearance`, `lens_frame`, `press` ở minimap) pass nguyên trạng; `MINIMAP_MERGE_MIN` là 300. Phần chạy thật: ảnh (d), (f) ở U21 bước 5 |
| RG-U22-01 | rust-tester | Trước khi có code U22, ghi vào test độ dài và một giá trị băm viết tay (FNV-1a) của `to_sql(&generate(200, 1))`; sau U22 bằng đúng số đó. Test của `schema_sql.rs`, `metadata.rs`, `erd_graph.rs`, `cli_inputs.rs`, `erd_style.rs` giữ mọi assert |
| RG-U23-01 | rust-tester | Test hiện có của `node_style`, `shows_header_text`, `node_size`, `visible_rows`, `quantize_font`, `hand_cursor` và RG-U13-01 pass nguyên trạng. Phần chạy thật: cặp ảnh ở U23 bước 4, (a)–(f) ở bước 5 |
| RG-U24-01 | rust-tester | `parse_gallery` với `[]` và từng cờ cũ trả `GalleryArgs` như trước, thêm `glass: Off`; `parse` của ERD từ chối `--glass`. `gallery_u5.rs` pass, chỉ thêm field ở `gallery_defaults()` |
| RG-U24-02 | rust-tester | Test hiện có của `theme_tokens.rs`, `theme_kit.rs`, `component_style.rs`, `gallery_u5..u9.rs`, `gallery_tabs.rs`, `field_input_u6.rs` pass nguyên trạng: `style()`, màu, cỡ không đổi. Từ U26, `gallery_u5.rs` và `cli.rs` chỉ chạy ở U28 (`dong-task.md`). Phần chạy thật của năm dòng RG-U24-02 đến RG-U27-01 làm ở đợt cuối (`dot-cuoi.md`): ảnh ERD so với `gt/out/glass/erd-before/` đạt `kinh.md` §So ảnh ERD (mọi kênh lệch ≤ 1 mức, ≤ 100 điểm khác mỗi ảnh); bảng `-TabDrag`, `-MongoRow` khi kính tắt như U24 bước 1 |
| RG-U25-01 | rust-tester | `colors`, `press_scale` với mọi biến thể × trạng thái × 2 theme: ghi giá trị trước khi có code U25, sau đó bằng đúng. Phần chạy thật: kính tắt, nhấn nút vẫn co tức thời như D7 |
| RG-U25-02 | rust-tester | `parse_gallery` với `[]`, từng cờ cũ và `--glass` trả `GalleryArgs` như trước, thêm `still: false`; test `parse` của ERD pass nguyên trạng. Phần chạy thật: `main.rs`, `erd/` không có diff, ERD vẫn theo "Animation effects" của Windows |
| RG-U26-01 | rust-tester | `style()` của `field_input`, `select_input`, `list_row`, `badge` ở mọi `VisualState`, 2 theme, 3 cỡ: test sẵn có pass nguyên trạng. Phần chạy thật: kính tắt, công tắc và đoạn chọn vẫn trượt bằng `transition` cũ |
| RG-U27-01 | rust-tester | Test sẵn có của `gallery_u7.rs`, `gallery_tabs.rs`, `gallery_u8.rs`, `gallery_u9.rs` pass nguyên trạng, không thêm hay sửa case. Phần chạy thật: `data_grid` đứng yên khi kính tắt ≤ 70 MB |
| RG-B1-01 | go-tester | `OpenErd`, `TakeErdRequests`: test hiện có của `submoduleErdMng` và handler pass nguyên trạng |
| RG-F1-01 | react-tester | `HasErdRust` trả false → danh sách mục menu của schema, database, profile y như trước; "View ERD" vẫn gọi `OpenErd` với đúng tham số cũ |
| RG-F1-02 | react-tester | `HasErdRust` trả true → menu không có "View ERD" (profile chưa nối, database của PostgreSQL) cũng không có mục mới |

- Test cũ phải pass nguyên trạng: toàn bộ, trừ các dòng dưới.
- Test cũ được phép sửa theo plan:
  - U20: test của `node_style`, `focus_table` trong `gt/tests/` đang ghi số 0,29 / 0,3 làm ngưỡng hiện cột: thay số bằng `DETAIL_MIN_ZOOM` (và giá trị ngay dưới nó), giữ nguyên điều được assert. Test của `shows_minor_grid` không sửa.
  - U22: chỉ đổi kiểu, không đổi điều được assert. `fixtures/mod.rs`, `metadata.rs`, `schema_sql.rs`: `.to_string()` khi dựng schema → `.into()`, hàm phụ `strings`, `names` trả `Vec<SharedString>`, `String::as_str` → `|n| n.as_str()`. File test khác chỉ sửa dòng báo lỗi kiểu.
  - `gt/tests/gallery_u8.rs`: bỏ dòng tắt và thêm case (đã xong, log 106); bước 8 chỉ thêm `u8_b8_*` và case của RG-U8-01, không sửa case cũ (chúng không dùng `GridData.rows`).
  - `gt/tests/gallery_u9.rs`: siết một assert theo §Thứ tự chạy mục 5a (đã xong); thêm RG-U9-01 (đã xong); sửa ba case `u9_b7_*` theo case U9 b7 (đã xong); bước 8 chỉ sửa `u9_b7_style_xs_is_the_small_select` và thêm hai case `u9_b8_*`, không sửa case khác.
  - `gt/tests/gallery_u5.rs`: `OPENS` thêm hai dòng (U9 b7m), độ dài mảng 7 → 9; `gallery_defaults()` thêm `glass: GlassMode::Off` kèm import (U24), `still: false` (U25); không đổi assert.
  - `gt/tests/gallery_glass.rs`: U24 bước 10a, đúng tám chỗ ở mục Test của `U24.md`; U25, U26 làm lại theo Solis: đúng danh sách ở `logs/erd_gpui_trial/161-planner.md` §Test phải đổi.
  - Hai dòng dưới không đổi assert nào.
  - `gt/tests/cli.rs`: hai chỗ dựng `Args` bằng literal thêm field mới với giá trị `None` (U11 thêm `positions`, `frames`; U12 thêm `schema_stdin`).
  - `frontend/src/test/pages/sql/navbar/DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx`: factory mock của dbhandler thêm `HasErdRust`, `OpenErdRust`; `callIPC` mock trả `false` khi được gọi với `HasErdRust`.
