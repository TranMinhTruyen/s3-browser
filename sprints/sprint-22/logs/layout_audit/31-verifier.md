# verifier — SP-22/layout_audit — F2, RG-F2-01 — vòng 8 — 2026-12-27

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/30-react-frontend.md
- Tiếp tục từ: sprints/sprint-22/logs/layout_audit/28-verifier.md

## Cần xử lý

| Mã | Agent nhận | Chi tiết |
|---|---|---|
| ESC-SAU-AUTOSCROLL | react-frontend | Esc sau autoscroll thật: tab đang chọn bị khuất một phần hoặc mất chân cong, cả hai chiều, S3/SQL/ERD. `frontend/src/components/tabs/TabScroller.tsx:204-211` (và `keepFoot` dòng 100-110). Số đo ở "Kết quả" mục 2. |
| ESC-SAU-AUTOSCROLL (test) | react-tester | vitest PASS nên chưa test nào bắt ca này (cuộn khi tab còn đang trượt về chỗ cũ). |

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
| biome | FAIL, không tính | `frontend/tsconfig.json` format, ngoài branch (theo bên gọi) |
| vitest | PASS | 280 file, 6523 test |
| console sạch khi test | PASS | |
| FE coverage dòng đổi ≥ 95% | PASS | 14 file |
| bindings mới nhất | BỎ QUA | không đổi Go |
| Kịch bản RG của plan | PASS | RG-F2-01 là "test sẵn có", vitest toàn bộ PASS |
| Checklist verifier của plan | PASS có ghi chú | coverage đã đo file F2; `audit.json` 0 lỗi lấy từ lượt trước (log 25), không chạy lại vòng này |
| Verify Playwright | BỎ QUA | không chạy lại VF-LAY-01..03: đã đạt ở log 25, bên gọi cho biết người dùng đồng ý |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên |

### 2. Đo trong app (chế độ server, 1100x800, sáng, 12 tab, chân cong 16px)

Spec tạm: `frontend/e2e/.run/v31/`, `frontend/e2e/.run/v31b/` (chạy đều PASS về mặt lượt chạy). Số đo: `sprints/sprint-22/verify/layout_audit/out/nd31/`, `frontend/e2e/.run/v31b/probe-*.json` và PNG cùng thư mục. L/R = khoảng trống từ tab đang chọn tới mép trái/phải dải; âm = hộp tab bị khuất.

| Ca | S3 | SQL | ERD | Ghi chú |
|---|---|---|---|---|
| Thả khi đang autoscroll sang trái | ĐẠT | ĐẠT | ĐẠT | L = 34..260. Ca tab đầu ở scrollLeft 0 (L=16, clip trái 17) giống hệt khi chỉ bấm chọn, không kéo: bình thường |
| Thả khi đang autoscroll sang phải | ĐẠT | ĐẠT | ĐẠT | R = 16..475 |
| Esc sau autoscroll sang trái | KHÔNG ĐẠT | KHÔNG ĐẠT | KHÔNG ĐẠT | xem dưới |
| Esc sau autoscroll sang phải | KHÔNG ĐẠT | KHÔNG ĐẠT | KHÔNG ĐẠT | xem dưới |
| Thả tại chỗ d = 0..31 | ĐẠT 32/32 | ĐẠT 32/32 | ĐẠT 32/32 | L=34, không xê dịch khi giữ |
| Esc d = 0/8/16/32 (dải đã cuộn, không autoscroll) | ĐẠT | ĐẠT | ĐẠT | L=33 |
| Thả / Esc chỗ khác (tab kề, đang thấy) | ĐẠT | ĐẠT | ĐẠT | |
| Giữ kéo tạm dừng ngoài vùng autoscroll 1,5s | ĐẠT | ĐẠT | ĐẠT | dải dịch 0px |
| Người dùng cuộn qua tab đang chọn | ĐẠT 18/18 | ĐẠT 18/18 | ĐẠT 18/18 | không bị kéo về |

Esc sau autoscroll (đo sau khi hết chuyển động, ≥ 1,2s, đo lại sau 2s không đổi); "ms" = thời gian autoscroll trước khi bấm Esc:

| Chiều autoscroll | S3 | SQL | ERD |
|---|---|---|---|
| Trái (khuất bên phải) | ms 120-200: R=16..10, chân phải bị cắt 17px; 500/1500: R=-8 | R=16..9 cắt 17; 300: R=-26; 500/1500: -8 | ms 80-200 đạt; 300: R=3; 500: -8; 1500: -45 |
| Phải (khuất bên trái) | ms ≤ 300 đạt; 500: L=-4; 1500: -58; tạm dừng rồi Esc: -27 | L = -5..-27 | 300: L=-3; 500/1500: -14 |

- Quỹ đạo: dải cuộn một lần khoảng 220-230ms sau khi bấm Esc (hẹn giờ 150ms), tính lúc tab còn đang trượt về (transform khoảng 200ms). `settle` sau `transitionend` không bù vì `keepFoot` chỉ xử lý `0 <= gap <= 2*inset`. Ví dụ S3: trái 500ms, scrollLeft 0 -> 481; phải 1500ms, 1729 -> 1094. Đây là suy luận từ số đo và code, khớp dự đoán ở log 30.
- Kết quả phụ thuộc thời điểm: cùng ca, lượt probe có chiều phải ở S3 và ERD đạt (L=33), SQL L=-14.
- Ảnh đã xem: `s3-esc-after-left.png`, `erd-esc-after-left.png` (mép phải tab bị cắt), `sql-esc-after-right.png` (chữ còn "ew query").
- Không phải hồi quy do vòng 8: log 28 đo ca này tab khuất hẳn (gap 772-1036), nay chỉ khuất một phần.
- Chưa kiểm: WebView2, theme tối, cỡ giao diện khác.
