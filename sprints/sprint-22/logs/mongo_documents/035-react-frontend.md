# react-frontend — SP-22/mongo_documents — F10 — vòng 1 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/034-react-tester.md
- Tiếp tục từ: không có
## Cần xử lý
không có
## Thiết kế
- F10: `MongoRowButton({ color: 'red' | 'blue', label, className, ...buttonProps })` (thêm, nội bộ `MongoTree.tsx`): một `<button type="button">` và `Tooltip target={ref}` chỉ mount sau khi rê chuột 300 ms; vào là props của button, ra là fragment, không có nhánh lỗi.
  Vì sao: dùng lại `join`, class Mantine `mantine-focus-auto`/`mantine-active`, biến `--ai-*`; component riêng để state tooltip không làm render lại cả hàng. Ước lượng +45 dòng TSX, +30 dòng CSS, 1 component mới.
## Kết quả
### File
- `frontend/src/components/display/mongoView/MongoTree.tsx`: thêm `MongoRowButton`; `MongoAddFieldRow`, `MongoTreeRow` dùng nó thay `ActionIcon` cho nút thêm field và xoá field. Thay đổi F7/F8 chưa commit giữ nguyên.
- `frontend/src/components/display/mongoView/MongoTree.module.css`: thêm `.rowButton`.
- Không đổi locale, bindings, Go, test. Không commit.

### Kiểm tra
- Test đỏ → xanh: 115/115 PASS ở 3 file test của log 034 (trước đó 18 FAIL).
- `vitest related`: PASS, 130/130 (8 file). `vitest run` toàn bộ: 267 file, 6107/6107 PASS, không warning.
- Coverage `MongoTree.tsx`: lines 100%, branches 96,01%, statements 98,96%; dòng F10 đổi 100%.
- `tsc`, `biome`: sạch. `s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT (tsc, oxlint, biome, knip, i18n, console PASS). "Test cũ không bị sửa" CẢNH BÁO: các dòng liệt kê không do F10 sửa.
- Đã rà lại: 2/2 file, không thấy lỗi.

### Đo cuộn (ngưỡng F9): ĐẠT ở cả hai đợt, chế độ không dọn GC
Chromium, bản server production; bản "trước khi sửa" build trước khi động vào code. Script `frontend/e2e/.run/mgd-perf/ab.spec.ts`, mỗi bản 1 lượt khởi động (bỏ) + 5 lượt, xoay thứ tự. r1..r5; thời gian ms; Script/Layout/Style là trung vị (ms). WebView2: chưa đo.

Đợt 1:

| Chế độ | Bản | Khung > 50 mỗi lượt | Trung vị | Max mỗi lượt | p95 | Script | Layout | Style |
|---|---|---|---|---|---|---|---|---|
| 4000 | trước | 2/1/2/1/6 | 2 | 67/67/67/67/100 | 33 | 2735 | 287 | 344 |
| 4000 | F10 | 0/0/0/0/0 | 0 | 33/17/17/17/33 | 17 | 627 | 232 | 205 |
| 120 | trước | 0/0/0/0/0 | 0 | 17/17/17/17/17 | 17 | 563 | 90 | 72 |
| 120 | F10 | 0/0/0/0/0 | 0 | 17/17/17/17/17 | 17 | 241 | 85 | 54 |
| 4000, dọn GC | trước | 0/1/1/1/3 | 1 | 50/67/67/67/83 | 33 | 2375 | 244 | 288 |
| 4000, dọn GC | F10 | 1/0/0/0/1 | 0 | 67/17/50/33/67 | 17 | 618 | 234 | 209 |
| 120, dọn GC | trước | 0/0/0/0/0 | 0 | 17/17/17/17/17 | 17 | 484 | 77 | 64 |
| 120, dọn GC | F10 | 0/0/0/0/0 | 0 | 17/17/17/17/17 | 17 | 202 | 76 | 48 |

Đợt 2:

| Chế độ | Bản | Khung > 50 mỗi lượt | Trung vị | Max mỗi lượt | p95 | Script | Layout | Style |
|---|---|---|---|---|---|---|---|---|
| 4000 | trước | 3/8/20/9/2 | 8 | 67/150/133/67/67 | 50 | 3872 | 407 | 472 |
| 4000 | F10 | 0/0/0/0/0 | 0 | 33/33/17/50/33 | 17 | 826 | 338 | 294 |
| 120 | trước | 0/0/0/0/0 | 0 | 17/17/17/17/17 | 17 | 586 | 93 | 75 |
| 120 | F10 | 0/0/0/0/0 | 0 | 17/17/17/17/17 | 17 | 311 | 100 | 62 |
| 4000, dọn GC | trước | 2/1/13/16/0 | 2 | 83/67/83/83/50 | 33 | 3081 | 334 | 379 |
| 4000, dọn GC | F10 | 0/0/1/0/0 | 0 | 17/17/83/33/50 | 17 | 960 | 377 | 325 |
| 120, dọn GC | trước | 0/0/0/0/0 | 0 | 17/33/17/17/17 | 17 | 645 | 105 | 83 |
| 120, dọn GC | F10 | 0/0/0/0/0 | 0 | 17/17/17/17/17 | 17 | 265 | 103 | 62 |

- Ngưỡng được tính trên chế độ không dọn GC (chế độ log 033 ghi "dùng cho F10"). Chế độ dọn GC là số chẩn đoán: đợt 2 bản F10 có một khung 83 ms (> 67) ở r3.
- Cả hai đợt: 0 lỗi trang; số hàng/nút mount giống nhau giữa hai bản (34 hàng, 28 nút xoá, 3 nút thêm), rê chuột có 1 tooltip.

### Expand All, bật/tắt node (ngưỡng F3): ĐẠT
Tree, 10.000 document × 20 trường, từ click tới sau khung vẽ kế tiếp; `f3.spec.ts`, 1 lượt khởi động (bỏ) + 5 lượt, xoay thứ tự. Trung vị (min–max), ms.

| Chỉ số | Trước | F10 | Ngưỡng |
|---|---|---|---|
| Expand All lần đầu | 155 (133–174) | 165 (126–215) | ≤ 500 |
| Expand All các lần sau | 110,5 (102–162) | 111 (95–153) | ≤ 500 |
| Bật/tắt một node | 20 (17–27) | 18 (15–21) | ≤ 50 |

### Cỡ giao diện (Playwright, so với bản trước, 1920x1080, theme mặc định)
- Nhỏ / vừa / lớn: hộp nút 16 / 18 / 20 px, icon 12 / 14 / 16 px, lệch tâm 0; màu nền, nền hover, bo góc, cursor, outline focus bàn phím, chiều cao hàng giống hệt bản trước.
- Ảnh chụp: chỉ khác vài pixel khử răng cưa trong icon (tối đa 38 pixel, lệch ≤ 5/255; nút thêm cỡ lớn 4 pixel, lệch 17/255).
- Tooltip "Delete field" hiện khi rê chuột, cùng vị trí, mất khi rời. Console: chỉ có cảnh báo "Browser Environment Detected" của chế độ server, có ở cả hai bản.
- Theme tối và WebView2: chưa xem.

### Cho react-tester
- Function đã thêm/sửa: `MongoRowButton` (mới), `MongoAddFieldRow`, `MongoTreeRow`.
- Test cũ cần cập nhật theo plan: không có.

### Dọn dẹp
- Đã xoá database `e2e_mgd_perf`; không còn server đo nào chạy. Container `s3b-test-mongo` có sẵn, không dừng.
- `frontend/dist` và `build/bin/S3Browser-server.exe` đang là bản F10.
- Script tạm `f3.spec.ts`, `f3.config.ts` trong `frontend/e2e/.run/mgd-perf/` (bị gitignore).
