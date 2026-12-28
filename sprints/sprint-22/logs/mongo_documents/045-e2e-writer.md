# e2e-writer — SP-22/mongo_documents — che đường dẫn máy trong ảnh VF-MGD-01..13 — vòng 5 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/044-verifier.md
- Tiếp tục từ: sprints/sprint-22/logs/mongo_documents/043-e2e-writer.md

## Cần xử lý
- verifier: chạy lại cả spec để ghi đè ảnh trong `verify/mongo_documents/out/`, rồi mở ảnh có thẻ "VF MGD SQLite" (ví dụ `VF-MGD-13-unsaved.png`) xác nhận đã che.
- orchestrator: các file dưới `verify/mongo_documents/out/` mà lượt chạy lại không ghi đè (cả `out/` đang chưa được git theo dõi):
  - `extra/`: 18 ảnh `size-<small|medium|large>-<776|900|1920>-<grid|tree>.png`, spec không sinh ra. Đã xem 1 ảnh (`size-medium-1920-grid.png`): không có đường dẫn; 17 ảnh còn lại chưa rà.
  - `results/`: 9 ảnh `VF-MGD-<01..06, 09, 11, 13>-fail.png` và 4 file `VF-MGD-<01, 09, 11, 13>-trace.zip` của các lượt chạy cũ. Đã xem 1 ảnh (`VF-MGD-09-fail.png`): không có đường dẫn; còn lại chưa rà. Trace có thể chứa đường dẫn (DOM, request), bước che không xử lý được trace; đề xuất không commit `results/`.
  - `data/mgd.db`: không phải ảnh, spec tạo lại mỗi lượt; đề xuất không commit.

## Kết quả
- `verify/mongo_documents/verify.spec.mts`: thêm `maskPaths`, gọi trong `shot` (đường chụp ảnh duy nhất của spec, gồm cả ảnh zoom và cửa sổ ERD). Mọi chữ trên trang khớp đường dẫn máy (ổ đĩa Windows, `/home/`, `/Users/`) được thay bằng `[đã che đường dẫn]`, kể cả tooltip đang mở và thông báo lỗi.
  - Không đổi bước kiểm, assertion hay code app. Che ngay trước lúc chụp nên không ảnh hưởng số đo của VF-MGD-07.
  - Không che giá trị ô nhập: không ảnh nào của spec mở form có đường dẫn.
  - Ảnh lỗi tự động của Playwright không đi qua `shot` nên không được che; theo config chúng nằm ở `frontend/e2e/.run/`, ngoài thư mục verify.
- `verify/mongo_documents/scenario.md`: thêm một câu mô tả việc che; bảng case và danh sách ảnh giữ nguyên.
- Thư mục verify không có helper riêng.
- biome, oxlint: sạch. Chưa chạy spec.
