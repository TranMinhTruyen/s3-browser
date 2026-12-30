# rust-ui — SP-23/erd_gpui_trial — U8 — 2026-12-30
- Trạng thái: XONG (code và kiểm tự động); kiểm tay còn lại giao người dùng (đã đồng ý)
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/106-rust-tester.md, 105-planner.md

## Đã làm
- Code bước 1–5: `gc/display/data_grid/{mod,data_grid,selection,edit}.rs`, `gallery/data_grid.rs`, COMPONENTS.md.
- Sửa 4 lỗi lệch React trong `data_grid.rs` (`marks`, `index_column`, `data_cell`). Lượt trước không ghi từng lỗi; hành vi hiện tại của 3 hàm: ô đã sửa vẫn tô khi hàng bị đánh dấu xoá; số thứ tự hàng xoá bị gạch ngang, có vạch màu trạng thái; NULL ở hàng xoá giữ màu mờ, chỉ gạch ngang; ô đang chọn trên hàng có trạng thái trộn màu chọn với màu hàng.

## Kết quả (chạy sau 4 sửa)
- `gallery_u8`: 41/41 PASS. Cả crate: 428 PASS, 0 FAIL.
- `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test PASS). CẢNH BÁO "Test cũ không bị sửa" ở `erd_canvas`, `erd_graph`, `erd_selection`, `erd_style`, `fixtures/mod`, `metadata`, `schema_sql`: không do lượt này (U8 không sửa test), verifier đối chiếu với plan.
- Build release gallery (`x86_64-pc-windows-msvc`): sạch. Không còn tiến trình gallery nào đang chạy.

## Kiểm tay (bước 4 và 6)
- ĐẠT (light, medium): chạy gallery; chọn một ô; kéo chọn; kéo ra ngoài mép tự cuộn.
- ĐẠT: `--ready-file` (`{"section":"data_grid"}`).
- CHƯA kiểm: mọi điểm ở mục dưới; dark và cỡ small/large.

## Người dùng cần thử
Mở (từ gốc repo): `tools/erd-gpui-trial/target/x86_64-pc-windows-msvc/release/erd-gpui-gallery.exe --section data_grid`, thêm `--theme dark`, `--size small|large`. Lưới trên sửa được (100.000 dòng), lưới dưới rộng 100 cột chỉ xem.
- Cuộn dọc, ngang cả hai lưới → header và cột số đứng yên, không giật, không hở ô trống.
- Kéo mép phải header cột → đổi bề rộng, không nhỏ hơn mức tối thiểu (48).
- Double click mép đó → cột tự vừa nội dung, tối đa 600.
- Bấm header cột; Shift/Ctrl bấm cột khác → chọn một, một dải, hoặc nhiều cột rời.
- Bấm số thứ tự; Shift/Ctrl bấm hàng khác; bấm lại hàng duy nhất đang chọn → chọn hàng, dải, hàng rời; bỏ chọn.
- Bấm một ô, Shift bấm ô khác → chọn cả vùng.
- Giữ phím mũi tên đi quá mép (thêm Shift để mở vùng) → lưới cuộn theo ô con trỏ.
- Ctrl+C rồi dán vào Excel → đúng ô, NULL thành rỗng, ô có tab/xuống dòng không lệch cột.
- Double click, F2, hoặc gõ chữ trên ô → mở ô sửa, con trỏ chữ ở cuối (gõ chữ thì thay giá trị).
- Gõ tiếng Việt bằng bộ gõ ngay trên ô chưa mở → không mất hay đôi ký tự đầu.
- Đang sửa, cuộn cho ô khuất rồi gõ tiếp, cuộn về → chữ còn đủ, ô vẫn đang sửa.
- Enter hoặc bấm ô khác → lưu, ô và hàng tô vàng, vạch vàng ở cột số. Escape → không lưu.
- Tab, Shift+Tab ở cuối/đầu hàng → lưu, con trỏ sang hàng kế/trước; ở ô đầu và ô cuối lưới thì đứng lại.
- Mở ô NULL rồi Enter không gõ → vẫn NULL.
- Chọn vùng, nhấn Delete → thành rỗng; Ctrl+0 → thành NULL.
- Chuột phải trong/ngoài vùng chọn → giữ vùng / chọn ô đó; menu có Sao chép, Sao chép kèm tiêu đề, vạch ngăn, Đặt NULL, Xoá dòng.
- Menu, "Xoá dòng" → hàng tô đỏ, gạch ngang, không sửa được; chuột phải lại thấy "Khôi phục dòng".
- Đang mở menu, lăn chuột → menu đóng.
- Chuột phải ở lưới dưới → chỉ có hai mục sao chép.
- Mở ô cột thứ 3 (`status`), bấm nút "..." → ô đóng, giá trị thành "Giá trị đã chọn", không lưu chữ đang gõ; bấm giữ chưa thả thì ô chưa đóng.
- Chạy với `--open grid_menu` → menu hiện sẵn.

## Báo cho planner
- Hai điểm của bước 4 không thử tay được vì gallery (theo bước 5) không có nút kích hoạt: "thêm hàng mới → cuộn về góc trên trái, mở ô (0, 0); số hàng mới giảm → bỏ chọn" và `fit_columns`. Cả hai chưa được kiểm trên cửa sổ thật.
