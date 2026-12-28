# react-frontend — SP-22/mongo_documents — UI-13, Q1, Q2 — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/081-react-tester.md, 077-code-reviewer.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- UI-13: CSS `.tab.tab[data-active]::after`, đổi `height` thành `calc(var(--chrome-foot) + 1px)`; không thêm hàm, prop hay lớp.
  Vì sao: 1px thêm do chính gradient tô, nằm trong `padding-bottom: 1px` sẵn có của khung cuộn; `box-shadow`, viền đã được đo là không đủ. Ước lượng: +3 dòng
- Q1, Q2: xoá 2 biến CSS và comment chết, sửa 1 comment. Vì sao: theo phương án của reviewer. Ước lượng: -4 dòng

## Kết quả
- Đã làm: UI-13, Q1, Q2. Không làm: Q3 (ngoài phạm vi được giao), việc kéo tab.
- UI-13 chưa có trong plan (`plan/mongo_documents.md`).

File đã sửa:
- `frontend/src/components/tabs/chromeTab.module.css`: chiều cao chân +1px, thêm comment.
- `frontend/src/common/theme/design.css`: Q1, xoá comment và 2 biến `--mantine-color-disabled*` trong `.ds-nav` (hai thanh tiêu đề không còn nút bị khoá).
- `frontend/src/components/tabs/SortableTab.module.css`: Q2, comment "S3, SQL và ERD".

Theo mã lỗi: UI-13 đã sửa; Q1 đã sửa; Q2 đã sửa.

Test:
- `TabFrame.test.tsx`: 18/18 PASS (3 test UI-13 trước đó đỏ).
- `vitest related` 3 file CSS: 292/292 PASS. `components/tabs`, `pages/erd`, `common/theme`: 681/681 PASS.
- Coverage: không áp dụng (chỉ đổi CSS).

`s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT.

| Kiểm tra | Kết quả |
|---|---|
| tsc, oxlint, biome, knip | PASS |
| i18n 7 ngôn ngữ, `console.*`, file FE đổi có test | PASS |
| Test cũ không bị sửa | CẢNH BÁO: các dòng từ những commit, task trước của branch; lượt này không sửa file test |

- Đã rà lại: 3/3 file; lỗi tự tìm thấy: không có. Tính theo CSS, đáy hộp chân trùng đáy vùng padding của khung cuộn nên không sinh cuộn dọc (chưa đo trên trình duyệt).
- Function/hook/store action đã sửa: không có.
- Cỡ giao diện: chưa xem tay. Dựa vào số đo của react-tester (log 081) với đúng thay đổi `height` + 1px: cửa sổ ERD, 3 cỡ x 5 tỉ lệ x 2 theme. S3, SQL, dải tab tràn hoặc đã cuộn và app desktop (WebView2) chưa được đo; cần verifier hoặc người dùng nhìn lại.
- Dọn dẹp: không còn chương trình nào do lượt này bật; đã xoá `app/`, `shots/` trong scratchpad và file log tạm của mình. Còn `ui12/` (chứa `ui12.db`) trong scratchpad, không do lượt này tạo nên để nguyên. Không đụng `frontend/e2e/.run`.
