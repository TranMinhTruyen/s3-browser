# verifier — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 7 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/27-react-frontend.md
- Tiếp tục từ: sprints/sprint-22/logs/layout_audit/25-verifier.md

## Cần xử lý
Không có lỗi phải sửa cho phạm vi vòng 7. Ghi nhận không chặn (orchestrator quyết; chưa so với bản trước branch):
1. react-frontend (tuỳ chọn): Esc sau khi dải đã cuộn, dải chỉnh thành **hai nhịp** (S3, d = 0: 17px lúc 0,25-0,45 s sau Esc, dừng khoảng 0,22 s, rồi 16px đến khoảng 0,93 s; d = 16: 8px + 8px). Không đi lùi, vị trí cuối đúng. SQL, ERD cũng đếm được 2 nhịp ở d = 0/8/16. Xác nhận suy luận của log 27.
2. Thả ngay khi đang autoscroll sang trái (không tạm dừng): tab chọn có thể khuất một phần bên trái (gap -52 S3, -44 SQL, -39/-27 ERD). Đã có trong số đo vòng 6 (`out/nd25/drag-*.json`: -60 S3/SQL, -39/-54 ERD), log 25 không nêu. `keepFoot` chỉ chỉnh khi gap >= 0.
3. Esc sau autoscroll thật: dải không cuộn về chỗ cũ, tab chọn có thể nằm ngoài vùng nhìn bên phải (S3 gap 772-1036, vùng nhìn 747). Số đo vòng 6 cũng có ca như vậy.

## Kết quả

### s3b-check verify (12 file FE; không `--require-db` vì lớp Go không đổi)
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | BỎ QUA | không đổi Rust |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA | không đổi Go |
| Test cũ không bị sửa | CẢNH BÁO -> PASS | `TabFrame.endGap.test.tsx`, `TabScroller.test.tsx`: plan cho phép cả hai |
| i18n đủ 7 ngôn ngữ | BỎ QUA | không đổi locale |
| File FE đổi có test | PASS | |
| Không console.* | PASS | |
| tsc / oxlint / knip | PASS | |
| biome | FAIL (không tính) | 1 lỗi format ở `frontend/tsconfig.json`, thay đổi ngoài branch |
| vitest | PASS | 279 file, 6518 test |
| console sạch | PASS | |
| FE coverage >= 95% dòng đổi | PASS | 12 file đạt |
| bindings mới nhất | BỎ QUA | không đổi Go |
| Kịch bản RG của plan | PASS | RG-F2-01 |
| Checklist verifier của plan | PASS | coverage include đạt; `audit.json` 0 lỗi là của lần chạy log 25, không chạy lại |
| Verify Playwright (`verify/layout_audit/`) | BỎ QUA | theo yêu cầu vòng này: **không chạy lại VF-LAY-01..03** (đã ĐẠT 3/3 ở log 25, người dùng đồng ý) |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên |

### Đo trong app (chế độ server, build lại `e2e:build` exit 0, theme sáng, 1100x800, 12 tab)
Spec tạm `frontend/e2e/.run/v28/nd.spec.mts`, `v28b/traj.spec.mts` (7/7 test PASS); số đo `sprints/sprint-22/verify/layout_audit/out/nd28/{drag,end}-*.json`, `traj-s3.json`. "Đủ chân" = gap 33px, CSS không cắt.

| Ca | S3 | SQL | ERD |
|---|---|---|---|
| Thả tại chỗ tab chưa chọn, d = 0..31 (từng px) | 32/32 gap 33 | 32/32 gap 33 | 32/32 gap 33 |
| Esc khi đang kéo, dải đã cuộn, d = 0/8/16/32 | 4/4 gap 33 | 4/4 gap 33 | 4/4 gap 33 |
| Esc đối chứng d = 200 | giữ 200 | giữ 200 | giữ 200 |
| Giữ kéo rồi tạm dừng, con trỏ ngoài vùng autoscroll | dịch 0px | dịch 0px | dịch 0px |
| Cuối dải d = 32/33 (con lăn, lăn ngang, mũi tên) | gap 33 | gap 33 | gap 33 |

- Thả tại chỗ: cả 96 ca tab được chọn đúng, đang giữ dịch 0px, không cuộn lùi.
- Thả chỗ khác bình thường: sang tab kế bên đổi đúng vị trí, dải không cuộn; Esc trả về chỗ cũ. Thả sau khi đặt ô cách mép d: d <= 31 được chỉnh về gap 33, d = 40/100 giữ nguyên (ERD off=185 lệch thêm khoảng 11px do autoscroll còn chạy trong 50ms trước khi thả).
- Cuối dải: tab cuối khuất 1px (d = 32) / 0px (d = 33), mũi tên phải tắt. Đường `resize` để dải không ở cuối (gap 92-93, tab chọn trọn), như log 25.
- **ERD dịch khi giữ là autoscroll của dnd-kit** (đếm lời gọi trên vùng cuộn): con trỏ cách mép 185px, giữ 1 s dịch 200-201px, `scrollBy` 202-204 lần, `TabScroller` gán `scrollLeft` 0 lần. Cách mép 230px: dịch 0px, 0 lần. S3, SQL ở 185px: 0 lần. Vùng nhìn ERD 996px (20% = 199px, chứa 185px), S3/SQL 747px (20% = 149px). Không liên quan phần chỉnh chân.
- Các dòng `foot=false` trong `drag-s3/sql.json` (Esc sau autoscroll) là tab nằm ngoài vùng nhìn bên phải (ghi nhận 3), không phải mất chân ở mép trái.
- Chưa làm: xem bằng mắt / trong WebView2; theme tối; cỡ giao diện khác; không bật Docker (ca tab không cần kết nối).
