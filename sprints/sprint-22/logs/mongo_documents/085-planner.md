# planner — SP-22/mongo_documents — UI-14, UI-15 — vòng 2 — 2026-12-24
- Trạng thái: CHỜ TRẢ LỜI (Q37–Q40)
- Phản hồi log: 084-investigator.md
- Tiếp tục từ: 082-planner.md

## Cần xử lý
- orchestrator: hỏi Poll 1 rồi gọi lại planner kèm câu trả lời. Chưa có task F14, F15 để giao.
- orchestrator, ngoài Poll: log 084 "Phát hiện phụ" ghi trang sập ("Target crashed") ở lần kéo dài thứ 13 liên tiếp, tái hiện 3 lần trên frontend nhúng sẵn, chưa biết do app hay do Edge headless. Nếu xảy ra trên app thật, người dùng mất câu SQL chưa lưu. Q40 bao luôn việc kiểm này.

## Cần hỏi người dùng
### Poll 1
1. Q37 — header: `Mép dải tab`
   - Câu hỏi: Ở thanh tab S3, SQL và ERD, khi bạn kéo một tab quá đầu hoặc cuối dải thì tab nên dừng ở đâu? (Hiện nay tab lấn khoảng 16px ra viền trái, và đè lên nút + ở bên phải.)
   - Dừng ở mép dải (Recommended): tab dừng đúng vị trí của tab đầu hoặc tab cuối, không đè viền khung hay nút +; cạnh ngoài thẳng xuống như tab đầu và tab cuối lúc bình thường.
   - Cho lấn ra ngoài: như hiện nay, tab còn trượt thêm khoảng 16px, đè lên viền và nút +; luôn đủ hai chân cong.
2. Q38 — header: `Khoảng đệm`
   - Câu hỏi: Khi kéo tab ở S3, SQL và ERD và dừng tay đúng chỗ phủ một nửa tab bên cạnh, tay rung vài pixel làm tab bên cạnh nhảy qua nhảy lại. Bạn muốn xử lý thế nào?
   - Có khoảng đệm (Recommended): tab bên cạnh vẫn nhường khi bị phủ một nửa; muốn nó trở về phải kéo ngược thêm khoảng 1/10 bề ngang tab (20px), nên không nhảy qua lại.
   - Không có đệm: nhường và trở về cùng tại đúng một nửa; rung tay ở đó thì tab nhảy qua lại.
3. Q39 — header: `Lúc thả tab`
   - Câu hỏi: Khi bạn thả tab đang kéo ở S3, SQL và ERD, tab nên về chỗ thế nào? (Hiện nay tab đứng yên khoảng 4–5 khung hình rồi nhảy thẳng vào chỗ, trông như bị giật.)
   - Trượt vào chỗ (Recommended): tab trượt mượt vào chỗ trong khoảng 0,15 giây; Windows đang tắt hiệu ứng chuyển động thì vào chỗ ngay.
   - Nhảy ngay: tab vào chỗ không có hiệu ứng, như hiện nay.
4. Q40 — header: `Kéo giật`
   - Câu hỏi: Kéo tab SQL đã mở trên Edge chạy ẩn không có khung hình nào chậm, nên chưa tìm được chỗ máy xử lý chậm gây giật. Cũng ở đó, trang bị sập khi kéo dài khoảng 13 lần liên tiếp, chưa biết app thật có bị không. Bạn muốn làm theo thứ tự nào?
   - Sửa rồi kiểm app (Recommended): sửa các điểm gây cảm giác giật đã thấy (tab bên cạnh nhường muộn và các mục bạn chọn ở những câu trên), rồi kéo 20 lần dài trên app desktop; còn giật hoặc bị sập thì báo lại để xử lý tiếp.
   - Kiểm app trước: đo giật và thử lỗi sập trên app desktop hiện tại trước, có kết quả mới lập việc sửa; thêm một lượt đo.

## Kết quả
- File đã sửa: `plan.md` (trạng thái, UI-14, UI-15, Q35–Q40; câu của sprint-23 chuyển sang `plan/history.md`), `plan/history.md`. `plan/mongo_documents.md` chưa sửa: sẽ rút gọn F12, F13 và thêm task trong một lần, sau khi có câu trả lời.
- Đã quyết (kỹ thuật): cách (a) của log 084, giữ `DragOverlay`, ảnh kéo mang hình tab đang chọn. Cách (b) loại: mất chân cong, bị dải cắt mép, vùng cuộn phình.
- Đã quyết: nhấn Esc khi đang kéo → tab về chỗ cũ, vẫn được chọn (theo Q35, chọn xảy ra ngay khi bắt đầu kéo).
- Không đưa vào F15: bỏ `animation-timeline`, `clip-path`, `:has()`, `transition`, giữ nguyên thứ tự DOM của panel. Đo Đ3 không cho thấy cách nào giảm khung hình chậm ở tốc độ thường.
- Tab chưa mở lần nào khi kéo: thêm 1 khung hình 34 ms lúc bắt đầu (tải nội dung, hệ quả đã nêu ở Q35).

Test cũ được phép sửa (theo log 082, đưa vào plan khi có task):

| Test | Hành vi cũ → mới | Căn cứ |
|---|---|---|
| `TabDragPreview.test.tsx:34-43` | miếng rời bo bốn góc, có viền → hình tab đang chọn | UI-14 |
| `ErdApp.tabDrag.test.tsx:104-120` | kéo không đổi tab đang chọn → chọn tab khi bắt đầu kéo | Q35 |
| `SortableTabRow.test.tsx:203-221`, `ErdApp.tabDrag.test.tsx:225-243` | nhường khi phủ 90% → một nửa | Q36 |

Mã dự kiến giữ như log 082: F14, F15, RG-F14-01, RG-F15-01, PERF-F15-01, VF-MGD-16, VF-MGD-17.
