# e2e-writer — SP-22/design_base — VF-DSB-01..06 — bước 8c — 2026-12-18
- Trạng thái: DỪNG: cần hỏi planner về phạm vi và khả năng auto-ui.
- Phản hồi log: không có.
- Tiếp tục từ: không có.

## Cần xử lý
- Báo cho planner — VF-DSB-02: `frontend/src/pages/sql/navbar/DbProfiles.tsx` mở ERD từ mục `View ERD`, gọi binding `OpenErd`. Backend `internal/modules/db/submodule_erd_mng.go` tạo `application.WebviewWindow` bằng `Window.NewWithOptions` với URL `/?window=erd`. Playwright config chạy page Chromium tới máy chủ E2E (`frontend/playwright.config.ts`); fixtures không cung cấp page cho WebView native thứ hai. Chưa có cơ sở để `context.waitForEvent('page')` bắt được cửa sổ này, vì luồng gọi tạo WebView native chứ không gọi `window.open`.
  - Phương án A: giữ VF-DSB-02 là `auto-ui`; cần planner chỉ định hoặc duyệt cách nối Playwright với WebView native thứ hai (hoặc thêm harness hỗ trợ). Hệ quả: phải giải quyết khả năng điều khiển/chụp hai cửa sổ trước khi viết một test đáng tin cậy.
  - Phương án B: chuyển VF-DSB-02 thành `manual`, dùng ảnh hai cửa sổ cạnh nhau để so chiều cao, nền và kích thước nút. Hệ quả: không còn kiểm tra tự động cho yêu cầu này và cần cập nhật phân loại trong plan.
- Báo cho planner — VF-DSB-05: plan yêu cầu mở “các modal tới được từ UI của S3 và SQL”, kiểm tra Cancel bên trái/có viền/không đỏ và không cuộn ngang, Docker `s3`, `db`; chưa định nghĩa danh sách modal và mức bao phủ. Các route UI chính đã thấy trong code gồm Connect/Create Profile, History, Bucket Policy/Create/Delete Bucket, Upload Picker, xác nhận/xóa object, Export Profile, DB Profile, View ERD và Foreign Key; DateTime Picker mở từ ô ngày giờ của bảng SQL, SqlFileChoice mở khi đóng tab SQL còn sửa.
  - Ba route cần quyết định fixture/coverage: Import Password bắt đầu từ native `ChooseImportFile` qua nút Import Profile; MFA xuất hiện theo luồng re-auth khi credential sắp/hết hạn; Upload Limit cần thả file vượt ngưỡng. Không gọi modal qua API nội bộ và không tự tạo trạng thái trong spec.
  - Phương án A: planner chỉ định fixture/harness và danh sách modal cần cover, gồm profile import mã hóa, trạng thái MFA hết hạn, dữ liệu thả vượt ngưỡng và dữ liệu DB/S3. Hệ quả: có thể giữ `auto-ui`, nhưng cần thêm fixture hoặc seam cho các nhánh đặc biệt và kiểm tra toàn bộ danh sách.
  - Phương án B: giới hạn VF-DSB-05 vào các modal mở được qua thao tác UI thông thường với profile/test data sẵn có, đồng thời tách các nhánh đặc biệt thành manual hoặc case riêng. Hệ quả: một phần header/footer không được Playwright kiểm tra; plan phải nói rõ phạm vi để không kết luận đủ cả 19 modal.

## Kết quả
- Đã đọc yêu cầu VF-DSB-01..06, code UI liên quan, `frontend/e2e/fixtures.ts`, `frontend/e2e/annotate.ts`, một spec mẫu, `test-env/db/db.env`, `docs/conventions/verify-e2e.md` mục Verify Playwright và `docs/conventions/logs.md`.
- Đã đọc log `002-react-frontend` chỉ để biết Chromium launch lần trước bị block; không dùng việc đó làm kết luận về spec.
- Chưa tạo `scenario.md` hoặc `verify.spec.mts`; chưa chạy Playwright, Docker, Biome hoặc Oxlint. Chờ planner chốt VF-DSB-02 và phạm vi/fixture VF-DSB-05.
