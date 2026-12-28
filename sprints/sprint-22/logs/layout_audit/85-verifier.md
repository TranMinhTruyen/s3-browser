# verifier — SP-22/layout_audit — V5 (chạy lại, chỉ phần editor) — vòng 3 — 2026-12-28

- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-22/logs/layout_audit/84-react-frontend.md`
- Tiếp tục từ: —

## Cần xử lý

không có

## Kết quả

## Kết quả verify
Phạm vi theo yêu cầu: chỉ FE editor. Không chạy verify đầy đủ, VF-LAY, cargo, go, bindings; không ghi vào `sprints/sprint-22/verify/**`.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI / Go / i18n | BỎ QUA | không đổi |
| Test cũ không bị sửa | CẢNH BÁO | `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` do commit trước của branch, giữ từ 76 |
| File FE đổi có test | PASS | |
| Không console.* | PASS | |
| tsc, oxlint, biome, knip | PASS | `verify --only fe --skip-tests --base 325b3f34`: ĐẠT |
| vitest `sqlEditor/` | PASS | 8 file, 146/146, không cảnh báo |
| Coverage `SqlEditor.tsx`, `keepTopLine.ts` | PASS | statements 114/114, branches 47/47, functions 31/31, lines 95/95 |
| bindings mới nhất | BỎ QUA | ngoài phạm vi |
| Kịch bản RG của plan | BỎ QUA | ngoài phạm vi |
| Checklist verifier của plan | BỎ QUA | ngoài phạm vi |
| Verify Playwright (`verify/<slug>/`) | BỎ QUA | ngoài phạm vi; thay bằng đo tạm dưới đây |
| Bảng kết quả `scenario.md` | BỎ QUA | không chạm |
| Đo trên app: khung trắng, đúng dòng, lề số | PASS | |
| WebView2 desktop | BỎ QUA | chưa đo; mọi số đo ở chế độ server (Chromium) |

### Đo trên app (build lại từ mã hiện tại)
Script `frontend/e2e/.run/v85/m.spec.mts` (từ script của 81, thêm phát hiện khung trắng tự động trên CDP screencast), kết quả ở `out/`.

| Nội dung | Kết quả | Ghi chú |
|---|---|---|
| (1) Đổi qua ô nhập 32->14, 14->32, 32->8, 8->32; cuộn 25/50/90%, 2 lượt | ĐẠT | 24/24: 0 khung trắng, 0 khung sai dòng, lề số 0px |
| (1) Ctrl+-, Ctrl+=, Ctrl+0, Ctrl+wheel nhiều bậc, chọn danh sách, blur; 50/90% | ĐẠT | 28/28 như trên, cỡ chữ đổi thật |
| (1) Đổi cỡ giao diện đang hiện, cỡ chữ mặc định; 50/90% | ĐẠT | 12/12 lần đổi: 0 khung trắng, 0 khung sai dòng, lề số 0px |
| Đối chứng (bỏ `dispatchEvent('scroll')` trong trang) | bộ đo bắt được | 10/10 lượt ghi trong log có 1 khung trắng (mực 0.04–0.06); mỗi ca 90% chỉ có 2 lượt ghi |
| (2) Small->Medium khi workspace SQL ẩn: 6 lần ở 90%, 2 lần ở 50%, 2 lần ở 25% | ĐẠT | 0 cảnh báo console (không "Measure loop"), 10/10 đúng dòng, lề số 0px, khi hiện lại 0 khung trắng; về Small đang hiện cũng đúng |
| (3) Cỡ chữ editor riêng (24) + đổi cỡ giao diện: đang hiện, mode ẩn, tab ẩn; 25/50/90% | ĐẠT | `explicit-font`: 36/36 `scrollTop`, dòng, độ lệch trong dòng không đổi |
| Đổi cỡ giao diện Apply/Cancel/Reset (`ui-size-50`, `ui-size-90`) | ĐẠT | 16/16 dòng kết quả mỗi file, 0 cảnh báo |

Ghi chú:
- "Đúng dòng" = cùng số dòng trên cùng; sau khi đổi cỡ, dòng đó nằm sát mép (phần cuộn dở trong dòng về 0) khi cỡ chữ đổi.
- Hai lần chạy đầu báo FAIL do lỗi bộ đo (vùng lấy mẫu bỏ sót chữ 8px, khung đầu còn ở màn S3, cảnh báo Canvas2D của chính script); đã sửa script rồi chạy lại, không liên quan app.
- Chưa đo lại: đổi cỡ khi tab ẩn, Find/Replace, gõ/undo, editor Mongo/Redis (giữ từ 81; `keepTopLine.ts` chỉ thêm phát `scroll`).

`s3b-check e2e --stop` đã chạy.
