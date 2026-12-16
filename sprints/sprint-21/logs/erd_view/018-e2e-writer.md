# 018 e2e-writer — F29: thêm VF-ERD-12, VF-ERD-13
- Thêm vào `verify/erd_view/verify.spec.mts`: helper `pickers`, `addTabButton`, `choose`; VF-ERD-12 (PG), VF-ERD-13 (PG, MySQL, MariaDB); `scenario.md` cập nhật bảng case, ghi chú, bảng kết quả (CHƯA CHẠY).
- Rà 10 case cũ: không sửa. Selector tab/nút không đổi; không dùng chữ tiêu đề schema ở toolbar.
- biome (chỉ có thông báo lệch version schema của repo), oxlint: sạch.
- Rủi ro cho verifier: VF-ERD-10 kiểm cắt chữ, ô chọn hồ sơ rộng 11rem có thể cắt "VF ERD PostgreSQL" ở cỡ large; nếu fail thì xem là lỗi UI hoặc thêm vào ALLOW_CLIPPED. VF-ERD-13 PG đổi database sang `postgres` (giả định có trong danh sách) và ngắt kết nối hồ sơ PG (cuối case).
- Không có chỗ code lệch plan.

## Sửa theo 019-verifier (V2, V3)
- V2: bỏ assert màu sẵn sàng của cây trang chính (`strokes(dbRow(...e2e_erd))`) ở VF-ERD-12 và bỏ biến `pid` không còn dùng; sửa câu tương ứng trong scenario.md. Rà các assert sau đó (bấm + lần hai, chọn lại sơ đồ đã mở, tab còn 1, `public` aria-selected, tab trống đóng, ảnh 02/03): không phụ thuộc cây chính, giữ nguyên nhưng chưa chạy thực tế.
- V3: thêm `releaseConnections(browser)` (đầu `beforeAll` của describe PG và mỗi engine): mở trang tạm, `DbHandler.GetAllDbProfile` rồi `DisconnectDb` cho các hồ sơ `VF ERD *` đang kết nối, trước khi DROP/tạo lại `e2e_erd`. Giả định body của callBackend có `dbProfiles`, `connectedIds`.
- biome, oxlint, tsc: sạch (biome chỉ báo lệch version schema).

## Thêm lại kiểm cây trang chính ở VF-ERD-12
- Đầu case: chờ hàng `e2e_erd` hiện ở cây, nếu đang mở thì chuột phải hàng → Close database (`contextMenu.closeDatabase`), rồi `expect.poll` chờ icon mờ (đảm bảo điều kiện cây đã nạp và database đang đóng; nếu cây không mờ thì case fail ở bước này chứ không đạt giả).
- Sau khi ERD mở `ERD public`: `expect.poll` chờ icon của hàng chuyển màu sẵn sàng (có retry 30 s). scenario.md đã cập nhật. Đổi từ gọi backend `CloseDatabase` (không làm cây chính mờ) sang đóng bằng UI theo orchestrator.
- oxlint, biome, tsc: sạch. Chưa chạy Playwright.

## Theo 026-verifier: đóng chắc ở backend
- VF-ERD-12: sau khi cây mờ (đóng bằng UI nếu đang mở), luôn gọi thêm `DbHandler.CloseDatabase` vì chạy đủ bộ thì trang chính tải lại làm cây mờ nhưng backend còn mở `e2e_erd` từ case trước và `OpenDatabase` của ERD không phát event. Giữ bước chờ READY. scenario.md đã cập nhật. Chưa chạy Playwright.
