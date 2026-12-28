# Điều tra bổ sung #8 — VF-DSB-02 / VF-DSB-05 — 2026-12-18

## 1. VF-DSB-02 — cửa sổ ERD

| Câu hỏi | Bằng chứng đã đọc | Kết luận hiện tại |
|---|---|---|
| ERD là popup/page của Chromium? | `DbProfiles.tsx:193-197` gọi binding `OpenErd`; `submodule_erd_mng.go:43-53` gọi `Window.NewWithOptions` với `URL: "/?window=erd"` và cấu hình `WebviewWindow`. | Luồng ứng dụng tạo Wails WebView window native, không gọi `window.open`. |
| Runner có bắt cửa sổ đó không? | `playwright.config.ts:19-30` đặt `baseURL` HTTP và khởi chạy `e2e/server.mjs`; `server.mjs:30-33` chạy exe với `WAILS_SERVER_PORT`. `fixtures.ts:48-73` chỉ thiết lập fixture `page`, tải `/`, đặt settings rồi reload. Không có popup/page attach helper trong `fixtures.ts:19-31,48-88`. | **Chưa có đường auto-ui được hỗ trợ để attach/chụp WebView native thứ hai.** `context.waitForEvent('page')` chỉ có căn cứ cho page mới do browser context tạo; repo không có cầu nối từ `Window.NewWithOptions` tới page đó. Chưa xác minh riêng hành vi của Wails `Window.NewWithOptions` khi chạy server build. |
| Hợp đồng plan | `plan/design_base.md:171-179` yêu cầu mở ERD cạnh cửa sổ chính và so sánh hai thanh tiêu đề, mode `auto-ui`, profile `db`. `verify-e2e.md:6-7,13` cho phép `manual` khi server mode không làm được, gồm WebView2 DPI; yêu cầu scenario ghi rõ mode/lý do. | Đổi mode của case này sang `manual`, giữ nguyên so sánh hai cửa sổ, là đường ngắn nhất theo convention hiện có. |

## 2. VF-DSB-05 — các modal đặc biệt

Plan hiện ghi “mở lần lượt các modal tới được từ UI của S3 và SQL”, kiểm Cancel/viền/màu/overflow, mode `auto-ui`, profile `s3`, `db` (`plan/design_base.md:171-179`). Hợp đồng yêu cầu selector từ UI và cho phép case `manual` khi server mode không thực hiện được thao tác native (`verify-e2e.md:5-8,13`). Ba đường dưới đây cần được ghi rõ trong scenario; không có căn cứ để bỏ chúng khỏi phạm vi.

| Modal / đường UI | Bằng chứng đã đọc | Khả năng hiện có và phần chưa chắc |
|---|---|---|
| Import Password | Nút import gọi `ChooseImportFile`, rồi nếu `file.encrypted` mới mở `showImportPasswordModal` (`S3HeaderButtonGroup.tsx:32-45,66-68`). Handler mở `m.app.Dialog.OpenFile()` của hệ điều hành và trả `Encrypted` (`submodule_file_mng.go:202-227`). | Không có HTML file input hay file chooser helper trong e2e fixture đã rà (`fixtures.ts:19-31,48-88`). Auto-ui không có đường hiện có để chọn encrypted JSON qua dialog native. Đường ngắn nhất giữ đủ UI là manual với file fixture mã hóa; auto-ui cần test seam/backend fixture cho kết quả `ChooseImportFile`. |
| MFA hết hạn | Backend chỉ đặt timer khi credential không refreshable và có `Expiry`; event phát trong cửa sổ 5 phút trước hạn (`submodule_connection_mng.go:21-22,158-194`). Frontend mở `MfaCodeModal` khi nhận `bucket:credential-expiring` với `authType === 'assumeRole'` (`useCredentialExpiring.ts:38-45,79-81`). | Fixture hiện có chỉ cung cấp RPC `callBackend` tổng quát, chưa có helper tạo credential hay phát event UI (`fixtures.ts:19-31,48-73`). Test-env MinIO STS là credential tự gia hạn (P8, `test-profiles.txt:31-36`); Floci ghi rõ AssumeRole chưa test được trong cấu hình hiện tại và cần AWS thật (`test-profiles.txt:86-89`). Auto-ui tái lập cần backend fixture tạo AssumeRole expiry/event; không cần native dialog. Nếu không thêm fixture, manual cần precondition AssumeRole có MFA và thời hạn kiểm soát được, hiện chưa có trong test-env. |
| Upload Limit | Modal được mở khi `uploader:files-dropped` có group `overMaxFiles` hoặc `overLargeCount` (`useFilesDroppedUpload.ts:65-75,90-99`). Go nhận drop qua `WindowFilesDropped`/`WindowEvent.Context().DroppedFiles()` (`submodule_uploader_drop.go:19-45`; handler listener `bucket_handler.go:237-242`). Chọn file trong Upload Picker cũng gọi OS `Dialog.OpenFile()` (`submodule_uploader_mng.go:56-62`; `submodule_uploader_drop.go:74-90`). | Không có DOM `onDrop`/file input hoặc event/oversized-file helper trong fixture đã rà (`UploadPickerModal.tsx:157-162,215-220`; `fixtures.ts:19-31,48-88`). Auto-ui hiện không tạo được Wails file-drop event bằng UI trình duyệt. Manual cần thao tác file thật trên cửa sổ native; auto-ui cần backend fixture phát payload `FilesDroppedOutput` qua luồng Wails. Source có nhiều ngưỡng (`submodule_uploader_mng.go:67-78`); plan chưa nêu ngưỡng nào nên không chọn một nhánh thay người dùng. |

## 3. Hướng ngắn nhất để plan có thể chạy

| Phạm vi | Cập nhật tối thiểu |
|---|---|
| VF-DSB-02 | Giữ nguyên phép so sánh, đổi `auto-ui` thành `manual` theo `verify-e2e.md:6`. |
| VF-DSB-05, không thêm code kiểm thử | Giữ đầy đủ danh sách modal; đổi mode thành `manual` và ghi thao tác native cho Import Password/Upload Limit. Ghi precondition MFA là AssumeRole/MFA có expiry kiểm soát được; test-env hiện tại không đáp ứng. |
| VF-DSB-05, cần tự động hóa MFA | Thêm backend test fixture phát `bucket:credential-expiring` với dữ liệu AssumeRole để giữ UI modal trong auto-ui. Import Password và Upload Limit vẫn cần thao tác native hoặc fixture riêng; không tuyên bố `auto-ui` bao phủ chúng khi chưa có helper. Liệt kê mọi modal/nhánh ngưỡng cần chụp để không thu hẹp câu “các modal tới được”. |

## 4. Lệnh đã chạy

- `graphify update .` → thành công: 14,918 nodes, 36,422 edges, 742 communities.
- `graphify query "OpenErd creates a Wails WebView window at route query window erd and event handling"` → `submodule_erd_mng.go`, `DbProfiles.tsx`.
- `graphify query "auto-ui Playwright runner page popup new Wails window capture browser contexts"` → config/fixture/server E2E.
- `graphify query "ImportPasswordModal native file chooser OpenFileDialog"`; `graphify query "MfaCodeModal expiry reauth event"`; `graphify query "UploadLimitModal trigger from dropped files or PickFiles"` → các đường UI/backend tại bảng trên.
- `rg -n '^#' sprints/sprint-22/investigation.md sprints/sprint-22/plan/design_base.md sprints/sprint-22/logs/design_base/009-e2e-writer.md` → xác nhận mục E2E, hợp đồng plan và log e2e-writer.
- `rg -n -C ...` trên các source/config/docs được dẫn ở trên → kiểm chứng từng hàng.
