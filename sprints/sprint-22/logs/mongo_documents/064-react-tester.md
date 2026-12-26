# react-tester — SP-22/mongo_documents — UI-12 (đỏ) — vòng 1 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho react-frontend (UI-12, 9 test đỏ)
Trên code hiện tại thanh tab nằm trong `<header class="ds-nav">` ([ErdApp.tsx:25](frontend/src/pages/erd/ErdApp.tsx#L25)). Điều kiện để test xanh:
- Một `<header class="ds-nav">` có `--wails-draggable: drag`, logo `/favicon.ico`, chữ chứa `S3Browser` (`common:appName`, như `MainLayout.tsx`), `WindowControls` trong vùng `no-drag`; double click vào tên thì phóng to.
- Header không chứa tablist, tab, nút `Add tab`, nút `Close tab`; tablist không có tổ tiên `.ds-nav` hay `drag`; double click vào hàng tab không phóng to.
- Khối chứa hàng tab là phần tử kế ngay sau header (kể cả khi chưa có tab: nút `Add tab` vẫn ở đó); nội dung sơ đồ là phần tử kế ngay sau hàng tab. Không chen phần tử nào vào giữa.
- Tab chưa chọn cùng `background-color`, `color`, `border-radius`, viền `var(--ds-hairline)` như tab S3/SQL (`SortableTab.module.css` `.wrapper .tab`). Hiện là `--ds-nav-active` / `--ds-nav-ink` / viền `transparent`, vốn chỉ hợp thanh đen (Q32: nền sáng thì xám nhạt, giao diện tối thì xám đậm).
- Tab đang chọn: giữ `--chrome-bg: var(--ds-chrome)`, chữ `--ds-accent`; `--chrome-line` là `--ds-chrome` (nội dung không viền) hoặc `--ds-hairline` (có khung như S3/SQL); `--chrome-join` là `calc(var(--ds-tab-gap) + 1px)` (đặt ở tổ tiên nào của tab cũng được).

### Cần hỏi người dùng
1. Header cửa sổ ERD hiện tên gì? (không chặn: test chỉ đòi chữ chứa `S3Browser`)
   - "S3Browser" như cửa sổ chính (Recommended)
   - "S3Browser" kèm "ERD"
   - Chỉ "ERD" (phải sửa 2 test)
2. Tab ERD hiện không kéo thả để đổi chỗ được (chỉ S3/SQL có). Yêu cầu "hành vi tab giữ nguyên" nên không viết test kéo thả cho ERD.
   - Giữ như hiện tại (Recommended)
   - Thêm kéo thả cho tab ERD như S3/SQL (task mới)

## Kết quả

### Test đỏ
Chạy hẹp `ErdApp.test.tsx` + `ErdTabs.test.tsx`: 37 test, 9 FAIL (đúng là test mới), 28 PASS. Console sạch. biome, oxlint sạch; `tsc` không báo lỗi ở `test/pages/erd`.

| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| `ErdApp.test.tsx` / has one title bar with the logo, the app name and the window controls | UI-12 | FAIL mới |
| / toggles maximise when the app name is double-clicked | UI-12 | FAIL mới |
| / keeps the tab strip and the add button out of the title bar | UI-12 | FAIL mới |
| / keeps the add button out of the title bar when no tab is open | UI-12 | FAIL mới |
| / puts the tab row right under the title bar and right above the diagram | UI-12 | FAIL mới |
| / does not move or maximise the window from the tab row | UI-12 | FAIL mới |
| / gives a tab that is not selected the same background-color as an S3/SQL tab | UI-12 | FAIL mới |
| / gives a tab that is not selected the same color as an S3/SQL tab | UI-12 | FAIL mới |
| / outlines a tab that is not selected like an S3/SQL tab | UI-12 | FAIL mới |
| / gives a tab that is not selected the same border-radius as an S3/SQL tab | giữ | PASS |
| / drags the window by the title bar but not by the window controls | giữ | PASS |
| / adds, selects and closes diagrams from the tab row | giữ | PASS |
| / paints the selected tab as part of the toolbar below, with accent text | giữ | PASS |
| / joins the selected tab to the content across the same gap as S3/SQL | giữ | PASS |

Cuộn tab: các test sẵn có trong `ErdTabs.test.tsx` (scrollIntoView, vùng cuộn) giữ nguyên.

### Test cũ đã cập nhật vì đổi bố cục
| File | Test cũ | Thay đổi |
|---|---|---|
| `ErdApp.test.tsx` | shows the workspace of the active tab with the tab strip in the header | đổi tên thành "... and its tab", assert giữ nguyên |
| `ErdApp.test.tsx` | UI-11: keeps the tab strip inside the title bar box... | bỏ (trái UI-12), thay bằng khối "UI-12: own title bar" |
| `ErdTabs.test.tsx` | gives every tab both the shared shape class and the ERD colour class | chỉ còn đòi class hình dạng dùng chung, không đòi class màu riêng của ERD |
| `ErdTabs.test.tsx` | paints a tab that is not selected as a dark grey chip | chuyển sang `ErdApp.test.tsx`, kỳ vọng đổi sang màu tab S3/SQL |
| `ErdTabs.test.tsx` | paints the selected tab as part of the toolbar below | chuyển sang `ErdApp.test.tsx` (render cả `ErdApp`); `--chrome-line` nhận thêm `--ds-hairline` |
| `ErdTabs.test.tsx` | lets the scroller and the tab list reach down to the bottom of the title bar | đổi tên, render `ErdTabs` không bọc `.tabs`, assert giữ nguyên |

Test không còn phụ thuộc class nào của `ErdApp.module.css`.

### Không kiểm được bằng jsdom (cho verifier)
Ảnh 3 cỡ, sáng/tối: chiều cao header ERD so với cửa sổ chính, nền và khung quanh hàng tab như S3/SQL, tab đang chọn liền với toolbar, chân cong không bị cắt.

### File đã đổi
- `frontend/src/test/pages/erd/ErdApp.test.tsx`
- `frontend/src/test/pages/erd/components/ErdTabs.test.tsx`
