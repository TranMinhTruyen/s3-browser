# rust-tester — SP-23/erd_gpui_trial — U25 (làm lại), U26 (viết trước) — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: 161-planner.md
- Tiếp tục từ: không có

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U25, U26 | rust-ui | `tests/gallery_glass.rs` đang đỏ (46 lỗi biên dịch do API mới chưa có). Làm U25 bước 1–5, 7 rồi U26 bước 1a–6, 8. |
| verify | orchestrator | `verify: dời sang U28` (`dong-task.md`). `gallery_u5` và các test gọi exe chưa chạy. |

## Kết quả

### Test viết trước
| Test | Mã | Code cũ | Stub theo plan |
|---|---|---|---|
| `u25_b1_thin_fades_the_edges_and_keeps_the_face`, `u25_b1_plain_keeps_only_the_face_and_the_rim`, `u25_b1_tint_steps_cover_the_face_once_then_twice`, `u25_b1_edge_steps_brighten_only_the_rim_up_to_opaque`, `u25_b1_at_returns_each_step_exactly_and_clamps`, `u25_b1_at_halfway_is_the_mean_of_each_rgba_channel`, `u25_b1_tint_target_prefers_press_over_hover`, `u25_b1_solid_buttons_are_flat_steps_of_their_own_color`, `u25_b1_white_text_is_no_harder_to_read_on_any_solid_step`, `u25_b1_quiet_buttons_are_glass_tinted_step_by_step`, `u25_b1_nav_buttons_have_no_glass`, `u25_b1_quiet_button_text_stays_readable_on_glass` | U25 | FAIL (không biên dịch) | PASS |
| `u26_b0_spring_constants_are_the_planned_ones`, `u26_b1a_badge_is_flat_and_opaque`, `u26_b3_input_is_a_plain_panel_with_a_state_rim`, `u26_b3_invalid_input_text_stays_readable_on_glass`, `u26_b6_toast_is_an_opaque_gradient_tinted_by_its_status`, `u26_b6_toast_text_is_no_harder_to_read_than_without_glass` | U26 | FAIL (không biên dịch) | PASS |
| `u24_*` đã đổi theo sáu trường `top, bottom, rim, lit, ring, glow` | U24 đổi theo Solis | FAIL (không biên dịch) | PASS |

- Đỏ trên code thật: `--test gallery_glass` exit 101, 46 lỗi biên dịch, đều do API mới chưa có: `glass_steps`, `at`, `badge`, `edge_steps`, `input`, `plain`, `thin`, `tint_steps`, `tint_target`, `toast`, `TINT`, `SPRING_RESPONSE`, `SPRING_DAMPING`, `SLIDE_DAMPING`, trường `lit`/`ring`/`glow`, `filled` còn 1 tham số.
- Kiểm với stub theo số của plan (bản sao tạm, đã xoá): 44 pass, 0 fail; `clippy --test gallery_glass` không báo gì ở file test. Stub không thay cho code thật.
- Đã bỏ theo log 161: test lift, 3 test glow, 4 test strips và helper `glow`/`cells`/`check_cells`/`Cell`, `u26_b1a_badge_text_...`, `u26_b2_selected_fill_...`.

### Hồi quy
| Mã RG | Test | Kết quả |
|---|---|---|
| RG-U24-01, RG-U25-01, RG-U25-02, RG-U26-01 | `gallery_glass.rs` (`rg_u24_01_*`, `rg_u25_01_*`, `rg_u25_02_*`, `rg_u26_01_styles_are_unchanged`), giữ nguyên assert | Code thật: không chạy được (file chưa biên dịch); stub: PASS |
| RG-U24-02 | `gallery_tabs`, `gallery_u6`, `gallery_u7`, `gallery_u8`, `gallery_u9`, `field_input_u6`, `component_style`, `theme_kit`, `theme_tokens` | PASS trên code thật: 213 pass, 0 fail |
| RG-U24-02 (`gallery_u5`) | gọi exe | không chạy, dời sang U28 |

- Skip: 0. `cargo fmt --check`: PASS.
- `verify: dời sang U28`. Không mở app, không chạy test gọi exe (đã grep `CARGO_BIN_EXE|Command::new` trên 10 file và mod dùng chung: không có).
- `recheck`: đã chạy.

### Không test được
- Code vẽ và sự kiện (`gc/glass.rs` `layer`, `Press`, `Pane`, `GroupSection`, spring/transition, `.shadow`): kiểm bằng mắt ở U28 (đợt cuối A, B, C).
- `glide` và số layer/entity: plan không có case.
- Coverage: không chạy `cargo llvm-cov`.

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_glass.rs`

Hash (`--base bcf8c200`): `rust=e69de29bb2d1 go=9aec05b056ee fe=aebc10daeb34 ui=bbadb2947a86 gotest=9c791e95fbc4 fetest=0f490360c5f6 rusttest=04e300da8204`
