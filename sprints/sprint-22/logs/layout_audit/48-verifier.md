# verifier — SP-22/layout_audit — C1, Q1, RG-F2-01, VF-LAY, đo kéo tab — vòng 12 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: logs/layout_audit/46-react-tester.md, logs/layout_audit/47-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý

Không có mục nào làm trượt verify của nhánh. Hai mục để bên gọi quyết định:

1. **INFO-1 (ca biên, có từ vòng 44, không do refactor Q1), agent nhận nếu muốn sửa: react-frontend.** Cửa sổ ERD: lăn ngang trong khoảng 55ms sau Esc, lúc con trỏ nằm trên ảnh kéo đang bay về, thì dải không cuộn và sau đó tab đang chọn cũng không được đưa về (vẫn khuất sau 2 giây).
   - Quan sát (`out/nd48/early-erd.json`): sự kiện wheel rơi vào ảnh kéo (`data-tab-drag-picture`, ngoài dải) ở L-esc 4/5, R-esc 3/5; mọi lượt đó `scrollLeft` không đổi. Lượt wheel rơi vào dải thì cuộn đúng 250px. S3, SQL: 20/20 lượt lăn ngang rơi vào dải.
   - Suy luận từ code (chưa kiểm bằng cách sửa thử): ảnh kéo là portal nằm trong cây React của `TabScroller`, nên `onWheel` của vùng cuộn vẫn nhận sự kiện và gọi `markTouched`, hủy lượt đưa tab về; còn cuộn ngang dựa vào cuộn gốc của trình duyệt nên không xảy ra.
   - Vòng 44 đã thấy lượt L-esc này và ghi "chưa phân loại"; nay đã rõ. Nhánh base không có cơ chế đưa tab về nên đây không phải hồi quy so với base.
2. **Giới hạn đã biết (không đổi):** đóng tab bằng `click()` mô phỏng sau mốc 1000ms (R-esc, CPU x6, 1315-1336ms) thì tab đang chọn khuất (gapL -170): S3 1 lượt, SQL 1 lượt, ERD 0. Vòng 44 có cùng ca ở cả ba chế độ.

## Kết quả

### s3b-check verify (`--base 325b3f34`, include 13 file FE)

Phạm vi 250 file (rust 0, go 0, fe 34), lớp chạy fe, coverage 13 file. Kết luận tool: CÓ FAIL (chỉ do biome trên file ngoài nhánh).

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | BỎ QUA (không đổi Rust) | |
| Go | BỎ QUA (không đổi Go) | |
| Test cũ không bị sửa | CẢNH BÁO | chấm PASS: `TabFrame.endGap.test.tsx` 5 dòng, `TabScroller.test.tsx` 2 dòng, đúng "Test cũ được phép sửa theo plan" |
| i18n | BỎ QUA (không đổi file locale) | |
| File FE đổi có test | PASS | |
| Không console.* | PASS | |
| tsc, oxlint, knip | PASS | |
| biome | FAIL | 1 lỗi format `frontend/tsconfig.json` (file của người dùng, ngoài nhánh, không tính cho nhánh); kèm thông báo lệch phiên bản schema trong `biome.json` |
| vitest | PASS | 281 file, 6724 test |
| console sạch khi chạy test | PASS | |
| FE coverage dòng đổi >= 95% | PASS | 13 file đạt |

Hash: `fe=3d9cf242ee20 fetest=240ebaf0b950`, khớp checkpoint (test không bị agent code đổi sau tester).

### Dòng của verifier

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| bindings mới nhất | BỎ QUA (không đổi Go) | |
| Kịch bản RG của plan | PASS | RG-F2-01 nằm trong vitest toàn bộ |
| Checklist verifier của plan | PASS | coverage include đủ; `audit.json` 0 lỗi, danh sách chưa kiểm ở dưới |
| Verify Playwright | PASS | ĐẠT 3, KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 3 dòng và dòng ngày; sửa thêm một lần cho đúng số vòng |
| Đo lại kéo tab trong app | PASS | không thấy hồi quy so với vòng 44 |

### VF-LAY (một build chung với phần đo kéo tab, env s3 + db healthy)

- VF-LAY-01: selftest 1/1; en, vi, de, ja, ru, zh-CN, zh-TW mỗi ngôn ngữ 16/16. `audit.json`: `errors` 0, `tests` 135/135, `missing` 0.
- VF-LAY-02: 10 PASS, 1 SKIP (meiryo-ui không có trên máy).
- VF-LAY-03: 12/12.
- Chưa kiểm (16 mục): font meiryo-ui (không có); font sf-pro (đo bằng Inter); 14 mục `progress-window` ở large@1024x700 không rê được để kiểm tooltip (7 ngôn ngữ x 2 selector: tên hồ sơ S3 dài ở nhóm đầu và ở ô chọn).

### Đo kéo tab (chế độ server, `out/nd48/`)

| Nhóm | S3 | SQL | ERD | Chấm |
|---|---|---|---|---|
| Esc/thả rồi tab đang chọn hiện | 36/36 | 36/36 | 36/36 | ĐẠT |
| Đổi cỡ khi kéo | 16/16 | 16/16 | 16/16 | ĐẠT |
| Nhấn giữ, dải đứng yên | 54/54 | 54/54 | 53/53, 1 lượt không ghi được | ĐẠT, chú thích a |
| Người dùng cuộn thì dải ở nguyên (68 lượt) | 4 lệch mốc | 3 lệch mốc | 2 lệch | chú thích b; không lượt nào bị kéo ngược |
| Đóng tab bằng chuột | 30/30 (bỏ 3) | 30/30 (bỏ 3) | 30/30 (bỏ 3) | ĐẠT, chú thích c |
| Đóng tab, bộ con: script | 21/22 | 21/22 | 22/22 | INFO mục 2 |
| Đóng tab, bộ con: chuột | 7/7 (bỏ 3) | 7/7 (bỏ 3) | 7/7 (bỏ 3) | ĐẠT |
| Thả đúng chỗ cũ d=0..31 | 34/34 | 34/34 | 34/34 | ĐẠT |
| Esc (dải đã cuộn) | 5/5 | 5/5 | 5/5 | ĐẠT |
| Thả ra chỗ khác | 4/4 | 4/4 | 4/4 | ĐẠT |
| Dừng kéo không tự cuộn thừa | 3/3 | 3/3 | 3/3 | ĐẠT |
| Cuối dải d=32/33 | 6/6 | 6/6 | 6/6 | ĐẠT |

a. ERD, L-esc, nhấn ở mốc 20ms: `pointerdown` rơi vào ảnh kéo đang bay về nên bộ đo không ghi (lượt chẩn đoán tái hiện 2/5). Giới hạn phép đo trong khoảng 50ms đầu.

b. S3, SQL: 7 lượt wheel tới ở 279-393ms, vị trí cuối đúng bằng vị trí sau khi tab được đưa về (521 hoặc 1002) cộng/trừ 250, tức mốc đọc trước đó bị cũ (sai số phép đo, giống vòng 44). ERD: 2 lượt là INFO-1.

c. Lượt đo đóng tab bản đầy đủ dừng vì lỗi của spec đo (`querySelector` của `undefined`: sau L-drop tab đang chọn ở đầu dải, không còn tab bên trái). 33 dòng trước đó đã ghi đủ (`close-*.json`). Đã chạy lại bằng bộ con của vòng 44 (`close2-*.json`): 3/3 test chạy xong. L-drop bằng chuột/script ở bản đầy đủ không đo, giống vòng 44.

Chưa đo: WebView2 (desktop); cuộn dư tới sau 1000ms.
