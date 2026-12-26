# react-frontend — SP-22/mongo_documents — UI-11 — vòng 8 — 2026-12-23

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/062-react-frontend.md
- Tiếp tục từ: log này (phần làm dở, code đã nằm trong commit WIP 352da780)

## Cần xử lý

- Không.

## Thiết kế

- (1) Nguyên nhân chấm: tab đang chọn đã khuất hẳn ngoài mép khung cuộn nhưng chân cong (loe ra ngoài hộp tab) vẫn thò vào: chân trái ở mép phải (dưới nút ‹), chân phải ở mép trái. Sửa chỉ bằng CSS trong `chromeTab.module.css` (chung S3, SQL, ERD): chân nào bị mép khung cắt thì ẩn, đo bằng timeline `--chrome-edge` sẵn có (2 biến `--chrome-cut-left/right` cho `clip-path` của `::after`). Chuyển `foot-at-edge` từ `SortableTab.module.css` sang đó.
- (2) Một nguồn kích thước: ERD dùng cùng `p`, `TAB_HEIGHT`, `TAB_WIDTH`, góc bo `--mantine-radius-md`, cỡ chữ md, nút ActionIcon mặc định; cỡ nút đóng và căn chữ nhãn chuyển vào `chromeTab.module.css`. Bỏ `--chrome-radius`, `--erd-tab-height`. Dải tab ERD canh đáy thanh tiêu đề (khe dưới = khe bên, phần dư ở trên). Màu giữ nguyên.
- Không thêm component, prop, hook hay JS.

## Kết quả

- Cả hai mục Thiết kế đã có sẵn trong commit WIP; lượt này chỉ build, đo, kiểm; không sửa mã nguồn hay test.
- Đo trên bản server build, S3/SQL/ERD × nhỏ/vừa/lớn, kết quả ba thanh giống hệt nhau:

| Cỡ | Cao tab và nút ‹ › + | Rộng tab | Góc bo | Chân cong | Khe | Cỡ chữ | Nút đóng |
|---|---|---|---|---|---|---|---|
| nhỏ | 30 | 175 | 9.625 | 15 | 4 | 14 | 20 |
| vừa | 34 | 200 | 11 | 16 | 4 | 17 | 22 |
| lớn | 38 | 225 | 12.375 | 18 | 5 | 21 | 24 |

- Quét pixel thừa của tab đang chọn khi cuộn quanh hai mép (3 thanh × 3 cỡ × DPR 1/1.25/1.5/2, tối/sáng xen theo DPR, tab thứ 4 và thứ 9): không còn chấm do chân cong. Còn 3 nhóm bị đánh dấu:
  - S3/SQL cỡ nhỏ, DPR 1.5: một vệt mờ rộng 1 pixel thiết bị, cao khoảng 7px, ở đúng một vị trí cuộn (643) khi tab đang chọn vừa lọt quá mép phải 0.6px. Do làm tròn pixel, chưa sửa.
  - ERD cỡ lớn, DPR 1.25: cạnh phải của chính tab đang chọn lệch 1.6px do làm tròn (đã phóng to xem).
  - SQL cỡ vừa, DPR 1: 2 pixel khử răng cưa trên nút đóng của tab bên cạnh (đã tô khác biệt để xem).
- Ảnh: `sprints/sprint-22/verify/mongo_documents/out/UI-11-v8-<s3|sql|erd>-<small|medium|large>.png`. Ảnh `UI-11-erd-*` của vòng 7 đã cũ (ERD 30/36/40).
- Test: `components/tabs` + `pages/erd` 571/601; 30 đỏ đúng là UI-12 có chủ ý (20 ở `ErdApp.tabDrag.test.tsx`, 10 ở `ErdApp.test.tsx`). `vitest related` của 6 file thanh tab: 228/258, cùng 30 đỏ đó. Coverage 6 file: dòng 100%, nhánh 97.58%.
- `tsc` PASS. `s3b-check verify --only fe --skip-tests`: tsc, oxlint, biome, knip, i18n, `console.*` PASS; "File FE đổi có test" FAIL (`components/tabs/tabConst.ts`, đã biết, react-tester viết sau); "Test cũ không bị sửa" CẢNH BÁO (file test do tester sửa).
- Không test được: quy tắc CSS ẩn chân cong (jsdom không chạy scroll timeline), kiểm bằng đo trên trình duyệt.
- Môi trường máy này (không đổi file được git theo dõi): `bun install` để có `elkjs`; bỏ 4 mục `@codemirror/view` lồng trong `frontend/bun.lock` (gitignore) rồi `bun install --force` vì `tsc` lỗi do nhiều bản trùng. Trình duyệt Playwright đúng phiên bản chưa cài, đo bằng Edge và headless shell bản cũ.
