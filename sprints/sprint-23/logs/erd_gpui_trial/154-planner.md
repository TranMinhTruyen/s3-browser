# 154 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `153-rust-tester.md` (U25 b1, tương phản của `QuietDanger`)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | `tools/erd-gpui-trial/tests/gallery_glass.rs`, chỉ sửa hai test dưới đây, không mở app |
| 2 | rust-ui | U25 như log 152; `QuietDanger` theo bảng mới của `U25.md` |
| 3 | planner | Trước khi giao U26: bảng bước 1 của `U26.md` ghi "badge có màu → `filled`, badge nhạt → `Control`", nhưng `gc/display/badge.rs:11-35` chỉ có `Light`, `Outline` và chữ của cả hai là chính `tint`. Theo `filled(tint)` thì chữ trùng màu nền. Chưa sửa ở lần này |

Test phải đổi:
- `u25_b1_quiet_buttons_are_control_glass_tinted_on_hover`: nền gốc của `Quiet` là `surface(Control)`, của `QuietDanger` là `surface(Panel)`, ở cả 2 theme. Phần phủ khi rê và `None` khi khoá, đang tải giữ nguyên. Đổi tên test cho đúng ý mới (ví dụ `u25_b1_quiet_buttons_are_glass_tinted_on_hover`).
- `u25_b1_quiet_button_text_stays_readable_on_glass`: thêm `(dark, QuietDanger, 3.0)`, xoá comment "`QuietDanger` ở theme tối không có assert".
- Test khác của U25 không đổi.

## Quyết định
Chọn phương án 1: `QuietDanger` dùng `surface(Panel)`. Tự quyết được vì:
- vẫn có kính và chuyển động như Q38; người dùng chưa chốt nút nào dùng loại bề mặt nào, việc đó do plan chọn;
- không đổi số nào của `kinh.md`, không đổi `colors()`, kính tắt không đổi;
- phương án 2 làm mất kính ở một nút, phương án 3 hạ mức đọc được của chữ.

Tính lại từ số của plan (chữ `danger`, 5 màu nền mẫu, `top` và `bottom`), giá trị thấp nhất:

| Theme | `Control` thường / rê | `Panel` thường / rê |
|---|---|---|
| tối | 2,16 / 2,08 | 4,76 / 4,20 |
| sáng | 4,18 / 3,53 | 4,51 / 3,80 |

Áp cho cả 2 theme để không có nhánh riêng, theme sáng cũng rõ hơn.

Sửa kèm: ô nhập có lỗi (U26 `input`) cũng đặt chữ `danger` trên `Control`, nên khi có lỗi dùng `surface(Panel)`. U26 chưa có test hay code nên không phải làm lại.

## Người dùng sẽ thấy
Theme tối, kính bật: nút `QuietDanger` và ô nhập có lỗi có nền xám đậm, ít trong hơn nút `Quiet` và ô thường. Xem ở đợt cuối (`dot-cuoi.md` B).

## File đã sửa
`plan/erd_gpui_trial/U25.md` (bảng `glass_style`, case b1), `U26.md` (`input`, case b3), `kinh.md` §Số, `plan/history.md`. `plan.md` và `plan/erd_gpui_trial.md` không đổi.
