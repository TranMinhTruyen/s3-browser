# e2e-writer — SP-22/mongo_documents — R16 (Huỷ SQL), VF-MGD-19..23 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- Báo cho planner: bảng "Verify Playwright" của `plan/sql_cancel_app.md` ghi Docker profile `db` cho VF-MGD-20, nhưng SQL Server nằm ở profile compose `mssql` (`s3b-test-mssql`). `verifier` cần bật thêm `mssql`; container chưa healthy thì spec bỏ qua VF-MGD-20 với lý do BLOCKED.

## Kết quả
- Bổ sung `verify/mongo_documents/verify.spec.mts` (nhóm `Huỷ SQL (R16)` ở cuối file, không nối tiếp; thêm hồ sơ `VF MGD MSSQL`) và `verify/mongo_documents/scenario.md` (case, ảnh, dòng kết quả để trống). Case cũ giữ nguyên.
- Case: VF-MGD-19..23, đều `auto-ui`; Docker profile `db`, riêng VF-MGD-20 thêm `mssql`.
- biome, oxlint: sạch (biome chỉ nhắc lệch phiên bản `$schema` của `biome.json`). Chưa chạy Playwright.
- Chạy riêng nhóm mới: `--grep "VF-MGD-(19|2[0-3]) "`.
- Chỗ kịch bản cụ thể hoá plan:
  - VF-MGD-19: "2 kết quả" là `1 row(s) affected` và `1 row(s) returned`; trạng thái "Canceling..." quá ngắn trên PostgreSQL nên ghi bằng `MutationObserver`, số liệu nằm trong ghi chú ảnh `-02`.
  - VF-MGD-20: "khoảng 5 s" đo trong 4–7 s.
  - VF-MGD-21: SELECT thêm `pg_sleep` 50 ms mỗi 1.000 dòng để kịp bỏ tick giữa lúc đang tải.
- Phụ thuộc thời gian, chỉ xác nhận được khi chạy: ảnh `VF-MGD-20-01` phải chụp xong trong 5 s; VF-MGD-21, VF-MGD-23 cần lượt Fetch All còn đang tải lúc bỏ tick.
