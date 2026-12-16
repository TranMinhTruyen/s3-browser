# code-reviewer — SP-21/sql_editor_hints — P1, B1, B2, B3, C1, T1 — vòng 2 — 2026-12-14
- Trạng thái: XONG (ĐẠT)
- Phản hồi log: 011-code-reviewer.md (mã vòng 1), 012 đến 016 (không chạy lại bộ kiểm)
## Cần xử lý
### Kết quả review lại
- P1: đã sửa đúng
- B1: đã sửa đúng
- B2: đã sửa đúng
- B3: đã sửa đúng
- C1: đã sửa đúng
- T1: đã sửa đúng (cả phần N11 và F12)
- Q1 [low]: không sửa, theo plan (`plan.md` §7 #47)

### Phát hiện mới
- Không có.

### Kế hoạch sửa
- Không có. Báo cho planner: không. Cần người dùng quyết: không.
- Bỏ qua được (low, không chặn): Q1

## Kết quả
- Cách kiểm: đọc code và diff `review-1.diff` → `review-2.diff`; số đo và kết quả test lấy từ log 014, 015, 016, không tự chạy lại.
- P1 (`mysql/schema.rs::schema_metadata`): 3 truy vấn không join. Bảng không có cột vẫn giữ; dòng PK nhận ra bằng `REFERENCED_*` NULL; FK gom theo (bảng, tên ràng buộc) liền nhau. Verifier đo 1.000 × 50 chạy riêng: MariaDB 1,15 s, MySQL 1,22 s (tiêu chí < 2 s).
- B1 (`SqlTabDetail.tsx`): ref được ghi ở cả `loading`, `ready`, `closed`; cây chưa `ready` thì giữ ref; ngắt kết nối thì xoá ref. Test (a) dùng `openDatabase` thật; react-tester ghi cả 2 test B1 fail với code cũ.
- B2 (`dbTreeStore.ts::loadDbSchemas`): `invalidateHints` gọi sau khi xoá `dbs[database]`, nên effect của tab thấy `closed` và không nạp lại ngay; lượt nạp hint đang chạy cũng bị abort. Test kiểm cả thứ tự này và việc nạp lại sau khi mở lại.
- B3 (`sqlite/schema.rs`): kiểm cờ huỷ trước khi vào đường lùi; `tables` được sắp trước vòng FK (`binary_search_by`); `bare_tables` dùng chung cho view và virtual table.
- C1: 3 dòng và comment đúng bảng vòng 1; test so đủ 93 tên.
- Test mới khớp "Case mới" và RG-N9-03, RG-F11-03, RG-F12-06 của plan.
- SQL Server 1.000 × 50: 1,75 s chạy riêng (verifier), 2,6 đến 3,1 s (rust-tester). Plan chỉ yêu cầu ghi nhận, không phải phát hiện.
- Hai lần FAIL của `cargo test` (mssql, mysql) là test thời gian cũ, không đổi trong branch; verifier chạy riêng mỗi file 2 lần đều pass.

### Vấn đề có sẵn
- `rust/tests/mssql.rs`, `rust/tests/mysql.rs`: hai test có ngưỡng thời gian (`abandoning_a_big_cursor_makes_the_next_command_fast`, `close_inside_a_transaction_with_a_big_cursor_is_fast`) chập chờn khi chạy toàn bộ dưới tải.

**Kết luận: ĐẠT**
<!-- end -->
