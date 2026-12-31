# rust-ui — SP-23/erd_gpui_trial — U28 — vòng 1 — 2026-12-31

- Trạng thái: ĐANG LÀM
- Phản hồi log: 163, 165, 168-rust-ui.md

## Đợt cuối: kết quả từng phần

- "Animation effects" của Windows: đang TẮT (SPI_GETCLIENTAREAANIMATION = False).
- Kiểm tự động: `s3b-check verify --only ui` ĐẠT (fmt, clippy, test của `tools/erd-gpui-trial` PASS); không sửa code, exe release trùng cỡ bản `u27`. Cảnh báo "Test cũ không bị sửa": `gallery_u5.rs`, `gallery_u9.rs` (của tester theo plan).
- Kiểm script: 4/4 báo đúng tham số, thoát mã 1, không tạo file, không mở cửa sổ.
- A1: ảnh ERD sáng khác 22 điểm, tối 28 điểm, lệch tối đa 1 mức: ĐẠT.
- A2: `-TabDrag` 14 dòng, `-MongoRow` 68 dòng, mọi dòng trùng log 145: ĐẠT.
- B (lượt tiếp, chấm lại từ ảnh/script lượt trước, không mở lại app): B1 đạt (chỉ khác vùng spinner đang quay), B2 đạt (spinner quay ngay), B6 đạt (thả ngoài và nút khoá không đổi điểm nào, icon co khi nhấn, Quiet có viền sáng góc), B7 đạt (vòng focus, ô lỗi viền đỏ, gõ tiếng Việt, thẻ sáng viền khi rê/nhấn rồi trở lại), B8 đạt (sáng, tối), B9 đạt (kéo đổi chỗ, dải đã cuộn, tab chọn liền khung), B12 đạt (co icon tức thời trùng before 0 điểm; công tắc, đoạn chọn trùng before).
- B3 đạt (giảm chuyển động: spinner đứng, màu rê/nhấn đổi tức thời 0,91,181 / 0,82,163, icon không co; tắt lại chạy), B4 đạt (đổi theme, kính, cỡ: giữ nguyên trạng thái), B5 đạt (--still đứng yên, công tắc tắt).
- B10 đạt phần: cuộn 100.000 dòng, không lộ dưới header, chọn vùng, menu chuột phải, chọn cột, sáng/tối. Sửa ô (nháy đúp) và kéo độ rộng cột: không lái được bằng PostMessage, kính tắt cũng y hệt: chờ người dùng.
- B11 đạt (Lưới, Cây, JSON cuộn, mongo_add, mongo_edit; sáng/tối).

### Trạng thái khi hết lượt (lượt này)
- COMPONENTS.md: đã thêm mục `## Kiểu kính trong gallery (M4)` (chưa bỏ kính ở mục nào; sửa lại nếu số đo vượt trần). scripts/README.md: thêm một câu về `report-images/glass/`.
- C1 + C4 đang chạy nền (bắt đầu trong lượt này, script `gallery.ps1 -Ram` qua `-ExecutionPolicy Bypass` như README): `final-before`, `final` off, `final` sample, rồi `-Motion` buttons,display off và sample. Kết quả: `tools/erd-gpui-trial/out/gallery-ram-final*.csv`; xong thì in `ram.done` trong scratchpad. Trong lúc chạy không mở cửa sổ khác. CSV không đủ dòng (bị ngắt khi agent kết thúc) thì chạy lại chuỗi đó.
- C2 + C3: chưa đo; script đã viết, chưa chạy thử: `out/glass/c.ps1` (cần `lib.ps1` cạnh nó): `-Mode dg`, `-Mode cpu -Runs 5`, `-Mode mongo`. Toạ độ thanh cuộn của chế độ Cây/JSON chưa kiểm: xem ảnh `c_m_*.png` sau lần chạy đầu.

Còn lại: đọc C1/C4 và so trần; C2, C3; bảng điểm trượt của A–C; U28 bước 2, 3, 4, 5 (REPORT.md), 6 (rà lại COMPONENTS.md); hash `--base bcf8c200`.

## DỪNG theo yêu cầu người dùng (tạm dừng chuyển máy): không chạy tiếp đo

- Lúc kiểm (18:46) không còn tiến trình script đo hay `erd-gpui-gallery.exe` nào, nên không phải tắt gì.
- Chuỗi đo RAM xong 4/5 mục: `final-before` off, `final` off, `final` sample (mỗi mục đủ 8 section), `final` off `-Motion` (buttons, display). Chưa đo: `final` sample `-Motion`. Không có `ram.done`.
- Chưa so trần; C2, C3 chưa đo.
- File chỉ có ở máy này (`tools/erd-gpui-trial/out/`, đường dẫn tương đối với crate):
  - `out/glass/`: exe mốc `before.exe`, `u24.exe`, `u25.exe`, `u26.exe`, `u27.exe`, `erd-u24.exe`, `erd-u25.exe`, `erd-u26.exe`, `erd-u27.exe`; script `c.ps1`, `lib.ps1`; ảnh mốc `erd-before/`, `erd-final/`, `erd-u24/`, `erd-u24b/`, `probe/`.
  - `out/gallery-ram-*.csv`: số đo C1/C4 đã có (`before-off`, `final-before-off`, `final-off`, `final-sample`, `final-off-motion`, các bản `u24*`).
  - `out/components-before/`, `out/mongo-row-before/`: mốc A1, A2 (chỉ cần nếu chạy lại).
