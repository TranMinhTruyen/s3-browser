# verifier — SP-22/layout_audit — F2, RG-F2-01 — vòng 10 — 2026-12-27

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/38-react-frontend.md, 36-react-frontend.md
- Tiếp tục từ: lượt trước của verifier (hết 50 lượt, chưa ghi log)

## Cần xử lý

| Mã | Agent nhận | Chi tiết |
|---|---|---|
| ESC-MAT-TAB | react-frontend | Kéo tab, để dải tự cuộn khoảng 450–550ms, bấm Esc, không thao tác gì thêm: tab đang chọn khuất hẳn bên trái (gapL -507..-693px). Probe: S3 9/9, SQL 9/9, ERD 0/9 (ERD đã cuộn hết dải ở mốc này; ERD lỗi ở 200/300ms). Chiều trái lỗi khi CPU chậm x6 (Esc sau 1000ms: S3 3/4, SQL 4/4, khuất bên phải, gapL 1036). Hỏng mới so với vòng 9 (log 34: Esc sau autoscroll 14/14, có 500ms). |
| DOI-CO-KHI-KEO | react-frontend | Đổi cỡ cửa sổ (1000, 1200px) khi đang kéo và dải tự cuộn phải: tab đang chọn khuất hẳn (gapL -544..-727px). S3 2/2, SQL 2/2, ERD 1/2 ở lượt đo đầu, 0/2 ở probe. Cùng cơ chế với ESC-MAT-TAB. Chưa đo ở bản trước vòng 10. |
| ESC-MAT-TAB (test) | react-tester | RG-F2-01 và vitest PASS nhưng không test nào bắt ca `scrollLeft` bị trình duyệt/autoscroll đổi ngay sau khi nhả (không có thao tác người dùng), rồi mong tab đang chọn vẫn được đưa về. |

Nguyên nhân (trace của probe, `verify/layout_audit/out/nd39/probe-*.json`):
- Nhả (Esc) đặt hẹn giờ 300ms (`DRAG_END_DELAY`) và ghi `drop.left`.
- 5–17ms sau (CPU x6: khoảng 20–30ms) có thêm một sự kiện `scroll` đổi `scrollLeft` (ví dụ 1488 → 1546, 16 → 0): phần cuộn còn lại của autoscroll, không phải người dùng.
- `schedule` (`frontend/src/components/tabs/TabScroller.tsx:245-251`) thấy `scrollLeft` khác `drop.left` nên huỷ hẹn giờ 300ms, thay bằng `settle` 150ms. `settle` chỉ chỉnh chân, không đưa tab về. Dòng 228 cũng bỏ qua cùng điều kiện.
- Khi autoscroll đã chạm cuối dải (ERD 450–550ms) không có sự kiện `scroll` thêm, hẹn giờ 300ms chạy và tab hiện đúng.
- Lưu ý khi sửa: yêu cầu "gán `scrollLeft` trong 300ms thì dải đứng yên" vẫn phải giữ (đang ĐẠT).

Ca dẫn theo (cùng gốc, tab đã khuất sẵn trước thao tác): sau Esc, bấm tab khác hoặc Ctrl+Shift+mũi tên thì tab đang chọn vẫn khuất (S3, SQL); ERD 1 lượt đóng tab bên trái sau Esc autoscroll trái (20ms) và 1 lượt bấm tab cuối để tab đang chọn khuất phải.

## Kết quả

### 1. Kiểm tra (`s3b-check verify`, log `39-s3bcheck.log`)

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | BỎ QUA | không đổi Rust |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA | không đổi Go |
| Test cũ không bị sửa | CẢNH BÁO, chấm PASS | `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` đều có trong "Test cũ được phép sửa theo plan" |
| i18n | BỎ QUA | không đổi locale |
| File FE đổi có test | PASS | |
| Không console.* | PASS | |
| tsc, oxlint, knip | PASS | |
| biome | FAIL, không tính | format `frontend/tsconfig.json`, ngoài branch (theo bên gọi) |
| vitest | PASS | 281 file, 6594 test |
| console sạch khi chạy test | PASS | |
| FE coverage ≥ 95% (dòng đổi) | PASS | 12 file đạt |
| bindings mới nhất | BỎ QUA | không đổi Go |
| Kịch bản RG của plan | PASS | RG-F2-01 |
| Checklist verifier của plan | PASS có ghi chú | `audit.json` 0 lỗi lấy từ log 25, không chạy lại |
| Verify Playwright (`verify/layout_audit/`) | BỎ QUA | không chạy lại VF-LAY-01..03: đạt ở log 25, người dùng đồng ý |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên |

### 2. Đo trong app (chế độ server, spec tạm `frontend/e2e/.run/v39/`, `v39b/`; số đo `verify/layout_audit/out/nd39/`)

Yêu cầu 1 (trong 300ms sau thả/Esc dải đứng yên): ĐẠT cả S3, SQL, ERD.
- Cuộn ngang, gán `scrollLeft`, cuộn còn đà: không có lượt bị kéo về. Vị trí đổi 1036 → 1003 là chỉnh chân.
- Một lần lẻ, không coi là lỗi, chưa đo lặp: ERD cuộn còn đà (10ms) lệch 15px; ERD Esc trái, bánh xe ngang 20ms không có tác dụng.
- Giảm chuyển động (mũi tên, bánh xe dọc): ĐẠT.
- Nhấn giữ tab: 36/36 không dịch.
- Đóng tab bên trái trong 300ms (cả 270/290/300/310ms): in-drop 28/28, in-esc 28/28, không thao tác kéo 4/4; không mất chân trái. Đóng tab đang chọn, tab bên phải: ĐẠT. Sau autoscroll trái: L-esc (S3, SQL 4/4; ERD 3/4, xem ca dẫn theo), L-drop 4/4, R-drop 4/4. Chưa đo: đóng tab sau R-esc autoscroll trái (không có nút đóng nào nhìn thấy, 4 lượt bỏ qua).

Yêu cầu 2 (không thao tác, tab chọn hiện đủ, đủ chân): KHÔNG ĐẠT.

| Ca | S3 | SQL | ERD |
|---|---|---|---|
| Thả sau autoscroll hai chiều, thả tại chỗ sau autoscroll | ĐẠT | ĐẠT | ĐẠT |
| Esc autoscroll phải, lượt đo đầu (200/500/1000ms+) | 11/12 | 11/12 | 10/12 |
| Esc autoscroll phải 450/500/550ms (probe) | 0/9 | 0/9 | 9/9 |
| Esc autoscroll trái 1000ms, CPU x6 (probe) | 1/4 | 0/4 | 4/4 |
| Đổi cỡ cửa sổ khi autoscroll phải (probe) | 0/2 | 0/2 | 2/2 |

(số ĐẠT/tổng)

Yêu cầu 3 (không hỏng): ĐẠT cả ba. Thả tại chỗ d=0..31 và cuối dải d=32/33 không dịch; Esc không autoscroll 5/5; thả chỗ khác 4/4; giữ kéo tạm dừng 3/3 không cuộn; thêm tab 3/3; kéo tab không chọn ĐẠT.

Kéo lần hai trong 300ms rồi giữ: S3, SQL dải dịch 181px, giống hệt khi kéo lại sau 800ms, là autoscroll bình thường (con trỏ sát mép phải), không phải lỗi.

pageerror `reading 'push'` ở case KEEP của `nd.spec.mts`: stack nằm trong hàm `evaluate` của spec tạm, không phải code app; dữ liệu KEEP đủ 52 dòng.

Giới hạn: chỉ đo Chromium chế độ server, chưa đo WebView2.

Ghi chú: lượt này sửa lỗi cú pháp (vòng `for` thừa) và thêm ca đổi cỡ cửa sổ trong spec tạm `frontend/e2e/.run/v39b/probe.spec.mts`.
