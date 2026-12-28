# react-frontend — SP-22/mongo_documents — F4 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có (log đỏ đã đọc: `sprints/sprint-22/logs/mongo_documents/019-react-tester.md`)
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- F4.1: `.card::before` (thêm, thay `.stripe` và `<span>` ở `DbProfileItem`, `ConnectionProfileItem`) — vạch màu là pseudo-element để `Card.Section` là con đầu; không đổi props, handler.
  Vì sao: Mantine chỉ kéo section sát mép khi nó đứng đầu. Ước lượng: bớt 2 dòng TSX.
- F4.2: rule `top: 1px` cỡ nhỏ (xoá) — đo cho thấy `top` cần dùng là 0 ở cả 3 cỡ; chính rule này gây lệch.
  Vì sao: không cần rule thay thế. Ước lượng: bớt 6 dòng CSS.
- F4.3: `.ds-split` (thêm, `design.css`) — nền handle trong suốt, `::before` mở rộng vùng nắm, accent khi hover/kéo/focus; `SqlWorkspace`, `S3Workspace` dùng `classNames.handle`.
  Vì sao: dùng chung hai workspace, không thêm component. Ước lượng: thêm 17 dòng CSS.

## Kết quả
- Task: F4 xong.
- File đã sửa (7, đều trong `frontend/src/`; không đổi locale, bindings, Go):
  - `components/display/ProfileCard.module.css`
  - `components/inputs/segmentedControl.module.css`
  - `common/theme/design.css`
  - `pages/sql/navbar/DbProfileItem.tsx`
  - `pages/s3/navbar/ConnectionProfileItem.tsx`
  - `pages/sql/SqlWorkspace.tsx`
  - `pages/s3/S3Workspace.tsx`
- Không đụng splitter của ERD và dải editor/kết quả.

### Số đo nhãn S3/SQL (tâm chữ hoa trừ tâm khung nhãn, px; dương là thấp hơn tâm; font mặc định)
| Cỡ | Trước (hình học) | Trước (mực S3 / SQL) | Sau (hình học) |
|---|---|---|---|
| nhỏ 14px | +1,00 | +1,34 / +1,54 | 0 (mực +0,34 / +0,54) |
| vừa 16px | -0,008 | -0,45 / -0,05 | -0,008 |
| lớn 18px | 0 | -0,13 / +0,17 | 0 |

Mực SQL lớn hơn S3 do đuôi chữ Q nằm dưới đường cơ sở. Lưới/Cây/JSON dùng chung rule đã xoá.

### Test đỏ → xanh
- File đỏ cùng test DbProfiles, ConnectionProfiles: 226/226 PASS, không có Warning (13 test F4 đang đỏ đã PASS).
- `vitest related --run` trên 7 file đổi: 750/750 PASS.
- Coverage (chạy trên test liên quan): mọi dòng TSX đã đổi đều được phủ. `SqlWorkspace.tsx` cả file 70,96% dòng vì dòng cũ 37, 51-53, 62-71 không thuộc F4, nên lệnh coverage thoát 1. `DbProfileItem.tsx` 100% dòng (nhánh chưa phủ ở dòng 24 là code cũ). CSS không tính coverage.

### `s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT
| Kiểm tra | Kết quả |
|---|---|
| Test cũ không bị sửa | CẢNH BÁO (file test do tester sửa, F4 không sửa test) |
| i18n đủ 7 ngôn ngữ | PASS |
| File FE đổi có test | PASS |
| Không console.* | PASS |
| tsc | PASS |
| oxlint | PASS |
| biome | PASS |
| knip | PASS |

### Cỡ giao diện
Đã xem trên Chromium (bản build frontend mới, backend bản server có sẵn), chưa xem trong cửa sổ desktop WebView2: nhỏ/vừa/lớn giao diện sáng, vừa giao diện tối.
- Ô trạng thái cách mép thẻ trái/trên/dưới 1px (đúng viền thẻ, không còn khe); vạch màu rộng 3,5 / 4 / 4,5px.
- Dải sidebar lúc nghỉ trong suốt; rê và kéo ra màu nhấn (sáng, tối), thả và rời chuột lại trong suốt; vùng nắm rộng thêm 0,25rem mỗi bên; kéo 100px thì dải dịch khoảng 99px; focus bàn phím và mũi tên có màu nhấn.
- Console: 0 warning/error của app (đã loại nhiễu socket do cách chạy thử).

### Rà lại
- Đã đọc lại diff 7/7 file; lỗi tự tìm thấy: không có.

### Function đã sửa (cho `react-tester`)
- `DbProfileItem`, `ConnectionProfileItem`, `S3Workspace`, `SqlWorkspace` (chỉ JSX).

### Dòng chưa có test
- Không có dòng F4 nào.
