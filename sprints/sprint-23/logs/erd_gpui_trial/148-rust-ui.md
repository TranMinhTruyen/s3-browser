# rust-ui — SP-23/erd_gpui_trial — U24 bước 2–9 — vòng 1 — 2026-12-31
- Trạng thái: DỪNG: code bước 2–9 xong, phép thử (a) chưa đạt và (b) chưa kết luận được vì Windows đang tắt hiệu ứng trong suốt
- Phản hồi log: 146, 147 (test viết trước đã pass)
- Tiếp tục từ: 145

## Cần xử lý
### Cần hỏi người dùng
Phép thử (a): `--glass window` chỉ hiện nền xám đặc, không thấy sọc phía sau, chữ mờ khó đọc. Máy đang tắt "Hiệu ứng trong suốt" (`EnableTransparency = 0`). Không đổi cài đặt máy. Xử lý thế nào?
1. Bạn bật Settings > Personalization > Colors > Transparency effects, chạy lại phép thử (a), (b) (Recommended)
2. Giữ chế độ "Mờ xuyên cửa sổ" nhưng chấp nhận chưa kiểm được độ mờ; ghi rõ trong REPORT
3. Bỏ chế độ "Mờ xuyên cửa sổ", chỉ giữ "Nền màu mẫu"

## Thiết kế
- U24 b2–3: `GlassMode` + cờ `--glass` (`cli.rs`); `theme/glass.rs` hàm thuần (`active`, `surface`, `filled`, `root_tint`, `popover`, `over`, `contrast`, `backdrop`, `glow_at`, `strips`, `press_target`, `lift_target`). Vì sao: số và màu nằm ở `theme/`, test được không cần cửa sổ.
- U24 b4: `gc/glass.rs` `layer(style, radius, motion)` — một `canvas`; `struct Pane` giữ khung, bán kính, style để hàm vẽ không quá 4 tham số.
- U24 b5–7: `set_look` (`gallery/look.rs`) là lối duy nhất đổi theme, kính; `glass_bar` ở đáy; `sample_backdrop` một `canvas`. `Gallery.glass_kind` nhớ lựa chọn khi tắt.

## Kết quả
- File tạo: `gt/src/theme/glass.rs`, `gt/src/gc/glass.rs`, `gt/src/gallery/look.rs`. File sửa: `gt/src/cli.rs`, `gt/src/theme/mod.rs`, `gt/src/gc/mod.rs`, `gt/src/gallery/mod.rs`, `gt/src/bin/erd-gpui-gallery.rs`, `gt/scripts/gallery.ps1`, `gt/scripts/README.md`. Không thêm crate. API thiếu trong plan: `Window::pixel_snap_point` (đọc source crate).
- Kiểm tra: `s3b-check verify --only ui` ĐẠT (fmt, clippy, test PASS); 528 test pass, 0 fail; `tests/gallery_glass.rs` 25/25. Build release xong.
- Đã rà lại: 10/10 file. Tự tìm thấy và đã sửa: vạch sáng ngang trong vầng sáng ở góc bo (mép ô cắt lẻ điểm ảnh); hàm vẽ 5 tham số (gộp vào `Pane`).

### RAM (PWS trung vị, MB; sáng, medium, đọc sau 15 s, 3 process)
| mục | before | u24 off | u24 sample | u24 window |
|---|---|---|---|---|
| buttons | 42.0 | 41.8 | 42.0 | 37.6 |
| display | 40.0 | 40.3 | 40.5 | 35.9 |
| inputs | 41.0 | 41.3 | 41.3 | 37.1 |
| combobox | 41.3 | 41.5 | 41.7 | 37.3 |
| modals | 38.2 | 38.5 | 38.7 | 35.4 |
| tabs | 41.8 | 42.0 | 41.8 | 37.6 |
| data_grid | 66.6 | 67.8 | 67.9 | 64.6 |
| mongo | 40.4 | 40.5 | 40.5 | 36.3 |

- `data_grid` `off` − `before` = +1,2 MB ở 3 lần (vượt 1,0) nên đo lại 5 lần mỗi bên: `before` 66,6, `off` 66,6 (+0,0). Đạt; không sửa code. CSV 5 lần: `gt/out/gallery-ram-*-data_grid-5.csv`.
- Kính bật trừ kính tắt: nhiều nhất +0,2 MB; `data_grid` dưới 70 MB ở mọi chế độ. Số `window` đo khi hiệu ứng trong suốt đang tắt, cần đo lại nếu bật.

### CPU đứng yên 10 s (% một nhân, trung vị 3 lần)
| mục | off | sample | window |
|---|---|---|---|
| buttons | 0.63 | 0.94 | 0.78 |
| data_grid | 0.78 | 0.47 | 0.94 |
| mongo | 1.09 | 0.47 | 1.09 |

Đạt (cao hơn `off` nhiều nhất 0,31 điểm %).

### Phép thử (ảnh ở `gt/out/glass/probe/`)
- (a) KHÔNG ĐẠT, lý do và câu hỏi ở trên. Riêng đổi công tắc khi đang mở (off, sample, window theo cả hai chiều) đúng, không vùng đen, nhớ lựa chọn cũ.
- (b) Chưa kết luận: `PrintWindow` và chụp màn hình đều ra cùng nền xám.
- (c) Đạt: không vệt tối trong ruột, viền trong rõ, hai theme. Bóng chỉ vẽ trong dải dưới cạnh đáy nên vài hàng điểm ảnh ở góc bo, pill phía trên đáy không có bóng; khó thấy.
- (d) Đạt sau khi sửa vạch sáng: không lọt ra ngoài góc.
- (e) Đạt: `Root` không che nền ở `Sample`, `Window`.
- Code mẫu của (c), (d) đã xoá.

### Hành vi cũ (kính tắt)
- `-TabDrag`, `-MongoRow`: mọi dòng trùng bảng ở log 145.
- Gallery `buttons` so với `before.exe` (medium, sáng và tối): chỉ khác hàng 747–799 (dải đáy).
- Ảnh ERD (`gt/out/glass/erd-u24/`) so với `erd-before`: khác 30 (sáng), 28 (tối) điểm ảnh, lệch tối đa 1 mức. Hai lần chụp liên tiếp của cùng exe mới cũng lệch 40, 30 điểm ảnh cùng mức, nên là nhiễu render; không ra đúng 0 điểm ảnh.

### Khác
- Giao diện: đã xem cửa sổ thật, sáng và tối, cỡ medium (mục `buttons`). Chưa xem tay cỡ small, large.
- Dòng chưa có test: phần vẽ `gc/glass.rs`, `gallery/look.rs`, `glass_bar` và `sample_backdrop` trong `gallery/mod.rs`, `gallery.ps1`.
- Test cần tester xem: `verify` cảnh báo "Test cũ không bị sửa" ở `tests/gallery_u5.rs`, `tests/gallery_u9.rs` (mỗi file 2 dòng cũ); không phải thay đổi của bước này.
