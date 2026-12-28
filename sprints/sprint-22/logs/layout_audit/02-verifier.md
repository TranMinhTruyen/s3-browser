# verifier — SP-22/layout_audit — F1 (VF-LAY-01..03) — vòng 1 — 2026-12-26
- Trạng thái: DỪNG: spec còn lỗi chặn (modal profile DB, nút Connect) nên chạy đủ chưa có ý nghĩa; chờ e2e-writer sửa
- Phản hồi log: sprints/sprint-22/logs/layout_audit/01-e2e-writer.md
- Tiếp tục từ: không có

## Cần xử lý

Toạ độ dòng `l.N` là của `sprints/sprint-22/verify/layout_audit/verify.spec.mts`.

- E1 — e2e-writer — chặn 112 test VF-LAY-01 và 12 test VF-LAY-03. `ensureDbProfile` l.554-555: `getByLabel(..., { exact: true })` không khớp ô bắt buộc (nhãn có dấu `*`). Đề xuất `getByRole('textbox', { name, exact: true })`.
- E2 — e2e-writer — profile Mongo: nhãn ô username là `form.label.usernameOptional`, spec dùng `form.label.username` (`DbProfileModal.tsx` l.111-112). Chưa lộ khi chạy vì E1 chặn trước.
- E3 — e2e-writer — `connectS3` l.727/734: `main.getByRole('button', { name: 'Connect' })` khớp 2 nút (navbar và tabpanel), strict mode violation. Toàn bộ màn `s3` (16-30) chưa đo.
- E4 — e2e-writer — `sqlScreens` l.908-909: cùng nguyên nhân E3 nhưng `.first()` bấm nút navbar, mở modal "Connect to database" che editor, nên `sql-result` lỗi. Giới hạn trong tabpanel.
- E5 — e2e-writer — `leafOf` l.897-898 và `expandTree` l.877: `xpath=../..` là cả danh sách navbar, nên `orders` của Mongo khớp nhầm bảng PostgreSQL; nhóm Collections không được mở, `mongo-grid/tree/json` lỗi. Lọc theo hàng có `data-profile-key` của profile đó.
- E6 — e2e-writer — `unsaved-settings` l.652-654: bấm "Dark" khi chưa mở ô chọn Theme.
- E7 — e2e-writer — `sql-tab-find` l.695: app không dùng `.cm-panels` mà dùng `FindReplacePanel` riêng (hộp "Find and replace").
- E8 — e2e-writer — báo lỗi giả ở quy tắc 2: `dropTooltipped` l.264 rê chuột vào toạ độ ngoài khung nhìn (hàng danh sách ảo render dư): y = 1170, 1394 khi cao 1080; y = 776..1064 khi cao 700. Mọi dòng `erd-window` R2 trong `audit.md` là giả (`TruncatedText` có tooltip). Cần cuộn phần tử vào khung nhìn rồi mới rê; cache theo `selector|sample` làm lỗi giả lan sang mọi font.
- E9 — e2e-writer — `create-fk` ở large@1024x700: dòng nhắc "Nhấp vào cột được tham chiếu..." (`ErdPanels`/sơ đồ, lớp `_notice_`) che cột `customers.id`, click hết hạn. Chọn cột không bị che hoặc dời sơ đồ trước.
- E10 — e2e-writer — "Cách chạy": `s3b-check e2e` có trần `--global-timeout` 1800 s nên một lệnh không chạy đủ 136 test; `audit.json` chỉ gộp lần chạy gần nhất. Cần cách chia lượt (theo ngôn ngữ) và gộp `out/audit-parts/` qua nhiều lượt.
- L1 — react-frontend — lỗi bố cục thật: badge loại xác thực ("Access key") trên card profile S3 bị cắt "ACCESS K...", không tooltip/title; `frontend/src/pages/s3/navbar/ConnectionProfileItem.tsx` l.81-85; vi, large@1024x700, 13 px, font sf-pro, arial, be-vietnam-pro, verdana, nunito. Dòng gộp còn ghi `sql-home` (card S3 không thuộc màn này): e2e-writer xác nhận có đo nhầm phần ẩn không.

Quan sát thêm trên cùng ảnh đo (quy tắc hiện tại không bắt, người điều phối quyết): ở large@1024x700 chữ provider "minio" trên card S3 co về 0 và biến mất; nút Refresh của navbar xuống dòng thứ hai.

## Kết quả

### Đã chạy

| Lệnh | Kết quả |
|---|---|
| `s3b-check env up --profile s3`, `--profile db` | PASS |
| `bun run --cwd frontend e2e:build` | PASS |
| `e2e --grep "selftest"` | PASS 1/1: 5 lỗi mẫu đều bị báo (gồm nhãn nút quá dài), ảnh `out/VF-LAY-01-01.png`; tiêu chí xong của F1 đạt |
| `e2e --grep "VF-LAY-01 en/medium/"` (dữ liệu sạch) | FAIL 4/4 do E1 |
| `e2e --grep "VF-LAY-02"` | 10 PASS, 1 SKIP (meiryo-ui không có trên máy) |
| `e2e --grep "VF-LAY-01 en/medium/" --keep` (thăm dò) | FAIL 4/4: E3-E8 |
| `e2e --grep "VF-LAY-01 vi/large@1024x700/(shell\|erd)" --keep` (thăm dò) | FAIL 2/2: L1, E6-E9 |

Hai lượt "thăm dò" không phải lượt sạch: để đi qua E1, hai profile DB (PostgreSQL, Mongo, thông tin test của repo) được tạo trước bằng lời gọi `DbHandler.CreateDbProfile` tới app đang giữ. Số liệu chỉ dùng sơ bộ. App đã tắt bằng `s3b-check e2e --stop`.

Tiêu chí F1 được thử bằng case tự kiểm của spec (chèn phần tử mẫu); không sửa locale hay app.

### audit

- `sprints/sprint-22/verify/layout_audit/out/audit.json`, `out/audit.md`: hiện là của lượt vi large@1024x700: 2 dòng (1 giả theo E8, 1 thật là L1).
- Chưa kiểm ở lượt đó: create-fk, sql-tab-find, unsaved-settings, meiryo-ui; sf-pro đo bằng Inter.
- Chưa đo lần nào: toàn bộ màn `s3`, `sql-result` (cỡ en/medium), Mongo Grid/Tree/JSON, VF-LAY-03, các ngôn ngữ de/ja/ru/zh, cỡ small và large 1920x1080.

### Cách tiếp tục sau khi spec sửa

1. `e2e --grep "VF-LAY-01 en/medium/" --max-failures 0` cho tới khi không còn "không mở được".
2. Chạy đủ theo từng ngôn ngữ: `--grep "VF-LAY-01 <ngôn ngữ>/" --max-failures 0 --global-timeout 1800` (16 test mỗi lượt), rồi VF-LAY-02, VF-LAY-03. Giữ lại `audit.md` sau mỗi lượt hoặc gộp `audit-parts/` (E10).
