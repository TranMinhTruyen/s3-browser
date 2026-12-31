# 157 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `154-planner.md` (Cần xử lý dòng 3), `156-rust-ui.md` (Báo cho planner, Bước 7)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | U26: thêm case b0, b1a, b2/b5, b3, b6 của `U26.md` vào `tools/erd-gpui-trial/tests/gallery_glass.rs`, không mở app |
| 2 | rust-ui | U26 bước 0 → 6, rồi 8. Bước 0 (chuyển lò xo, `Press`, `Pane`) phải làm trước, test của U25 pass nguyên trạng |
| 3 | orchestrator | Trước khi đóng U26: log 156 ghi `s3b-check verify --only ui` chưa chạy cho U25 vì nó chạy cả 22 test gọi exe không mở cửa sổ. `kinh.md` §Đóng task và `dot-cuoi.md` §Luật cần verify ĐẠT. Chốt: test chạy exe mà không mở cửa sổ có tính là "mở app" không |

## Quyết định
1. **Badge** (U26 bước 1a): không `layer`, không `filled`, không `Control`. Chỉ đổi nền sang chuyển sắc đục từ `glass::badge`; chữ và viền giữ nguyên. Tự quyết được vì Q36–Q40 chưa chốt bề mặt của badge, kính tắt không đổi, không thêm phụ thuộc. Lý do loại các cách khác:
   - `filled(tint)`: chữ trùng màu nền;
   - `Control`: chữ ở theme tối còn khoảng 1,8–2:1;
   - phủ màu lên `Panel` trong suốt: thấp hơn khi kính tắt (sáng `danger` 3,95 so với 4,67; tối `accent` 3,53 so với 3,99).
   Vài màu đã dưới 4,5:1 từ khi kính tắt, nên case so với kính tắt thay vì ngưỡng cố định.
2. **Lò xo** chuyển sang `theme/glass.rs`, `Press`…`Pane` sang `gc/glass.rs` ở bước 0. Thẻ kết nối dùng lại, thêm cờ `shrink: false`.
3. **Entity**: mỗi nút kính 3, thẻ kết nối 2, badge 0; kính tắt 0. Ngưỡng RAM không nới, đo ở `dot-cuoi.md` C.
4. **Kiểm thông báo lỗi của `gallery.ps1`**: chuyển từ U25 bước 7 sang `dot-cuoi.md` §Kiểm script, làm trước A.

## Người dùng sẽ thấy
Kính bật: badge có nền chuyển sắc nhẹ, chữ rõ ít nhất như khi kính tắt, không có viền sáng hay bóng. Thẻ kết nối nổi khi rê, sáng khi bấm, không co. Xem ở đợt cuối B7.

## File đã sửa
`plan/erd_gpui_trial.md` (thứ tự, trạng thái U25), `plan/erd_gpui_trial/U25.md`, `U26.md`, `kinh.md`, `dot-cuoi.md`, `tac-dong.md`, `plan/history.md`. `plan.md` và `U27.md` không đổi.
