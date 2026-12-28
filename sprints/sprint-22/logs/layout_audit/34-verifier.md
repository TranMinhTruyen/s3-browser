# verifier — SP-22/layout_audit — F2, RG-F2-01 — vòng 9 — 2026-12-27

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/33-react-frontend.md
- Tiếp tục từ: sprints/sprint-22/logs/layout_audit/31-verifier.md

## Cần xử lý

| Mã | Agent nhận | Chi tiết |
|---|---|---|
| CUON-TRONG-300MS | react-frontend | Người dùng cuộn ngang gốc (trackpad/bánh xe ngang, `deltaX`) qua tab đang chọn trong 300ms sau khi thả hoặc Esc thì dải bị kéo về tab đang chọn (S3, SQL, ERD). `frontend/src/components/tabs/TabScroller.tsx:207-213` (hẹn giờ `DRAG_END_DELAY` luôn gọi `scrollActiveIntoView`, không huỷ khi người dùng cuộn). Số đo ở "Kết quả" mục 3. |
| CUON-TRONG-300MS (test) | react-tester | vitest PASS nên chưa test nào bắt ca cuộn trước khi hẹn giờ 300ms chạy. |

Ca Esc sau autoscroll (ESC-SAU-AUTOSCROLL của log 31) đã ĐẠT.

## Kết quả

### 1. Kiểm tra

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | BỎ QUA | không đổi Rust |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA | không đổi Go |
| Test cũ không bị sửa | CẢNH BÁO, chấm PASS | `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` đều có trong "Test cũ được phép sửa theo plan" |
| i18n | BỎ QUA | không đổi locale |
| File FE đổi có test | PASS | |
| Không console.* | PASS | |
| tsc, oxlint, knip | PASS | |
| biome | FAIL, không tính | 1 lỗi format `frontend/tsconfig.json`, ngoài branch (theo bên gọi) |
| vitest | PASS | 280 file, 6528 test |
| console sạch khi test | PASS | |
| FE coverage dòng đổi ≥ 95% | PASS | 12 file |
| bindings mới nhất | BỎ QUA | không đổi Go |
| Kịch bản RG của plan | PASS | RG-F2-01 là "test sẵn có", vitest toàn bộ PASS |
| Checklist verifier của plan | PASS có ghi chú | `audit.json` 0 lỗi lấy từ log 25, không chạy lại vòng này |
| Verify Playwright | BỎ QUA | không chạy lại VF-LAY-01..03: đã đạt ở log 25, người dùng đồng ý (theo bên gọi) |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên |

### 2. Đo trong app: thả và Esc (chế độ server, 1100x800, sáng, 12 tab; đo sau ≥ 1,2s và dải đứng yên)

Spec tạm: `frontend/e2e/.run/v34/nd.spec.mts` (AUTO, STATIC, EARLY; 9/9 lượt chạy PASS). Số đo: `sprints/sprint-22/verify/layout_audit/out/nd34/`. L/R = khoảng trống từ tab đang chọn tới mép trái/phải dải.

| Ca | S3 | SQL | ERD | Ghi chú |
|---|---|---|---|---|
| Esc sau autoscroll trái (80, 120, 200, 300, 500, 1000, 1500ms; thêm nghỉ 0/80/700ms) | ĐẠT 14/14 | ĐẠT 14/14 | ĐẠT 14/14 | R = 32..244, đủ chân |
| Esc sau autoscroll phải (như trên) | ĐẠT 14/14 | ĐẠT 14/14 | ĐẠT 14/14 | L = 33..68, đủ chân |
| Thả khi autoscroll trái (80, 200, 500, 1500ms) | ĐẠT | ĐẠT | ĐẠT | 500/1500ms: tab thành tab đầu, scrollLeft 0, L=16 clip 17, là trạng thái bình thường của tab đầu (log 31) |
| Thả khi autoscroll phải | ĐẠT | ĐẠT | ĐẠT | R = 16..127 |
| Thả tại chỗ d = 0..31 | ĐẠT 32/32 | ĐẠT 32/32 | ĐẠT 32/32 | L=34, không xê dịch khi giữ |
| Esc không autoscroll, d = 0/8/16/32 | ĐẠT | ĐẠT | ĐẠT | L=34 |
| Thả / Esc chỗ khác | ĐẠT | ĐẠT | ĐẠT | ca thả lùi 2 tab thành tab đầu ở scrollLeft 0, như trên |
| Giữ kéo tạm dừng 1,5s | ĐẠT | ĐẠT | ĐẠT | dải dịch 0px |
| Người dùng cuộn qua tab đang chọn (chưa kéo; sau thả/Esc đã yên) | ĐẠT 18/18 | ĐẠT 18/18 | ĐẠT 18/18 | không bị kéo về |

Ghi nhận, không tính lỗi: Esc sau autoscroll phải 120ms thì dải còn lùi chậm khoảng 45px tới mốc ~950ms rồi mới dừng đúng chỗ (cả 3 chế độ).

### 3. Đo trong app: cuộn ngay sau khi thả / Esc (dải đã cuộn sẵn, thả tại chỗ hoặc Esc)

| Cách cuộn | Lúc cuộn 20-75ms | Lúc cuộn 210-260ms | Lúc cuộn ~630ms (đối chứng) |
|---|---|---|---|
| Ngang gốc (`mouse.wheel(dx)`) và gán `scrollLeft` | KHÔNG ĐẠT, bị kéo về | KHÔNG ĐẠT, bị kéo về | ĐẠT |
| Bánh xe dọc | ĐẠT | ĐẠT | ĐẠT |
| Nút mũi tên | ĐẠT | ĐẠT | ĐẠT |

- Giống nhau ở S3, SQL, ERD, cả thả và Esc, cả hai chiều.
- Ví dụ S3: scrollLeft 736, cuộn ngang +600 lúc 62ms, mong đợi 1336, thực tế 1002 (dải quay lại tab đang chọn, L=34). Chiều -600: mong đợi 136, thực tế 521.
- Suy luận từ code, chưa đo: bánh xe dọc và mũi tên không bị vì vòng rAF ghi đè lần cuộn của hẹn giờ; vòng 8 (150ms) không kéo về ở mốc 200ms, vòng 9 nới cửa sổ lên 300ms.
- Gợi ý sửa: huỷ hẹn giờ kết thúc kéo khi có `wheel` trên vùng cuộn. Test: sau thả/Esc, dưới 300ms phát `wheel` có `deltaX` và đổi `scrollLeft` thì dải không bị kéo về.
- Chưa kiểm: WebView2, theme tối, cỡ giao diện khác.
