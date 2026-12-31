# rust-tester — SP-23/erd_gpui_trial — U25 (b0, b1, RG-U25-01, RG-U25-02) — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có
## Cần xử lý
### Cần hỏi người dùng (planner / orchestrator)
Case b1 "`QuietDanger` ≥ 3:1" không đạt được ở theme tối với số của `kinh.md`: chữ `danger` #ff6b6b trên `surface(Control)` phủ 3 đốm nền chỉ đạt 2,08–3,19:1 (thường và rê). `Quiet` (cả 2 theme) và `QuietDanger` theme sáng đều đạt. Test chưa assert `QuietDanger` theme tối.

Câu hỏi: nút `QuietDanger` ở theme tối, kiểu kính, xử lý thế nào?
1. (Recommended) `QuietDanger` dùng `surface(Panel)`: còn kính, giữ ngưỡng 3:1 (thấp nhất 4,20:1).
2. `QuietDanger` trả `None` (vẽ như cũ): thấp nhất 3,11:1, mất kính ở nút này.
3. Giữ số của `kinh.md`, hạ ngưỡng theme tối còn 2:1: chữ khó đọc trên đốm nền.

Chọn 1 hoặc 2: phải sửa bảng `glass_style` trong plan và test `u25_b1_quiet_buttons_are_control_glass_tinted_on_hover` (tester sửa trước khi code phần này), đồng thời thêm lại assert theme tối ở `u25_b1_quiet_button_text_stays_readable_on_glass`. Chọn 3: chỉ thêm assert.
## Kết quả
File đã đổi (chỉ test):
- `tools/erd-gpui-trial/tests/gallery_glass.rs`: thêm test RG-U25-01, RG-U25-02, U25 b0, b1.
- `tools/erd-gpui-trial/tests/gallery_u5.rs`: `gallery_defaults()` thêm `still: false`.

Chạy headless trong crate, không mở app; không chạy `verify` (viết trước).
- RG trên code hiện tại (trước khi thêm b0, b1): `--test gallery_glass --test cli --test component_style --test gallery_u5` PASS (27 + 32 + 13 + 43).
- Sau khi thêm test: `gallery_glass`, `gallery_u5` không biên dịch, chỉ do E0432 (`gc::buttons::glass_style`), E0609 / E0560 (`GalleryArgs.still`).
- Kiểm thêm bằng bản sao tạm có stub `glass_style` theo đúng bảng plan (đã xoá): 4 test b1 và 2 test RG-U25-01 PASS, nên test biên dịch được và thoả mãn được. Test fail duy nhất là RG-U25-02 do bản sao thay `.still` bằng field khác.
- `rustfmt --check` sạch; `s3b-check recheck` đã chạy.
- Bỏ qua `u5_b1_gallery_exe_prints_usage_and_exits_2_on_bad_arguments` (chạy exe gallery, người dùng cấm mở app); không chạy `cli_inputs` (chạy exe ERD). Sau khi code xong cần chạy test gallery exe khi được phép.

### Test viết trước
| Test | Mã | Cũ | Mới |
|---|---|---|---|
| `u25_b0_still_is_off_without_the_flag` | U25 b0 | — | FAIL (biên dịch) |
| `u25_b0_still_turns_on_and_keeps_the_defaults` | U25 b0 | — | FAIL (biên dịch) |
| `u25_b0_still_leaves_the_other_flags_alone` | U25 b0 | — | FAIL (biên dịch) |
| `u25_b0_still_takes_no_value` | U25 b0 | — | FAIL (biên dịch) |
| `u25_b0_only_the_gallery_usage_lists_still` | U25 b0 | — | FAIL (biên dịch) |
| `u25_b0_erd_parse_rejects_still_like_an_unknown_flag` | U25 b0 | — | FAIL (biên dịch; hành vi ERD phải giữ) |
| `u25_b1_solid_buttons_are_filled_with_their_own_color` | U25 b1 | — | FAIL (biên dịch) |
| `u25_b1_quiet_buttons_are_control_glass_tinted_on_hover` | U25 b1 | — | FAIL (biên dịch) |
| `u25_b1_nav_buttons_have_no_glass` | U25 b1 | — | FAIL (biên dịch) |
| `u25_b1_quiet_button_text_stays_readable_on_glass` | U25 b1 | — | FAIL (biên dịch) |

### Hồi quy
| Mã RG | Test | Kết quả trên code cũ |
|---|---|---|
| RG-U25-01 | `rg_u25_01_button_colors_are_unchanged`, `rg_u25_01_press_scale_is_unchanged` | PASS |
| RG-U25-02 | `rg_u25_02_gallery_reads_old_flags_and_glass_as_before` (assert `!still` thêm sau, hiện không biên dịch); `cli.rs` pass nguyên trạng | PASS |

### Không test được
- Bước 0a, 0b (đặt look, nối trong bin): cần `App`, crate không có `test-support`; thử theo bước 6 (i)–(iv).
- Bước 0d (script): kiểm ở bước 7. Bước 0e: chỉ comment.
- Bước 2–5 (phần vẽ, chuyển động, `GroupSection`) và phần chạy thật của RG-U25-01 (kính tắt, nút co tức thời), RG-U25-02 (`main.rs`, `erd/` không diff): kiểm ở bước 6, 7.
