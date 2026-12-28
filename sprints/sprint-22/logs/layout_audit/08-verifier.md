# verifier — SP-22/layout_audit — đo lại sau F2 (VF-LAY-01..03 + thanh chia navbar) — vòng 3 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/07-e2e-writer.md
- Tiếp tục từ: sprints/sprint-22/logs/layout_audit/04-verifier.md

## Cần xử lý

### Lỗi cho react-frontend (bố cục)
- SP1: thanh chia navbar đứng yên đoạn đầu khi kéo ở cửa sổ 1024px (xác nhận nghi vấn của 06-react-tester; do `miw="15rem"` thêm ở F2). Chi tiết ở "Thanh chia navbar".

### Lỗi cho e2e-writer (spec)
Không có. S1, S2, S3 của 04-verifier đã hết; S4 (không rê được) còn 14 mục, không chặn.

## Kết quả

### Verify Playwright
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-LAY-01 | ĐẠT | 135/135 test có kết quả, `tests.missing` rỗng, `errors` = 0; L1..L9 không còn dòng nào |
| VF-LAY-02 | ĐẠT | 10 PASS, 1 SKIP (meiryo-ui không có trên máy) |
| VF-LAY-03 | ĐẠT | 12/12 |

Bảng kết quả cuối `verify/layout_audit/scenario.md` đã cập nhật (3 dòng và dòng ngày).

### Chưa kiểm (không tính là đạt)
- Font meiryo-ui: không có trên máy. Font sf-pro: máy không có "SF Pro Text", số đo là của Inter.
- 14 mục "không rê được để kiểm tooltip": `progress-window`, large@1024x700, 7 ngôn ngữ x 2 phần tử cùng chữ tên profile S3 60 ký tự (lượt trước 49 mục).

### Lượt đã chạy
- env s3, db: PASS (đã healthy). `bun run --cwd frontend e2e:build`: exit 0 (một bản build sau F2 cho mọi lượt; không file nguồn nào mới hơn exe khi kết thúc).
- `--grep "VF-LAY-01 .*/s3$"`: 28/28 PASS, 611 s. `--grep "large@1024x700/erd"`: 7/7 PASS, 114 s.
- Vòng đầy đủ (đã xoá `out/audit-parts/`): `selftest` 1/1; `en` 16/16 (360 s), `vi` 16/16 (368 s), `de` 16/16 (494 s), `ja` 16/16 (434 s), `ru` 16/16 (456 s), `zh-CN` 16/16 (554 s), `zh-TW` 16/16 (483 s); `VF-LAY-02` 10 PASS 1 SKIP (28 s); `VF-LAY-03` 12/12 (138 s).
- Kiểm thanh chia: spec tạm trong `frontend/e2e/.run/splitter/`, 6/6 chạy xong; đã xoá thư mục tạm (nằm trong `testDir` `./e2e` mặc định).

### Thanh chia navbar (s3 và sql cho cùng số đo)
| Cỡ, cửa sổ | Navbar lúc mở (state 18%) | Kéo chuột sang phải | Mũi tên phải trên thanh chia |
|---|---|---|---|
| large, 1024x700 | 270px (min-width 15rem; 18% chỉ 184px) | 90px đầu không đổi, từ 95px mới rộng ra | 9 lần bấm đầu không đổi, lần 10 mới đổi |
| medium, 1024x700 | 240px | 60px đầu không đổi | 6 lần bấm đầu không đổi |
| large, 1920x1080 | 336px (18% lớn hơn 15rem) | đổi ngay | đổi ngay |

Vị trí: `frontend/src/pages/s3/S3Workspace.tsx:10` và `frontend/src/pages/sql/SqlWorkspace.tsx:80` (`Splitter.Pane ... min="18%" miw="15rem"`): state của Splitter vẫn 18% (`aria-valuenow` tăng 18 đến 26 trong khi pane đứng yên). Tiêu chí xong: ở 1024px, kéo hoặc bấm mũi tên đổi độ rộng navbar ngay từ bước đầu, navbar vẫn không hẹp hơn 15rem.

Gợi ý (chưa thử): Mantine 9.9.2 cho phép `defaultSize`/`min` của `Splitter.Pane` nhận chuỗi `px`/`rem` (pane cỡ cố định), nên state có thể khớp với độ rộng thật thay vì dùng `miw` của CSS. Đổi lại, pane cỡ cố định giữ nguyên px khi đổi cỡ cửa sổ.
