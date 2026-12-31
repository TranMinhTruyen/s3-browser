# Checklist — SP-23/erd_gpui_trial

- Phần chung của `plan/erd_gpui_trial.md`.

## Checklist verifier
- [ ] `s3b-check verify --only ui` có dòng của `tools/erd-gpui-trial` và PASS (không nhận kết quả bỏ qua).
- [ ] `git diff --stat` so với staging chỉ có `tools/erd-gpui-trial/**`, `sprints/sprint-23/`, `memory/`, các file ghi ở mục File của U12, B1, F1, bindings sinh lại và test của chúng; `git status` không hiện `target/`, `out/`, `build/bin/`, exe của PresentMon.
- [ ] `go tool wails3 task tools:erd-gpui-trial` chép được exe vào `build/bin/`; lệnh ở case "chạy thật" của U12 mở đúng cửa sổ.
- [ ] Log U13 có kết quả đủ (a)–(i) của bước 5; dòng không tự kiểm được thì có kết quả người dùng kiểm tay.
- [ ] Log U14 có 4 ảnh góc header ở zoom 2; log U15 có ảnh Fit view 1000 và 2000 bảng là khối hai chiều, kèm số PERF-U3-01, PERF-U15-01.
- [ ] Log U16 có 2 ảnh đủ icon và cỡ exe trước, sau; log U17 có kết quả (a)–(g), dòng không tự kiểm được thì có kết quả người dùng xem; log U18 có 8 ảnh thấy khung minimap và ba kiểm thêm.
- [ ] `gc/` không có `use crate::erd` hay `use crate::schema`; mã màu (`rgb(`, `rgba(`, `hsla(`, `#rrggbb`) chỉ có trong `gt/src/theme/`; `gt/src/` không gọi `shadow` ngoài `shadow = false`, không gradient, trừ `theme/glass.rs`, `gc/glass.rs`, `gallery/look.rs`, `gallery/mod.rs` và nhánh kính bật của component; không độ đậm chữ ngoài 400 và 600.
- [ ] Mọi số trong `REPORT.md` có dòng CSV hoặc JSON tương ứng ghi trong log U4 hay U11; cổng 1 chấm đúng ngưỡng của U11; không còn code đo tạm của U11 bước 1, 7 và 8 (`grep -rn ERD_OFF gt/src` rỗng).
- [ ] Chỉ khi vòng 2 được mở: log của U11 bước 8 vòng 2 có số pixel khác cho đủ các cặp ảnh ở điểm 1; điểm 2 hoặc 3 bị bỏ thì log ghi lý do kèm cặp ảnh.
- [ ] Nợ 8b, 8c (Q35): `REPORT.md` §3 có đúng đoạn "Còn nợ, chưa đạt" ở §Thứ tự chạy mục 6. Log verifier ghi `CHƯA ĐO` cho mục tiêu "Mượt hơn React"; dòng này không làm kết quả thành KHÔNG ĐẠT hay BLOCKED.
- [ ] Chỉ sau 8c (trước đó bỏ qua, ghi `CHƯA ĐO`): bảng "Mượt hơn React" lấy số hai bên cùng buổi, cùng máy, cùng cách đo, 5 lần, màn hình 60 Hz; `measure-smooth.ps1 -Analyze` trên bản chép của thư mục lần đo ra đúng số trong bảng, không lần nào không hợp lệ.
- [ ] Mở gallery ở 8 mục, 2 theme, 3 cỡ: không lỗi; đủ 30 cặp ảnh.
- [ ] Log U5 và U6 có kết quả ba điểm về nút xoá của ô tìm ERD.
- [ ] M3: ở `gt/`, `cargo test --locked --features measure` pass; exe bản thường với `--ready-file` thoát mã 1 đúng câu; log U19–U23 có bảng PWS `before`, `u19`, `u20`, `u21`, `u22`, `u23`, `u23a` đủ ca `fit`, `zoom`, `pan`, `zoom-through`, khớp số trong `REPORT.md`; dòng cổng 2 ở mục 1 của `REPORT.md` (tên mốc, số chấm, câu về đỉnh `pan` và `zoom-through` so với ngưỡng) lấy từ cột `u23a` của bảng RAM, chấm theo Quyết định 5, ghi rõ đỉnh zoom sát hay vượt ngưỡng và có lần vượt; log U21 có ảnh gốc, ảnh (a)–(f) và số hình gộp; log U23 có cặp ảnh trước/sau, kết quả (a)–(f), `u22-near`, `u23-near` và bench trước/sau; log "Làm nốt U23" có hai bảng của bước 10 khớp `gt/out/u23/zoom-series.csv`, cặp ảnh `after`/`after-a`.
- [ ] Trước ship: `gallery_u8.rs` không còn `#![cfg(any())]`; mọi điểm của U8 bước 4 và năm phép thử của bước 7 có kết quả trong log hoặc kết quả người dùng kiểm tay.
- [ ] Log sửa U7 bước 5 có ảnh ở 2 theme, 3 cỡ: tab cố định đang chọn, tab cuộn đầu đang chọn, dải đã cuộn, hai dải không có tab cố định.
- [ ] Log sửa U7 bước 6 có hai bảng 12 dòng của `gallery.ps1 -TabDrag`: trước khi sửa, dải 1 có vùng chân khác > 0; sau khi sửa, mọi dòng bằng 0 và vùng nút đóng khác > 0. Mở lại `1-held-light-medium.png`, `1-moved-light-medium.png` ở `gt/out/tab-drag/`: tab đang kéo có chân trái cong. Thiếu bảng sau khi sửa → KHÔNG ĐẠT.
- [ ] Log U9 có bảng RAM: mốc và ba trạng thái ở 10.000 document, 3 lần mỗi dòng; phần tăng thêm không vượt trần ở U9 §Ngân sách RAM.
- [ ] Log U9 bước 7 (bản sửa lần hai) có bảng 36 dòng của `gallery.ps1 -MongoRow` đạt điều kiện ở 7g, và 12 ảnh ở `gt/out/mongo-row/`; mở lại hai ảnh medium thấy hở trên = hở dưới. Thiếu bảng → KHÔNG ĐẠT.
- [ ] Log U8 bước 8 có bảng RAM bốn trạng thái và đo cuộn, đủ cột trước và sau, đo cùng script: không ô nào vượt trần, CPU cuộn không quá 1,10 lần bản trước, mọi dòng 8f đạt (số chấm là cột `u32` của 8g, khớp câu RAM trong `REPORT.md`). Tự đo lại một lần trạng thái đứng yên: không quá 70 MB.
- [ ] Log U9 bước 8 có hai bảng 66 dòng của `gallery.ps1 -MongoRow`: trước khi sửa, `name`, `value` ở `mongo_add_selected` có nền ô lệch hàng = 0; sau khi sửa đạt cả bốn điều kiện ở 8e. Mở lại `mongo_add_selected-light-medium.png`, `mongo_add_selected-dark-medium.png` ở `gt/out/mongo-row/`: ba ô nhìn rõ trên nền hàng đang chọn. Thiếu bảng → KHÔNG ĐẠT.
- [ ] M4: log U24 có bảng `before` đo trước khi sửa `gt/src/` và kết quả ba phép thử (c)–(e); log U28 có bảng `final` ba cột (`before`, `off`, `sample`) đủ 8 mục, khớp CSV và `REPORT.md`, không ô nào vượt `kinh.md` §Ngân sách RAM (ô vượt phải có câu người dùng chấp nhận). `data_grid`, `mongo`: `REPORT.md` ghi giữ hay bỏ kính; bỏ thì log U28 có số trước và sau (U27 bước 9), không bỏ khi mọi số đã trong ngưỡng. Tự đo lại một lần `data_grid` với `off`, `sample`: không quá 70 MB.
- [ ] M4: ảnh ERD ở đợt cuối đạt `kinh.md` §So ảnh ERD, log U28 có số điểm khác và mức lệch lớn nhất; `gt/src/`, `gt/scripts/`, `gt/tests/` không còn `GlassMode::Window`, `root_tint`, `set_background_appearance`; `--glass window` báo lỗi; `--glass` không có trong cách dùng của `erd-gpui-trial`; `main.rs`, `erd/`, `Cargo.toml`, `Cargo.lock` không đổi vì M4; đủ 22 ảnh ở `gt/report-images/glass/`.
- [ ] M4: log U28 có kết quả từng dòng A, B1–B12, C của `dot-cuoi.md`, kèm trạng thái "Animation effects" lúc thử; điểm từng không đạt có số của các bản đã đo và task gây ra; `REPORT.md` có số khi có chuyển động; `--still` không có trong cách dùng của `erd-gpui-trial`.

## Checklist review
- M4: nhánh `None` của `glass::active` giữ đúng cây phần tử cũ, không tạo state hay closure; `layer`, state chuyển động không nằm trong vòng lặp hàng, ô, node, option; code kính không gọi `request_animation_frame`; mọi đổi theme, cỡ, kính của gallery qua `set_look`; `set_reduce_motion_preference` chỉ ở `gallery/look.rs` (trước `return` sớm của `Off`) và `bin/erd-gpui-gallery.rs`; không có code chép từ Solis hay Smooth, không còn `glow_at`, `strips`, `lift_target`, `glass_style`.
- Khi kính tắt, giao diện đúng D1–D10 và giống file React cùng tên; điểm khác nào cũng có dòng trong `gt/COMPONENTS.md` hoặc `REPORT.md`.
- Bản thử không nằm trong bản cài, bản portable hay workflow; không đổi dependency của app. Máy không có `erd-gpui-trial.exe` cạnh app thì app chạy như trước, không thêm mục menu.
- B1: JSON chỉ đi qua stdin; dòng lệnh, log không có password, connection string hay nội dung schema; process con không gắn với ctx của lời gọi.
- Báo cáo không kết luận quá số đo; U5–U10 không đổi phần năm cổng.
- Chưa có số 8b, 8c không phải lỗi, không trả lại vì nó (Q35); chỉ là lỗi khi `REPORT.md` thiếu đoạn ghi nợ hoặc có chỗ nói ERD GPUI đã mượt hơn React.
- U11: kịch bản bench không đổi so với U4; node chỉ dựng hàng trong khung nhìn, cạnh vẫn bám đúng hàng.
- U11 bước 8: mọi chỗ đổi thứ `Toolbar`, `Sidebar` hiển thị đều notify đúng view đó hoặc `window.refresh()`; không closure nào cập nhật `Screen` khi `Sidebar` đang được cập nhật.
- U11 bước 8 vòng 2 (chỉ khi được mở): card vẽ cùng thứ tự lớp, màu, cỡ chữ với cây `div` cũ và không vẽ ra ngoài `bounds`; nhãn trong `store` luôn khớp `Selection` sau `select`, đổi theme, đổi cỡ; log có số pixel khác của từng cặp ảnh.
- U13: `pick_detail` gọi trước `set_tool_mode`; đặt lại `IDLE_MODE` chỉ sau khi engine đã nhận sự kiện thả; không đổi mode khi chuột di chuyển.
- U15: gom cạnh vào nhóm bằng một lượt duyệt; `layout_graph` cho cùng kết quả ở mọi lần gọi (không lặp theo thứ tự của `HashMap`); nhánh có `--positions` không đổi.
- U16: `AppAssets` không nuốt lỗi của `Assets`; không nhúng cả catalog icon.
- U17: lớp đặt con trỏ không có listener, không chặn chuột; `held` về `None` ở mọi đường thả chuột, kể cả thả ngoài cửa sổ; không có Win32 trong `gt/src/`.
- U18: lớp phủ chỉ vẽ khi `lens_frame` có giá trị; không giữ vùng đang xem của sơ đồ cũ sau khi dựng lại.
- U19: `measure_run.rs` là bản chuyển nguyên văn; bản thường không còn đường nào kéo feature `profiler` vào (`cargo tree -e features`). U20: số RAM trong báo cáo đo trên bản thường, ngưỡng chọn đúng luật ở Quyết định 15.
- U21: buffer được xoá ở mọi đường thoát của lớp phủ; dưới 300 bảng không có resolver; không giữ `borrow_mut` khi gọi hàm của kit. U22: không còn `.to_string()` hay `String::from` thừa trên tên của schema; `Cargo.toml`, `Cargo.lock` không đổi.
- U23: chữ và quad nằm trong content mask của card; `truncate_line` chỉ chạy khi tên rộng hơn chỗ; không shape tên của bảng ngoài khung nhìn; cây `div` của nhánh có cột không đổi; báo cáo không cộng mức giảm của `bs-13` vào số của U20. Sau "Làm nốt U23": giữ bản A thì prepaint không giữ `ShapedLine`; `REPORT.md` không ghi nguyên nhân rộng hơn điều đã đo; không còn code của phép thử `u23n`.
- U8 bước 8: `GridRows::get` không cấp phát, không duyệt; NULL chỉ nhận qua bit cờ, không qua chữ rỗng; mọi chỗ đọc vị trí cuối đều bỏ bit cờ trước khi cắt `text`; `new` assert chữ ngắn hơn 2^31 byte nên phép đổi sang `u32` không cắt mất số; gallery không gom 100.000 hàng thành `Vec` trước khi nén.
- Hàm `render` không tính layout, không tìm kiếm, không cấp phát theo tổng số bảng hay số dòng.
- Không được đổi: ERD hiện tại (`OpenErd`, `ERD/`), các DLL, `test-env/`, installer. App chỉ đổi đúng các file ghi ở B1, F1 và `Taskfile.yml` của U12.
