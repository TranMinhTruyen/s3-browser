# verifier — SP-22/layout_audit — ND2/ND6/kéo tab + VF-LAY — vòng 5 — 2026-12-27

- Trạng thái: DỪNG: đã đo xong ND2/ND6/kéo tab, đang chạy VF-LAY
- Phản hồi log: logs/layout_audit/19-react-tester.md, logs/layout_audit/20-react-frontend.md
- Tiếp tục từ: logs/layout_audit/18-verifier.md

## Cần xử lý
- Lỗi cho react-frontend: ND2 — ở cuối dải, tab chọn cách mép **đúng 32px** thì mất chân trái (S3/SQL/ERD, sáng + tối; con lăn dọc, ngang, mũi tên). `TabScroller.tsx` dòng 166 `toEndRef.current = left >= max - EPS` coi đích `max - 1` của `keepFoot` là "cuộn tới cuối" nên dòng 137 kéo về `max`.
- Lỗi cho react-frontend: kéo tab rồi tạm dừng, dải bị xê dịch (tới 33px) do `keepFoot` vẫn chạy trong lúc kéo.
- Lỗi cho react-tester: coverage nhánh `frontend/src/components/tabs/TabScroller.tsx` trên dòng đổi 94.1% (32/34) < 95%. Nhánh chưa chạy: dòng 163, 191 (`if (!el) return;`) và nhánh đúng của dòng 214 (ResizeObserver có entry là chính viewport). Thêm test hồi quy cho hai lỗi trên (test ND2-a hiện có ở xa cuối dải nên không bắt được).
- Báo cho planner: `frontend/src/test/components/tabs/TabFrame.endGap.test.tsx` sửa/xoá 5 dòng cũ (đổi theo ND4) nhưng plan ghi "Test cũ được phép sửa theo plan: không có".

## Kết quả
### s3b-check verify (`--require-db`, 11 file FE)
- PASS: File FE đổi có test, không console.*, tsc, oxlint, knip, vitest (278 file, 6500 test), console sạch.
- FAIL: biome (chỉ `frontend/tsconfig.json`, thay đổi ngoài branch, không tính); coverage (xem "Cần xử lý").
- CẢNH BÁO: Test cũ không bị sửa (`TabFrame.endGap.test.tsx`).
- env: profile s3, db ĐẠT. `e2e:build` exit 0.

### ND2 (spec tạm `frontend/e2e/.run/v21/`; số liệu `verify/layout_audit/out/nd21/nd2-*.json`) — KHÔNG ĐẠT 1 ca
- S3/SQL (133 lượt đo mỗi theme), ERD (125 lượt), sáng + tối; 6 bộ cho kết quả như nhau.
- ĐẠT: con lăn dọc d=0..40, con lăn ngang, mũi tên, bấm tab, phím, đóng tab bên trái, đổi cỡ cửa sổ. Nảy tối đa 33px (chấp nhận).
- ĐẠT: cuối dải d=2/8/15: tab chọn cách mép 33px, chân đủ, tab cuối khuất 15/9/2px, mũi tên phải khoá. d=16, 24, 33 đạt.
- KHÔNG ĐẠT: cuối dải d=32: cách mép 32px, chân trái bị cắt 17px, `scrollLeft = max` (con lăn dọc, ngang, mũi tên).
- Các dòng khác trong mảng `fails` của JSON là báo nhầm của spec đo (tab chọn nằm ngoài vùng nhìn bên phải; ca đổi cỡ dải không ở cuối, chân đủ).

### ND6 (ảnh phóng to `verify/layout_audit/out/nd21/nd6-*.png`, `edge-*.png`) — ĐẠT
- S3/SQL/ERD x sáng/tối x 100%/150%, tab chọn giữa dải (cách mép 60 và 41px): soi từng điểm ảnh thiết bị, dưới hai chân và dưới đáy tab không còn điểm ảnh lệch nền (không có vạch dọc, vạch ngang).
- Đường dưới mép trái tab đầu (S3, SQL, ERD; 1 tab, 12 tab): cùng cột và cùng màu với viền trái khung nội dung (`elementFromPoint` là Paper viền 1px) — là **viền khung**, không phải lỗi. Riêng ERD 150% nét khung nằm ở vị trí nửa pixel nên từ mối nối trở xuống rộng thêm 1 pixel thiết bị nhạt (làm mượt), không đáng kể.

### Kéo tab rồi tạm dừng — KHÔNG ĐẠT
- Giữ yên ngay sau khi bắt đầu kéo (S3/SQL/ERD): dải không xê dịch.
- Dải **bị xê dịch khi đang giữ kéo**: con trỏ ngay ngoài vùng autoscroll trái (185-190px), ô của tab đang kéo cách mép 0..32px thì sau khoảng 150ms dải tự cuộn cho ô đó về 33px.
  - Đặt cuộn bằng script (S3): d=0 xê 33px, d=8 xê 25px, d=16 xê 17px.
  - Thao tác thật (S3, autoscroll trái rồi lùi ra 190px và dừng): xê 7px (autoscroll 160ms), 3px (300ms).
  - Số liệu: `verify/layout_audit/out/nd21/drag-*.json`. Chưa đo vị trí thả có đổi theo hay không.
