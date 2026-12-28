# verifier — SP-22/layout_audit — V4-1 (kiểm hẹp và đo lại trong app thật) — vòng 2 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/68-react-frontend.md
- Tiếp tục từ: lượt verify bị dừng theo yêu cầu người dùng (spec ở `frontend/e2e/.run/v69`; đã chạy lại, không dùng số cũ)

## Cần xử lý
- **V4-1 (gutter lệch khi đổi cỡ): đã hết**, không còn việc.
- **Mới, ngoài V4-1 (Trung bình), người điều phối quyết, agent nhận nếu sửa: react-tester rồi react-frontend.** Tài liệu dài (400 dòng) nhảy vị trí cuộn khi GIẢM cỡ chữ ở một số vị trí. Yêu cầu "không nhảy vị trí cuộn" vì vậy **không đạt** ở các ca dưới. Không phải do bản sửa V4-1: đường cũ giả lập (chỉ đặt biến CSS + `requestMeasure()`) cho số dòng y hệt ở cả 24 cặp.

| Vị trí cuộn | Đổi cỡ | Dòng đầu khung |
|---|---|---|
| 25% | 32 -> 8 | 97 -> 60 |
| 50% | 32 -> 14 | 194 -> 123 |
| 50% | 32 -> 8 | 194 -> 1 |
| 90% | 32 -> 14 | 349 -> 1 |
| 90% | 32 -> 8 | 349 -> 1 |
| 90% | 14 -> 8 | 335 -> 99 |
| 90% | 20 -> 14 | 343 -> 226 |

  Các cặp còn lại (tăng cỡ, 15 -> 14, và Ctrl+lăn từng nấc 20 -> 26, 20 -> 14) lệch tối đa 1 dòng. Kèm cảnh báo console `Measure loop restarted more than 5 times` (có ở cả đường cũ và mới). Nguyên nhân chưa chẩn đoán.
  Spec: `frontend/e2e/.run/v71/d2.spec.mts`; số đo `frontend/e2e/.run/v71/out/D2-{25,50,90}.txt`.

## Kết quả

## Kết quả verify
Phạm vi hẹp theo yêu cầu: không chạy `s3b-check verify` đầy đủ, VF-LAY, cargo, go.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| Test cũ không bị sửa | PASS | `verify --only fe --skip-tests` (không `--base`: chỉ phần chưa commit) |
| File FE đổi có test | PASS | |
| Không console.* trong code production | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest `SqlEditor*` | PASS | 6 file, 96/96; coverage `SqlEditor.tsx` 100% dòng (64/64), nhánh (29/29) |
| Gutter thẳng hàng ngay sau khi đổi cỡ | PASS | lệch tối đa 0px ở mọi lần đọc A, B, C, D, E, F, G, H |
| Tài liệu dài không nhảy vị trí cuộn | FAIL (có sẵn, không do bản sửa) | xem "Cần xử lý" |
| Con trỏ, vùng chọn, undo/redo | PASS | ca E |
| Editor Mongo (và Redis) | PASS | 7 lần đọc mỗi loại, lệch 0px |
| Verify Playwright (`verify/layout_audit/`) | BỎ QUA (không chạy theo yêu cầu) | |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên |

### Đo trong app thật
- Chế độ server, `s3b-check e2e --e2e-dir frontend/e2e/.run/v71` (spec tạm, không phải case của branch): ĐẠT 10, KHÔNG ĐẠT 1. Dùng lại build 14:52 (không có file nguồn production nào mới hơn).
- Đọc DOM 150 ms sau thao tác, chụp ảnh (CDP) sau.
- Đã đo: cỡ 8, 14, 32 qua ô toolbar (gõ + Enter, chọn danh sách), Ctrl+lăn, Ctrl+=, Ctrl+-, Ctrl+0; ba cỡ giao diện, cả đổi khi đang mở; 2 tab; tài liệu ngắn và dài. Chiều cao dòng đúng 11.2 / 19.6 / 44.8px.
- Ca `D long-doc-scroll` KHÔNG ĐẠT: `input 14: nhảy vị trí cuộn` (32 -> 14, dòng 201 -> 114), cùng lỗi ở bảng trên. Trace/ngữ cảnh: `frontend/e2e/.run/results/v4-D-long-doc-scroll/error-context.md`.
- `v71` khác `v69` một chỗ: `wheelTo` dùng `mouse.move` thay `hover`, vì `hover` tự cuộn tài liệu về đầu (làm ca D cũ báo nhảy sai ở Ctrl+lăn).
- Giới hạn: "đường cũ" ở D2 là giả lập trên build mới, không build lại mã trước khi sửa. Chưa đo trên bản desktop (WebView2).
