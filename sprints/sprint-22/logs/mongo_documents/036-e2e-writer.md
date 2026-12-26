# e2e-writer — SP-22/mongo_documents — VF-MGD-01..13 — vòng 2 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/016-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
- Code lệch plan: không phát hiện khi đọc code.
- verifier: spec chưa chạy lần nào (quyền của e2e-writer không cho chạy Playwright, Docker; không thử trong `frontend/e2e/.run/mgd-try/`). Selector lấy từ đọc code. Cần Docker profile `db` và `s3`, biến `E2E_S3_*` (xem "Cách chạy" trong `scenario.md`).
- Chỗ dễ sai khi chạy (giả định chưa kiểm, sai thì trả về e2e-writer):
  - VF-MGD-10: phím `Control+-` trong CodeMirror; lưu lại Settings có thể không đặt lại cỡ chữ editor nên case tự bấm `Control+0` ở cuối.
  - VF-MGD-11: cây MySQL giả định database → nhóm Tables, không có tầng schema.
  - VF-MGD-09: trạng thái nút xám, xanh lá lấy theo code; modal được kiểm là modal tạo profile (chỉ có Cancel, Create, X).
  - VF-MGD-12: độ lệch tâm chữ S3/SQL đo theo hộp của phần tử chữ bên trong mục.

## Kết quả
- `verify/mongo_documents/verify.spec.mts`: sửa VF-MGD-01..06 (openDb theo opacity của icon thay cho màu violet-6; VF-05 gõ Enter để giữ dòng trống đầu, số ô chọn 2 → 3), thêm VF-MGD-07..13. VF-MGD-07 ghi số đo ra `out/VF-MGD-07-metrics.json`.
- `verify/mongo_documents/scenario.md`: thêm case 07..13, cách chạy, dữ liệu, danh sách ảnh; bảng kết quả giữ nguyên cho verifier.
- Kiểm: biome sạch, oxlint sạch, `tsc --noEmit` (tsconfig tạm ngoài repo) không lỗi.
- Bảng màu VF-MGD-09 theo `plan.md` §4.
- Spec chạy nối tiếp (`serial`): một case lỗi thì các case sau bị bỏ qua.
