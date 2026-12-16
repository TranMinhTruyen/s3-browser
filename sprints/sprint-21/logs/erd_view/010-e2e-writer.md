# e2e-writer — SP-21/erd_view — VF-ERD-01..11 — vòng 1 — 2026-12-15
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Chưa chạy Playwright (việc của verifier). Rủi ro cần verifier xem khi chạy: (1) ERD hiện ON DELETE ở panel phải là chuỗi chứa `CASCADE` (assert dùng regex không phân biệt hoa thường); (2) VF-ERD-05 giả định backend trả lỗi trong `role=alert` khi sai kiểu cột trên PostgreSQL; (3) spec kiểm console sạch cả ở trang ERD, nên lỗi console do lỗi IPC cố ý của VF-ERD-05 (nếu có) sẽ làm fail case: nếu xảy ra thì ghi cho react-frontend, không nới assert.
- Code lệch plan (đã đối chiếu mục "Điều chỉnh sau khi code"): nút zoom/fit ở thanh nổi (spec không dùng), tên khoá ngoại chỉ hiện trên đường chọn (spec đọc ở danh sách/panel). Không có lệch làm case không viết được.
- Báo cho planner: không có
## Kết quả
- File: `sprints/sprint-21/verify/erd_view/scenario.md`, `verify.spec.mts` (biome, oxlint: sạch; biome chỉ in cảnh báo schema 2.6.6 so với CLI 2.6.11).
- Case: auto-ui 10 (VF-ERD-01..10; VF-ERD-06 là 3 test MySQL, MariaDB, SQL Server), manual 1 (VF-ERD-11). Docker profile: `db`, `mssql`.
- Ảnh: VF-ERD-01-01..04, 02-01..02, 03-01..02, 04-01..02, 05-01..02, 06-01..03, 07-01, 08-01..02, 09-01, 10-01..04.
## Vòng 2 (theo 011-verifier.md)
- VF-ERD-01: đếm 6 đường nối (hằng `EDGE_COUNT`, comment giải thích một đường mỗi cặp cột), vẫn kiểm "Foreign keys (5)" ở danh sách trái.
- VF-ERD-04: khối xem trước chọn bằng `pre` thay `code`.
- VF-ERD-08: sau Connect assert dải thông báo và hai nút vẫn tắt, database `e2e_erd` còn mờ trên cây; thêm bước mở lại database rồi mới assert dải biến mất; thêm ảnh `VF-ERD-08-03` (08-02 là trạng thái sau Connect). scenario.md đã cập nhật.
- VF-ERD-10: cỡ giao diện đổi bằng slider (`getByRole('slider')`, phím mũi tên, kiểm `aria-valuenow`) thay combobox. Phần sau (Apply, đo font-size gốc 14/16/18, quét chữ bị cắt, đổi ngôn ngữ, Cancel) đọc lại, chưa chạy được tới nên chưa kiểm thực tế.
- Bỏ `serial` ở nhóm PostgreSQL và các nhóm MySQL/MariaDB/SQL Server: case độc lập; chỉ VF-ERD-01 (đếm khoá ngoại) phải chạy trước VF-ERD-04 trên cùng database, đã ghi trong comment và scenario.md.
<!-- end -->
