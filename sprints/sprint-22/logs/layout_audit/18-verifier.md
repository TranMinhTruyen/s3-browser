# verifier — SP-22/layout_audit — đo lại sau F2 vòng 4 (SP1, ND2, VF-LAY-01..03) — vòng 5 — 2026-12-27
- Trạng thái: DỪNG: đang chạy VF-LAY
- Phản hồi log: sprints/sprint-22/logs/layout_audit/15-react-frontend.md, 16-react-tester.md, 17-react-frontend.md
- Tiếp tục từ: sprints/sprint-22/logs/layout_audit/13-verifier.md

## Cần xử lý
Lỗi cho react-frontend (ND2 còn thiếu chân trái, S3 + SQL + ERD, sáng + tối, thao tác thật tới được):
- [TabScroller.tsx:104](frontend/src/components/tabs/TabScroller.tsx#L104): tab chọn cách mép đúng 32px (`gap < 2 * inset`, CSS vẫn cắt ở 32) → thiếu chân (con lăn).
- [TabScroller.tsx:103](frontend/src/components/tabs/TabScroller.tsx#L103): cuối dải, cách mép 2..15px không chỉnh (`minGap = inset`) → thiếu chân (con lăn, mũi tên; đổi bề rộng cửa sổ).
- [TabScroller.tsx:221](frontend/src/components/tabs/TabScroller.tsx#L221): chỉ chỉnh sau sự kiện scroll; đóng tab bên trái (bấm nút đóng) để tab chọn ở 8px, 20px → thiếu chân.

## Kết quả
- `s3b-check verify`: không chạy lại (dùng kết quả của 16, 17).
- `env up` s3, db: ĐẠT. `e2e:build`: exit 0.
- Spec tạm `frontend/e2e/.run/v18/` (đã xoá sau khi đo); số đo, ảnh ở `verify/layout_audit/out/nd18/`.

### SP1 — ĐẠT (small, medium, large; S3, SQL; console sạch)
- Mở ở 1024/1920/2560 rồi đổi cỡ hai chiều, chuyển S3/SQL khi đang đổi cỡ: navbar = max(18%, 15rem), 0 dòng sai (36 dòng mỗi cỡ).
- Phím mũi tên và kéo đầu tiên đều đổi bề rộng (14 lần đo mỗi cỡ, 0 lần chết).
- Cỡ người dùng chọn (26%) giữ theo % qua 1920/2560/1024/1920.
- Ghi chú (không chấm lỗi): chạm thanh chia khi đang ở sàn 1024 (kéo ra rồi kéo về) thì % sàn (23,4% ở medium) thành cỡ đã chọn, mở rộng 1920 ra 449,8px thay vì 345,6px.

### ND2 — KHÔNG ĐẠT (medium, 1100x800, 12 tab; S3, SQL, ERD x sáng, tối; đã mở ảnh phóng to)
| Ca | Kết quả |
|---|---|
| Con lăn d=0..31, 33..40; lăn ngang; mũi tên; bấm tab; phím mũi tên | Chân đủ |
| Con lăn d=32 | THIẾU (6/6 nơi) |
| Đóng tab bên trái, d=8, 20 | THIẾU (6/6) |
| Cuối dải d=2, 8, 15 (con lăn, mũi tên) | THIẾU (6/6) |
| Cuối dải d=16..33 | Chân đủ; lăn thì nảy (33-d)px (d=16: 17px, mục cuối khuất 1px, C3); mũi tên không nảy |
- Dừng con lăn ở d<32 thì tới d rồi lùi về 33 (nảy thấy được, tối đa 33px).
- Ảnh: `verify/layout_audit/out/nd18/sheet-<s3|sql|erd>-<light|dark>.png`, `sheet-bad-*.png`, `missing-*.png`.
