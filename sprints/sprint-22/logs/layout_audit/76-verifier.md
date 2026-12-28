# verifier — SP-22/layout_audit — V5 (chỉ phần editor) — vòng 1 — 2026-12-28

- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-22/logs/layout_audit/74-react-frontend.md`, `75-react-tester.md`
- Tiếp tục từ: —

## Cần xử lý

- react-frontend: `Measure loop restarted more than 5 times` còn xuất hiện khi đổi cỡ giao diện 12px -> 14px (Small -> Medium) lúc workspace SQL đang ẩn, cỡ chữ editor mặc định, cuộn ở 90%, rồi quay lại (`SqlEditor.tsx` measurer + `keepTopLine.ts` `restore`). Lặp lại được (2/2 lần ở 90%; 0 lần ở 50% và 25%). Đối chứng tắt bản sửa ở cùng kịch bản: 0 cảnh báo. Dòng trên cùng và lề số vẫn đúng.

## Kết quả

## Kết quả verify
Phạm vi theo yêu cầu: chỉ FE editor. Không chạy verify đầy đủ, VF-LAY, cargo, go, bindings; không ghi vào `sprints/sprint-22/verify/**`.

`s3b-check verify --only fe --skip-tests --base 325b3f34`: ĐẠT.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI / Go / i18n | BỎ QUA | không đổi |
| Test cũ không bị sửa | CẢNH BÁO | `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` đổi ở các commit trước của branch, không phải V5 |
| File FE đổi có test | PASS | |
| Không console.* | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest `sqlEditor/` | PASS | 8 file, 136/136 |
| vitest related (file đổi) | PASS | 12 file, 158/158, không stderr |
| Coverage `SqlEditor.tsx`, `keepTopLine.ts` | PASS | statements 111/111, branches 45/45, functions 30/30, lines 92/92 |
| bindings mới nhất | BỎ QUA | ngoài phạm vi được giao |
| Kịch bản RG của plan | BỎ QUA | ngoài phạm vi được giao |
| Checklist verifier của plan | BỎ QUA | ngoài phạm vi được giao |
| Verify Playwright (`verify/<slug>/`) | BỎ QUA | ngoài phạm vi được giao; thay bằng đo tạm dưới đây |
| Bảng kết quả `scenario.md` | BỎ QUA | không chạm |
| Console khi đo | FAIL | 1 kịch bản còn cảnh báo Measure loop (xem Cần xử lý) |
| WebView2 desktop | BỎ QUA | chưa đo được; mọi số đo ở chế độ server (Chromium) |

### Đo trên app (chế độ server, build lại từ mã hiện tại)
Script tạm `frontend/e2e/.run/v76/m.spec.mts`, kết quả ở `frontend/e2e/.run/v76/out/`. Chạy bằng `s3b-check e2e --e2e-dir frontend/e2e/.run/v76`.

| Nội dung | Kết quả | Ghi chú |
|---|---|---|
| Đổi cỡ bằng ô nhập, 25/50/90%, dòng cuộn dở (32<->14, 32<->8, 20->14, 15->14, 14->12, 14->16) | ĐẠT | 24/24, lề số lệch 0px |
| Ctrl+-, Ctrl+=, Ctrl++, Ctrl+0, Ctrl+wheel (đơn, dồn), dropdown, gõ rồi blur, 24 lần liên tiếp, đầu tài liệu | ĐẠT | 55 OK; 1 ca sát cuối bị kẹp vật lý (L388 -> L372), chấp nhận |
| Editor ở tab ẩn: đổi cỡ rồi quay lại | ĐẠT | 12/12 |
| Nhiều tab ẩn, đổi 4 lần, cuộn tiếp, đổi khi ẩn về cỡ cũ | ĐẠT | lặp 5 lần |
| Cỡ giao diện (kéo, Apply, Cancel, Reset), cỡ chữ editor mặc định, 50/90% | ĐẠT | 16 + 16 |
| Cỡ giao diện khi tab ẩn / workspace mode ẩn | ĐẠT (dòng) | 16/16 đúng dòng; 2 cảnh báo console |
| Cỡ chữ editor đặt riêng + đổi cỡ giao diện | ĐẠT | 5 |
| Ctrl+F, Find next sau đổi cỡ, sau replace, sau đổi ở tab ẩn | ĐẠT | 9 |
| Con trỏ, chọn, undo/redo, gõ, Ctrl+Home/End, PageDown, cuộn dọc/ngang | ĐẠT | |
| Editor Mongo, Redis | ĐẠT | 6 + 6 |
| Đối chứng tắt bản sửa | tái hiện lỗi | 32->14 ở 90%: L350 -> L1; cỡ giao diện khi ẩn: 16/16 sai dòng |

Ghi chú đối chứng: tắt bản sửa thì đổi 32->14 (editor đang hiện) phát cảnh báo Measure loop; có bản sửa thì không.

Lượt đo đầu có FAIL ở case nhiều tab ẩn do script chọn tab theo vị trí cố định trong khi tab của case trước còn lại; sửa cách chọn tab trong script tạm rồi chạy lại: 6/6 case `hidden-tab*` ĐẠT.

### Lỗi
- `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx:205` (measurer) cùng `keepTopLine.ts`: cảnh báo console `Measure loop restarted more than 5 times` trong kịch bản ở "Cần xử lý"; agent nên sửa: react-frontend.

`s3b-check e2e --stop` đã chạy (không còn app nào giữ).
