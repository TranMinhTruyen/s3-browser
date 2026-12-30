# rust-ui — SP-23/erd_gpui_trial — U10 — vòng 1 — 2026-12-30
- Trạng thái: ĐANG LÀM
- Phản hồi log: không có
- Tiếp tục từ: không có

## Tiến độ
- [ ] Đọc nguồn React, gallery
- [ ] react-gallery/{index.html,main.tsx,shot.mjs}, scripts/gallery.ps1
- [ ] 30 cặp ảnh + ảnh small/large
- [ ] REPORT.md, COMPONENTS.md, scripts/README.md
- [ ] verify ui, rà code

## Thiết kế
- U10a: `react-gallery/main.tsx` một file, mỗi mục một hàm cùng bố cục gallery GPUI; chữ mẫu chèn vào i18n en; modal/toast mở trong trang, thao tác chuột trong `shot.mjs`; `gallery.ps1` điều phối, chụp GPUI bằng PrintWindow. Production Rust chỉ sửa điểm khác về token/cỡ trong `gc/` và `theme/`.
- U10b (sửa sau khi xem ảnh): `combobox.rs` danh sách thả `text_size` sm (`deferred` không thừa kế cỡ chữ); `app_toaster.rs` dùng `content` thay `message` (kit ép `text_sm`); `theme/mod.rs` overlay đen 0,6 trong `set_app_theme` (test cấm `apply_kit_colors` đụng overlay); `modals/mod.rs::frame` bỏ bóng (D5).
- U10c: `mongo_grid.rs` thêm `row_mark(DocState, &Palette) -> Option<Hsla>` dùng chung cho gutter và ô (tô cả hàng như `DataGrid.module.css`); `tab_frame.rs` (nút thêm, mũi tên), `search_input.rs` (xoá, tìm) `icon_rem(1.5)` theo lucide mặc định của React.
  Vì sao: chỉ token/cỡ/màu, không đổi API. Ước lượng: +30 dòng, 1 hàm mới.
- Không đổi mặc định `ActionIcon::icon_rem` (1.0; React 1.5): `src/erd/{chrome,screen}.rs` dùng mặc định, thuộc bản thử năm cổng và không nằm trong file được sửa.
