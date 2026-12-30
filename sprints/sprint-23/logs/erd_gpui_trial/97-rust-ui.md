# rust-ui — SP-23/erd_gpui_trial — U23 — vòng 1 — 2026-12-30

- Trạng thái: XONG phần code, KHÔNG ĐẠT 3 số đo của Tiêu chí xong (xem Báo cho planner)
- Phản hồi log: 96-rust-tester.md (test viết trước pass)
- Tiếp tục từ: lượt trước bị ngắt sau bước 1–3 (chưa có log); đã đọc diff rồi làm tiếp bước 4–6

## Cần xử lý

- Người dùng thử bằng chuột thật, ở vừa khung và dưới ngưỡng zoom 0,5:
  - (a) bấm bảng thì có viền chọn và dòng danh sách tô nền; bấm bảng khác thì bảng trước trở lại thường; bấm nền thì bỏ chọn.
  - (b) kéo bảng: card theo con trỏ, cạnh đi theo; thả ra thì đứng yên.
  - (d) rê chuột lên card: con trỏ thành bàn tay (`PostMessage`/`PrintWindow` không chụp được con trỏ).
- Planner: xem Báo cho planner.

## Thiết kế

- `table_node.rs`: hàm thuần `compact_card(bounds, style, zoom, ui_size) -> [PaintQuad; 3]` (nền card, header có đường dưới 1 px, viền ngoài).
- `screen.rs`: `struct CompactCard { name, style, ink, zoom, ui_size }` với `element` (một `canvas` cỡ card), `padding`, `shape_name` (bỏ qua khi không có tên hoặc card ngoài content mask; chỉ `truncate_line` khi tên rộng hơn chỗ), `paint` (trong content mask của card: nền, header, tên, viền). `node_renderer` trả canvas khi `style.compact`; nhánh có cột giữ cây `div`.
- Padding và chiều cao header được `window.pixel_snap` như layout làm tròn; không làm thì tên dài bị cắt muộn một ký tự so với u22.

## Kết quả

### Bước 4 — so ảnh u22 / u23 (vừa khung, dưới ngưỡng, tên dài; 2 theme, 3 cỡ)

Đạt. Lúc đầu tên dài cắt muộn một ký tự ở cỡ vừa (đã sửa bằng `pixel_snap`). Sau sửa: không điểm ảnh nào lệch quá 1 px, trừ dòng của bảng tên `dong_1\ndong_2` (u22 hai dòng bị cắt, u23 một dòng như plan yêu cầu). Ảnh ở `tools/erd-gpui-trial/out/u23/{before,after}`.

### Bước 5 — cùng kịch bản `PostMessage` trên exe u22 và u23

| Dòng | Kết quả |
|---|---|
| (a) chọn, đổi chọn, bỏ chọn | Giống u22 (lệch ≤ 1 px) |
| (b) kéo, giữ, thả | Giống u22 |
| (c) kéo đè bảng khác và cạnh | Giống u22. Ảnh đang giữ ở vừa khung có hai trạng thái tuỳ thời điểm chụp; cả hai exe đều ra cả hai, cặp cùng trạng thái lệch ≤ 1 px; ảnh sau khi thả giống nhau |
| (d) con trỏ bàn tay | Không kiểm được bằng `PostMessage` |
| (e) bấm bảng ở thanh bên, đổi theme và 3 cỡ | Giống u22 |
| (f) lăn qua ngưỡng 5 lần | Giống u22 ở mọi ảnh |

### Bước 6 — RAM, PWS (đỉnh) MB, trung vị 3 lần, N = 20

| Ca | u22 | u23 | Tiêu chí |
|---|---|---|---|
| fit | 89,3 | 85,9 | đạt (giảm 3,4) |
| zoom 0,5 | 88,9 | 87,9 | đạt |
| zoom 1 | 73,2 | 72,3 | đạt |
| pan (đỉnh) | 100,1 | 96,0 | đạt |
| zoom-through (đỉnh) | 104,6 | 109,8 | KHÔNG đạt (+5,2) |

| Ca dưới ngưỡng (0,49) | u22-near | u23-near | u22 đo lại hôm nay |
|---|---|---|---|
| fit | 89,1 | 85,7 | 89,1 |
| zoom 0,49 | 71,5 | 71,5 | 71,6 |
| pan (đỉnh) | 99,7 | 95,9 | 100,0 |
| zoom-through (đỉnh) | 104,7 | 109,8 (KHÔNG đạt) | 104,8 |

Đo lại u22 bằng bản sao `measure-ram.ps1` trong scratchpad (bỏ bước build, trỏ exe u22).

### Bench, avgMs / p95Ms, trung vị 3 lần

| Kịch bản | Mốc (u22, bước 1) | u23 | u22 đo lại hôm nay |
|---|---|---|---|
| pan | 18,01 / 31,49 | 17,16 / 20,10 | 19,38 / 33,06 |
| zoom | 16,72 / 18,59 | 16,96 / 19,15 | 16,95 / 19,59 |
| drag | 17,10 / 20,37 | 17,52 / 26,54 (p95 +30%) | 28,48 / 39,18 |

Đo thêm drag xen kẽ u22, u23, 5 cặp: u22 28,30 / 39,88; u23 21,63 / 35,48; u23 thấp hơn ở cả 5 cặp. Máy lúc đo không ổn định nên so với mốc cũ không kết luận được. Số thô: `out/u23/bench-u23.csv`, `bench-u22-today.csv`, `bench-drag-ab.csv`.

### Kiểm tra

- `s3b-check verify --only ui`: fmt, clippy, test ĐẠT (387 pass, 0 fail, gồm 5 test U23). Cảnh báo "Test cũ không bị sửa" đến từ file test, tôi không sửa test.
- `cargo build --release --locked` và `cargo check --all-targets --features measure`: không cảnh báo.
- Sau bước 4–6 chỉ bỏ một `.into()` thừa (clippy bắt) và chạy `cargo fmt`; không đổi hành vi nên không chụp, đo lại.
- Đã rà 3/3 file của task (`table_node.rs`, `screen.rs`, `REPORT.md`); lỗi tự tìm và sửa: cắt tên muộn một ký tự, `.into()` thừa.
- Không đọc `systematic-debugging/SKILL.md` khi sửa lỗi cắt tên; nguyên nhân được dò trong source `gpui`.
- Nhánh canvas (shape, dấu `…`, content mask) không có unit test, chỉ kiểm bằng ảnh.

## Hàm đã sửa

- `compact_card` (`src/erd/table_node.rs`, mới): ba quad của card thu gọn.
- `CompactCard::{element, padding, shape_name, paint}` và `node_renderer` (`src/erd/screen.rs`): node thu gọn vẽ bằng một canvas.

## Báo cho planner

1. Đỉnh RAM `zoom-through` cao hơn u22 khoảng 5 MB (109,8 so 104,6; near 109,8 so 104,7), lặp lại ở cả 6 lần đo u23 (107,0–110,4; ba lần u22 ở bước trước 102,8–105,1); u22 đo lại cùng ngày vẫn 104,8. Đỉnh này cũng vượt ngưỡng cổng 2 (109,2) 0,6 MB; trạng thái đứng yên vẫn đạt. Chưa tìm nguyên nhân. Code được giữ theo Tiêu chí xong.
2. Bench drag p95 vượt mốc hơn 10% (26,54 so 20,37), nhưng đo xen kẽ cho thấy u23 không chậm hơn u22 trong cùng điều kiện.

Log đã đọc: 95-rust-ui.md, 96-rust-tester.md.
