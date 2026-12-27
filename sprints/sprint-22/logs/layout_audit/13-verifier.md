# verifier — SP-22/layout_audit — đo lại sau F2 vòng 3 (VF-LAY-01..03, SP1, ND1–ND5) — vòng 4 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/11-react-frontend.md, 12-react-tester.md
- Tiếp tục từ: sprints/sprint-22/logs/layout_audit/08-verifier.md

## Cần xử lý
Lỗi cho react-frontend:
- ND2 còn lỗi ở S3, SQL, ERD: tab đang chọn cách mép trái vùng nhìn 16px tới dưới 32px thì chân trái không cong (`frontend/src/components/tabs/chromeTab.module.css:97`, `:120-122`; `frontend/src/components/tabs/TabScroller.tsx:136-145`, `:228`). Chi tiết ở mục ND.
Cho orchestrator:
- Chân bị ẩn khi mép cuộn cắt vào là thiết kế ghi trong comment CSS; ND2 của người dùng đòi chân cong. Cách sửa do react-frontend chọn, nếu phải đổi hành vi cuộn thì hỏi người dùng.

## Kết quả

### Lượt đã chạy
- `s3b-check verify`: không chạy lại; 12-react-tester đã có kết quả cho cùng code (không file nguồn/test nào mới hơn log 12).
- `s3b-check env up` profile `s3`, `db`: ĐẠT. `e2e:build`: exit 0.
- Vòng đo đầy đủ (chia lượt như 08, đã xoá `out/audit-parts`): selftest ĐẠT (6s), en ĐẠT (374s), vi ĐẠT (361s); các ngôn ngữ còn lại chạy xong.

### VF-LAY-01
- ĐẠT: `out/audit.md` 135/135 test có kết quả, `errors` = 0, `tests.missing` rỗng.
- Chưa kiểm (không tính là đạt): meiryo-ui (không có trên máy); sf-pro đo bằng Inter; 14 mục không rê được để kiểm tooltip (`progress-window`, large@1024x700, 7 ngôn ngữ).

### VF-LAY-02, VF-LAY-03 (chạy lại vòng này)
- VF-LAY-02 ĐẠT: 10 PASS, 1 SKIP (meiryo-ui). VF-LAY-03 ĐẠT: 12/12.
- Lệnh: `s3b-check e2e --e2e-dir sprints/sprint-22/verify/layout_audit --grep "VF-LAY-0[23] " --keep` (22 ĐẠT, 0 KHÔNG ĐẠT, 1 bỏ qua), sau đó `--stop`.
- Lưu ý công cụ: `--keep` nối với `| tail` giữ pipe mở, output chỉ hiện sau `--stop`.

### SP1 — thanh chia navbar (chế độ server, cỡ small/medium/large, S3 và SQL)
- ĐẠT. Mở ở 1024: navbar 15rem (210/240/270px), kéo +5px hoặc ArrowRight đổi ngay bước đầu; không hẹp hơn 15rem.
- Mở ở 1920: 18% (345.6px), đổi ngay; không thu hẹp dưới 345.6 (sàn = cỡ lúc mở).
- 1920 -> 1024: giữ 345.6, ArrowRight/ArrowLeft đổi ngay, xuống được tới 15rem. 1024 -> 1920: giữ 15rem, đổi ngay.
- Chuyển S3/SQL giữ bề rộng từng bên; RT10-01 (nới ở 1024, phóng to 1920, chuyển chế độ) giữ nguyên. Không còn đoạn kéo "đứng yên" khi chưa chạm sàn.
- Ghi chú hành vi: đổi cỡ cửa sổ không còn co giãn 18%; mở ở 1920 thì không thu hẹp được dưới 345.6 cho tới khi cửa sổ hẹp hơn hoặc tải lại.

### ND1–ND5 (S3, SQL, ERD; sáng/tối; DSF 1 và 1.5; ảnh `verify/layout_audit/out/nd13/`)
- ND1 ĐẠT: tab đầu đang chọn (3 tab và dải tràn) không còn gờ lồi (`ND1-*.png`).
- ND2 KHÔNG ĐẠT (cả ba nơi, hai theme): dải đã cuộn, tab đang chọn cách mép trái vùng nhìn từ 16px tới dưới 32px thì chân trái bị ẩn (`::after` clip-path `inset(0px 0px 0px 17px)`).
  - Ở 26px: còn ló một mẩu tab trước, chân trái là góc vuông, không cong như chân phải (`ND2ctx-light-1.png`, `cach-mep-26px`).
  - Ở 16px (vị trí nút mũi tên căn tab): cạnh trái đi thẳng xuống (`can-trai`).
  - Cách đo: đặt `scrollLeft` bằng script; theo code thì con lăn và nút mũi tên dừng được ở các vị trí này (`chromeTab.module.css:97`, `:120-122`; `TabScroller.tsx:136-145`, `:228`).
  - Đường bấm vào tab bị cắt (34px) và tab giữa dải: chân cong, ĐẠT.
- ND3 ĐẠT: tab bị cắt cách nút "<" 4px (= khe tab) ở cả ba nơi.
- ND4 ĐẠT: "+" cách tab cuối 4px (1 và 3 tab), không đè chân cong, kể cả khi rê chuột.
- ND5: không thấy vạch đen ở đáy tab (ERD, SQL, S3).
- Ghi chú nhỏ (không tính lỗi): ở DSF 1.5 còn một vệt dọc 1px rất nhạt dưới chỗ chân cong rẽ ra (S3, SQL), khó thấy ở cỡ thật.
- Chưa ghi nhận được: assert console ERD của spec tạm ND (không còn output đạt/không đạt).
- Đã xoá 2 spec tạm trong `frontend/e2e/.run/v13/`. Container `test-env` vẫn đang chạy.
