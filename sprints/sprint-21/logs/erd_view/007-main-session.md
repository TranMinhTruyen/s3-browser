# session chính — SP-21/erd_view — F26 (phần còn lại), F14, F27, F28, F15 — 2026-12-15
- Trạng thái: XONG phần code, chưa có unit test mới và chưa verify theo quy trình
## Kết quả
- CSS chung `common/theme/design.css` theo `.claude/skills/design/SKILL.md` (yêu cầu thêm của người dùng), chỉ nạp ở cửa sổ ERD; quy ước ở `docs/conventions/frontend.md` mục "Thiết kế màn hình mới".
- `pages/erd/**`, rẽ nhánh `main.tsx`, menu View ERD (`DbProfiles`, `DbTreeRow`), event từ cửa sổ ERD (`MainLayout`, `SqlWorkspace`).
- Sửa mock `@wailsio/runtime` ở 10 file test (component giờ import `@wails/events`).
## Lệch plan (người dùng chưa duyệt từng điểm)
- Nút zoom/fit nằm trên thanh nổi ở sơ đồ, không ở toolbar.
- Tên khoá ngoại chỉ hiện trên đường nối đang chọn (nhãn dài đè lên bảng); khoảng cách lớp ELK 80 -> 120.
- Nút Cancel không màu đỏ; header cao 2.75rem thay vì 3rem.
## Đã kiểm
- tsc, biome, oxlint, stylelint, knip sạch; vitest 211 file, 5110 test đạt.
- Playwright tạm (đã xoá) trên app server mode với PostgreSQL: mở từ menu, chọn bảng/khoá ngoại, tạo khoá ngoại (có trong database), lỗi SQL hiện trong hộp thoại, double-click mở bảng ở cửa sổ chính, sáng/medium, sáng/large, tối/medium, tối/small, console sạch.
## Chưa kiểm
- Cửa sổ native (mở, focus, đóng); tạo khoá ngoại trên MySQL, MariaDB, SQL Server qua UI; schema lớn; ngắt kết nối; đổi thiết lập khi ERD đang mở; huỷ giữa chừng.
- Sửa thêm 2026-12-15 (người dùng báo): thanh tiêu đề ERD lệch tâm ở cỡ Small; làm tròn px chẵn `.ds-nav`, logo, tab và căn chữ tab theo chữ hoa (`design.css`, `ErdApp.module.css`, `ErdApp.tsx`, `ErdTabs.tsx`). Đo pixel ở 14/16/18px: mọi phần lệch tâm không quá 0.5px.
- Sửa thêm 2026-12-15 (người dùng báo lần 2): nút cửa sổ lệch vì Windows vẽ viền 1px đè mép trên/phải; `.ds-nav` cộng 1px bù, hở trên = dưới = phải (4/5/6px ở Small/Medium/Large). Chưa xem trên cửa sổ thật sau khi sửa; khi phóng to cửa sổ không có viền nên lệch 0.5px.
- Sửa thêm 2026-12-15 (người dùng yêu cầu, chọn qua poll): cỡ chữ theo bậc design trong `design.css` (token Mantine bằng px, 3 cỡ giao diện lệch nhau một bậc), chỉ ở cửa sổ ERD; cửa sổ chính đổi khi chuyển sang design.
- Sửa thêm 2026-12-15 (người dùng yêu cầu, chọn qua poll): font mặc định `sf-pro` cho cả app (`settingConst.ts`, `submodule_setting_mng.go`, nhãn 7 ngôn ngữ, user guide, ARCHITECTURE). Không đóng gói SF Pro vì giấy phép; kèm Inter 4.1 (OFL, `InterVariable.woff2` 344 KB). Người đã lưu thiết lập giữ font cũ. Go: 009-go-tester.md PASS.
- `CreateForeignKeyModal`: xoá lỗi cũ khi nội dung đổi (ghi chú của 008). Ô nhập ở cửa sổ ERD: gợi ý dài kết thúc bằng dấu ba chấm.
- Đã kiểm bằng Playwright tạm (PostgreSQL): small/medium/large en, large vi/de/ru, small ja; font Inter được nạp ở cả hai cửa sổ; cửa sổ chính (màn S3 trống) không cắt chữ; ở ERD chỉ tên khoá ngoại và kiểu dữ liệu dài bị rút gọn.
- Sau verifier 011: thông báo mất kết nối của ERD ghi rõ phải mở lại database (Connect chỉ mở database chính), 7 ngôn ngữ + assert `ErdCanvas.test.tsx`; chuyển `test/locales/fontLabels.test.ts` sang `test/common/cnst/settingConst.test.ts`.
- Sửa 10 file test cũ trái plan: chỉ đổi mock vì component import `@wails/events`; đã ghi ở mục "Điều chỉnh sau khi code" của plan.
- Sửa thêm 2026-12-15 (người dùng báo): chữ trên nút ở cửa sổ chính mất chân (Apply); `button.module.css` thêm `padding-block: 0.35em` cho nhãn, bỏ bản vá riêng trong `design.css`.
- Sửa thêm 2026-12-15 (người dùng báo): phóng to thì thanh tiêu đề ERD lệch 1px vì không còn viền Windows; `WindowControls` gắn `data-maximised`, `.ds-nav:has([data-maximised])` bỏ phần bù (test trong `WindowControls.test.tsx`).
- Sửa thêm 2026-12-15 (người dùng yêu cầu, tạm thời): thanh tiêu đề ERD dùng màu nền và nút cửa sổ như cửa sổ chính (token `--ds-nav*`), thay cho nav đen.
- Đã kiểm sau các sửa trên (Playwright tạm, 3 cỡ, sáng en và tối vi): chân chữ nút đủ; phóng to thì khoảng hở trên = dưới = phải (4/5/6px), cửa sổ thường cộng đúng 1px ở trên và phải.
- Đo PostgreSQL 200 bảng, 199 khoá ngoại (bản build, server mode, 4 lần): `erd:fetch` 49-112 ms, `erd:layout` 307-560 ms, `erd:render` 296-716 ms.
- Sửa theo review vòng 1 (012): B1 `erdStore.load` chỉ giữ khung nhìn khi không xếp lại; B2 `sqlite/schema.rs` đổi tên bảng/cột đích về tên thật, `toEdges` bỏ cặp không có cột đích; B3 `isSameFk` trong `ErdPropertyPanel`; B4 `storedFkName` trong `foreignKey.ts`; Q1 xoá key `erd.name`. B5 (thấp) không sửa.
- Sửa thêm 2026-12-15 (người dùng yêu cầu): nền sơ đồ có lưới hai cấp (20/100px, token `--ds-grid`, `--ds-grid-major`; zoom dưới 0.3 chỉ còn ô lớn); ẩn chữ React Flow bằng `proOptions.hideAttribution` (thư viện MIT). Đã xem ở sáng/tối, zoom vừa khung và 0.1 trên database 16 bảng.
- Sửa thêm 2026-12-15 (người dùng yêu cầu, chọn qua poll): F29 ô chọn hồ sơ/database/schema và nút + (chi tiết ở plan, mục "Điều chỉnh sau khi code"). Bindings đã sinh lại. Đã xem bằng Playwright tạm (PostgreSQL, small/large ở 1024x640, sáng/tối): tab trống, danh sách, đổi database tại chỗ, tab trùng, console sạch.
<!-- end -->
- Sau verifier 019/020: ô hồ sơ rộng 12.5rem (V1). Test flaky `CreateForeignKeyModal.test.tsx` (016, 020): lượt xem trước 300 ms nhận mock lỗi dành cho lệnh thật khi máy chậm; tái hiện bằng cách chèn trễ 400 ms trước khi bấm Create (đúng 2 test từng fail), sửa bằng `settle()` trước khi đổi mock ở 4 test. Lần chạy đủ sau đó còn 1 timeout ở `ConnectModal.auth.test.tsx` (5141 ms / 5000 ms, ngoài phạm vi branch).
- Sửa thêm 2026-12-16 (người dùng yêu cầu sửa lỗi nhỏ): B8 chỉ một toast khi kết nối hỏng (`loadSchemas` thêm `showMessage`; `loadDatabases` chỉ báo khi đang chờ chọn database); B5 `loadProfiles` đánh dấu mất kết nối cho tab của hồ sơ không còn kết nối, chạy sau mỗi `TakeErdRequests`; cây cửa sổ chính mở theo khi ERD mở database (`SqlWorkspace` nghe `DbConnectionChanged`, chỉ khi cây hồ sơ đã nạp).
- Sửa theo review vòng 5 (028): B9 chỉ tắt toast khi lượt nạp sơ đồ hoặc lượt chọn database đang chạy; B10 cây thêm database tạo sau khi nạp cây; B11 `openDatabase(closeOnError=false)` cho lượt mở từ event, không đóng database ERD đang dùng.
- Sửa thêm 2026-12-16 (người dùng báo bảng nhìn chìm): `ErdCanvas.module.css` viền bảng 1.5px `--ds-muted` (cũ 1px `--ds-hairline`), bảng đang chọn 3px, header nền xanh nhạt pha từ `--ds-accent`; bảng ngoài schema không tô. Đã xem ở sáng/tối, zoom vừa khung và 0.1.
- Sửa thêm 2026-12-16 (người dùng yêu cầu): `ErdToolbar.tsx` đổi 4 nút bên phải thành `ActionIcon` light như cửa sổ chính, bỏ nút pill New Foreign Key. Đã xem ở sáng/tối, gồm trạng thái đang chọn cột.
- Sửa thêm 2026-12-16 (người dùng báo lag với database hơn 1000 bảng). Đo trên PostgreSQL 1000 bảng, 36.500 cột (server mode, bản production), 449 bảng trong khung nhìn ở zoom 0.1: kéo nền trung bình 133 -> 16.7 ms/khung, chậm nhất 1433 -> 17 ms; kéo bảng 144 -> 16.7 ms; `erd:render` 15.9 -> 0.4 s; 117.619 -> 5.609 phần tử DOM; số đường nối không đổi (467). Bẫy: React Flow luôn đo lại `Handle` trong DOM khi node hiện ra và ghi đè `node.handles`, nên bỏ hẳn `Handle` thì mất đường nối.
- Đo mở rộng ở 1920x1150, bản sau sửa: 1500 bảng (55.341 cột) và 2000 bảng (75.218 cột) kéo nền, kéo bảng trung bình 16.7-17.1 ms/khung, chậm nhất 33 ms; 2000 bảng: `erd:fetch` 0.5 s, `erd:layout` 0.9-1.1 s (trong worker), `erd:render` 0.2 s. Chọn ở danh sách trái (2000 bảng, zoom 0.1): khung chậm nhất 233 -> 67 ms nhờ trượt thẳng.
- Theo review 034: B1 thêm thông báo phóng to, Q1 bỏ tooltip khi bảng thu gọn, Q2 thêm comment cột không tồn tại.
