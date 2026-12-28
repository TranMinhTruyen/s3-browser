# verifier — SP-22/layout_audit — V5 (chạy lại, chỉ phần editor) — vòng 2 — 2026-12-28

- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-22/logs/layout_audit/80-react-frontend.md`, `76-verifier.md`
- Tiếp tục từ: —

## Cần xử lý

- react-frontend (hồi quy nháy do vòng 80): mỗi lần đổi cỡ chữ ở editor **đang hiện**, có một khung đã vẽ mà vùng editor **trắng hoàn toàn** (không chữ, không số dòng).
  - Ảnh CDP screencast: 6/6 lần (32->14, 14->32, cuộn 50%) với code hiện tại. Ảnh: `frontend/e2e/.run/v81/out/cast-micro-0-32to14-1.png`, `cast-micro-0-14to32-1.png` (khung đúng ngay sau: `cast-micro-0-32to14-2.png`).
  - A/B vá trong trang (đặt `scrollTop` ngay trong scroll handler, không `queueMicrotask`): 0/6 khung trắng (`cast-sync-*.png`).
  - Bộ lấy mẫu từng khung cũng thấy: ca đổi qua ô nhập có 13 lượt lộ một khung sai dòng hoặc không có số dòng (vd `195@32 > 347@14 > 195@14`).
  - Nguyên nhân suy ra (chưa đo trực tiếp): handler trả `true` khi chưa cuộn nên CodeMirror dựng viewport theo `scrollTop` cũ; microtask cuộn tới đích khi vùng đó chưa được dựng.
  - Ràng buộc khi sửa: không được trở lại cảnh báo "Measure loop" ở ca editor vừa hiện lại. Hướng gợi ý, **chưa đo**: chỉ hoãn cuộn khi lúc `restore()` editor đang ẩn (`clientHeight` 0), còn đang hiện thì cuộn ngay.

## Kết quả

## Kết quả verify
Phạm vi theo yêu cầu: chỉ FE editor. Không chạy verify đầy đủ, VF-LAY, cargo, go, bindings; không ghi vào `sprints/sprint-22/verify/**`.

`s3b-check verify --only fe --skip-tests --base 325b3f34`: ĐẠT.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI / Go / i18n | BỎ QUA | không đổi |
| Test cũ không bị sửa | CẢNH BÁO | `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx` do commit trước của branch, giữ từ 76 |
| File FE đổi có test | PASS | |
| Không console.* | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest `sqlEditor/` | PASS | 8 file, 141/141, không cảnh báo |
| Coverage `SqlEditor.tsx`, `keepTopLine.ts` | PASS | statements 112/112, branches 47/47, functions 31/31, lines 93/93 |
| bindings mới nhất | BỎ QUA | ngoài phạm vi |
| Kịch bản RG của plan | BỎ QUA | ngoài phạm vi |
| Checklist verifier của plan | BỎ QUA | ngoài phạm vi |
| Verify Playwright (`verify/<slug>/`) | BỎ QUA | ngoài phạm vi; thay bằng đo tạm dưới đây |
| Bảng kết quả `scenario.md` | BỎ QUA | không chạm |
| Đo trên app: không nháy thấy được | FAIL | khung trắng khi đổi cỡ chữ (xem Cần xử lý) |
| WebView2 desktop | BỎ QUA | chưa đo; mọi số đo ở chế độ server (Chromium) |

### Đo trên app (build lại từ mã hiện tại, `s3b-check e2e --e2e-dir frontend/e2e/.run/v81`)
Script `frontend/e2e/.run/v81/m.spec.mts` (từ script của 76), kết quả ở `out/`.

| Nội dung | Kết quả | Ghi chú |
|---|---|---|
| (1) Small->Medium khi workspace SQL ẩn: 6 lần ở 90%, 2 lần ở 50%, 2 lần ở 25% | ĐẠT | 0 cảnh báo console, 10/10 đúng dòng, lề số 0px, không khung sai dòng; đổi ngược về Small khi đang hiện cũng đúng |
| (2) Cỡ chữ editor riêng (24) + đổi cỡ giao diện: đang hiện, mode ẩn, tab ẩn; 25/50/90% | ĐẠT | 36/36 `scrollTop`, dòng, độ lệch trong dòng không đổi |
| (3) Đổi qua ô nhập, 25/50/90% (có 32->14 ở 90%) | ĐẠT (dòng) | 24/24 đúng dòng, lề số 0px; FAIL phần nháy |
| (3) Đổi cỡ khi tab ẩn rồi quay lại | ĐẠT | 12/12 đúng dòng, không cảnh báo |
| (3) Phím, Ctrl+wheel, dropdown, blur, liên tiếp | ĐẠT | 1 ca sát cuối bị kẹp vật lý (như 76) |
| (3) Cỡ giao diện đang hiện, Apply/Cancel/Reset; tab ẩn và mode ẩn | ĐẠT | `ui-size-50`, `ui-size-90`, `ui-size-hidden` |
| (3) Ctrl+F, Find next, Replace sau đổi cỡ | ĐẠT | 9/9 |
| (3) Con trỏ, chọn, undo/redo, gõ, Ctrl+Home/End, PageDown, cuộn dọc/ngang | ĐẠT | |
| Nháy khi quay lại tab đã đổi cỡ | ĐẠT | khung chuyển tiếp (chữ cũ chưa có lề số) có cả khi tắt bản sửa: `reshow-micro/sync/off-*.png` |

Editor Mongo, Redis: không chạy lại (giữ từ 76, cùng component).

Các FAIL trong kết quả Playwright thuộc case đối chứng tắt bản sửa (`ab-ui-size-hidden`, `ab-frames-off`), là mong đợi.

### Lỗi
- `frontend/src/pages/sql/components/sqlEditor/keepTopLine.ts:43` (`queueMicrotask` trong `TopLine.scroll`): một khung editor trắng mỗi lần đổi cỡ chữ; agent nên sửa: react-frontend.

`s3b-check e2e --stop` đã chạy.
