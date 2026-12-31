# U11 bước 8: kiểm nhanh, đo hai bên, chấm cuối (NỢ SAU SHIP) — SP-23/erd_gpui_trial

- Phần của [U11.md](U11.md). Đọc kèm [U11-do.md](U11-do.md): luật so 6c, 6d; bước 7 điểm 2, 3 (`ERD_OFF`, cách chạy).
- Không agent nào chạy 8b, 8c trước khi người dùng mở lại phép đo (`plan/erd_gpui_trial.md` §Thứ tự chạy mục 6).

  8. **Sửa rồi đo lại**: planner viết cách sửa từ số đo, `rust-tester` viết test trước, rust-ui sửa. Vòng 1, 8a và sửa script theo 60 Hz (6c) đã xong. **8b → 8c chạy sau ship**, khi người dùng mở lại phép đo (Q35, §Thứ tự chạy mục 6); không đạt mới có vòng sau.

     XONG (log 44): **Vòng 1** (đã xong, log 44; số ở log 39, 41; dữ kiện crate ở `bs-7`). Minimap bỏ cạnh, toolbar và thanh bên thành view riêng có cache.


     Mỗi vòng đo từ nhẹ tới nặng, không nhảy bậc:
     - **8a. Kiểm nhanh** sau mỗi bản sửa: chạy thẳng exe như bước 7 điểm 3, nhưng `--positions` là `positions-2000-1.json` của phiên 8b gần nhất; không tắt gì, sáu ô, mỗi ô 3 lần (dưới 5 phút, ước tính). Báo người dùng trước như bước 7. Ô qua khi `drawMs` dài nhất của cả 3 lần ≤ 16,7. Log ghi trung vị, p95, dài nhất, số khung > 16,7 của từng ô, cạnh số trước khi sửa trên cùng máy.
       Bản sau vòng 1 đã qua cả sáu ô (log 44: dài nhất 5,6–12,6 ms), không đo lại 8a: 8b đo lại `drawMs` trên máy đang dùng.
       Có ô chưa qua → không đo hai bên, làm **8a-tách** trong cùng lượt: thêm lại tạm `ERD_OFF`, chạy từng giá trị ở mỗi ô chưa qua, mỗi giá trị 2 lần (tối đa 66 lần, dưới 19 phút, ước tính theo 42 lần dưới 12 phút của vòng 1), không tắt gì thì lấy số 8a. Các giá trị của vòng 2 là những phương án **đổi hình** để người dùng chọn, cộng hai mốc:
       - `node` (card trống), `minimap` (`Hidden`): mốc xem phần nào còn đắt.
       - `header-text`: không vẽ chữ tên bảng khi zoom < 0,3. Ở ô zoom 1 bỏ qua giá trị này và các tổ hợp của nó.
       - `arrows`: `target_marker` là `EdgeMarkerKind::None`.
       - `lod`: `EdgeLodPolicy::adaptive()` (`bs-7`, dòng `EdgeLodPolicy`). Ở zoom 1 bỏ qua: không đổi gì.
       - `header-text+lod`, `header-text+minimap`, `header-text+lod+minimap`.
       Chụp một ảnh zoom 0,1 cho `header-text`, `arrows`, `lod` vào `gt/out/card/options/` để đưa người dùng xem. Bỏ hết code tạm, rồi "Báo cho planner" kèm hai bảng và đường dẫn ảnh. Không tự sửa thêm, không tự chọn phương án đổi hình.
     - **Người dùng chuẩn bị trước 8b, 8c** (orchestrator nhờ, xong mới giao phép đo; agent không tự làm): tài khoản Windows đang dùng thuộc nhóm "Performance Log Users", đã đăng xuất rồi đăng nhập lại; màn hình 60 Hz cố định (Settings > System > Display > Advanced display, không chọn "Dynamic"); cắm điện; đóng S3Browser và S3Browser-dev; không dùng máy, không che cửa sổ trong lúc đo.
     - **8b. Đo hai bên, thu hẹp**: chỉ khi 8a có cả sáu ô qua.
       1. Build lại release cả hai bên từ code hiện tại, dù exe đã có: ở `gt/`, `cargo build --release --locked --features measure --target x86_64-pc-windows-msvc` (bản thường từ chối `--bench`, U19); `go tool wails3 task windows:build EXTRA_TAGS=devtools OUT_DIR=build/bin/bench`. Hai exe có giờ sửa mới hơn commit cuối của branch.
       2. Ở `gt/`: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure-smooth.ps1 -Runs 1 -PresentMon <đường dẫn>`, đủ sáu ô (khoảng 9 phút). Đường dẫn: `out/tools/PresentMon-2.6.1-x64.exe`; không có thì `out/tools/PresentMon.exe`; không có cả hai → `BLOCKED`. Log ghi phiên bản PresentMon (từ dòng đầu của `--help`), CPU, GPU, độ phân giải, tần số.
       3. Đạt cả sáu ô → báo xong, sang 8c.
       4. Có ô không đạt → đo lại đúng ô đó một lần, cùng buổi, `-Runs 3 -Zooms <z> -Scenarios <s>`, vì một lần đo dễ nhiễu; chấm ô đó theo bộ 3 lần, log ghi cả hai bộ số. Đạt → tính là qua 8b.
       5. Vẫn không đạt → không sửa code, "Báo cho planner" kèm số hai bên của mọi ô, và với ô không đạt: `naPct` từng lần, bảng các khung `gapMs` > 25 trong trace (chỉ số khung, `gapMs`, `drawMs`, `presentMs`), số khung `drawMs` > 16,7.
     - **8c. Chấm cuối**: chỉ khi 8b đạt sáu ô. Cùng máy, cùng bản build với 8b. Làm 6d đủ 5 lần × sáu ô (45–65 phút, orchestrator hẹn giờ với người dùng trước), thay bảng ở `REPORT.md` §3 và bỏ đoạn "Còn nợ, chưa đạt"; có ô không đạt thì thay đoạn đó bằng tên các ô không đạt. Chỉ số của 8c được dùng để chấm. Có ô không đạt → "Báo cho planner" với dữ liệu như 8b điểm 5, không đo lại để lấy số đẹp hơn. Đo xong chạy `go tool wails3 task tools:erd-gpui-trial` để exe cạnh app là bản thường. Orchestrator nhắc người dùng trả lại tần số màn hình cũ nếu đã đổi.
     - Lặp tới khi đạt; không giới hạn số vòng (yêu cầu người dùng). Không còn cách nào có số chứng minh → dừng, hỏi người dùng. Số của `all` ở 8a-tách vẫn > 16,7 ở một ô → chi phí sàn của crate đã vượt ngưỡng, planner báo người dùng ngay thay vì sửa từng phần.
