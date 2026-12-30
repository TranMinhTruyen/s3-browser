# rust-tester — SP-23/erd_gpui_trial — U5 (bổ sung), U6 (viết trước) — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-23/logs/erd_gpui_trial/68-rust-ui.md`
- Tiếp tục từ: `sprints/sprint-23/logs/erd_gpui_trial/67-rust-tester.md`

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U6 đường module | rust-ui | Test import: `validate_export` từ `gc::modals::export_profile_modal`; `validate_import` từ `gc::modals::import_password_modal`; `DateTimeKind`, `DateTimeParts`, `CalendarDay`, `month_grid`, `parse_date_time`, `format_date_time` từ `gc::modals::date_time_picker_modal`; `ComboItem`, `filter`, `dropdown_width` từ `gc::inputs::combobox::combobox`. Field của `ComboItem`, `CalendarDay`, `DateTimeParts` phải `pub`; `PasswordError`, `ExportErrors` derive `Debug`. Khai nơi khác thì re-export |
| U6 clippy | rust-ui | Đường `combobox::combobox` do plan đặt bị `clippy::module_inception`; thêm `#[allow(clippy::module_inception)]` trên `mod` con |
| U6 bổ sung | rust-tester | Sau khi có code: test đối chiếu key mà `gallery/{combobox,modals}.rs` đọc với `gallery-data.json` (kiểu như `u5_b1_...`) |
| Cảnh báo verify | orchestrator | "Test cũ không bị sửa": `frontend/src/test/pages/sql/navbar/DbProfilesErd.test.tsx` (2 dòng), `DbProfilesFilter.test.tsx` (1 dòng); có sẵn trên branch, không do lượt này |

### Cần hỏi người dùng
1. U6, `FieldKind::Number`: `accepts` nên trả gì với chuỗi đang gõ dở "-", "-1.", "."? Nếu hàm lọc từng phím mà từ chối "-" thì không gõ được "-1.5". Chưa assert.
   - A (Recommended): chấp nhận các tiền tố này khi gõ.
   - B: chỉ chấp nhận số hoàn chỉnh, ô nhập tự xử lý chuỗi dở.

## Kết quả

### U5 (bổ sung)
- `gallery_u5`: 44 passed, 0 failed. Thêm `u5_b1_gallery_sources_read_only_keys_present_in_the_data`.
- `s3b-check verify --only ui --base bcf8c200` (chạy trước khi có test U6): ĐẠT, kèm cảnh báo ở trên.
- Không thấy lỗi khi soát code U5. Coverage không đo.

### U6 (viết trước)
| File / test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `tests/field_input_u6.rs` `rg_u6_01_field_input_style_is_unchanged_for_every_state_theme_and_size` | RG-U6-01 | PASS |
| `tests/theme_tokens.rs`, `theme_kit.rs`, `component_style.rs` (không sửa) | RG-U6-02 | PASS (13, 4, 11) |
| `tests/gallery_u6.rs` `u6_b1_*` | U6 bước 1: `FieldKind`, `accepts`, `shows_error` | FAIL (chưa biên dịch) |
| `u6_b2_*` | U6 bước 2: `filter`, `dropdown_width` | FAIL (chưa biên dịch) |
| `u6_b3_*` | U6 bước 3: `button_variants`, `validate_export`, `validate_import` | FAIL (chưa biên dịch) |
| `u6_b4_*` | U6 bước 4: `month_grid`, `parse_date_time`, `format_date_time` | FAIL (chưa biên dịch) |
| `u6_b5_*` | U6 bước 5: dữ liệu gallery `combobox`, `modals` | FAIL (chưa biên dịch) |

- `gallery_u6` (27 test): chỉ 6 lỗi biên dịch E0432/E0433, đều là tên chưa có.
- Đối chiếu kỳ vọng bằng crate stub tạm (đã xoá): 26 pass, 1 fail (`u6_b5`, vì dữ liệu chưa có); clippy sạch.
- `u6_b5` đòi mỗi mục có một chuỗi từ 40 ký tự; ngưỡng này do tester chọn.
- `rustfmt --check` và `s3b-check recheck`: OK.

### Không test được
- U5: `render` (cả trạng thái loading qua `bind_click`), sự kiện `TagsInput`/`SearchInput`, chuột và phím của `SliderInput` (`Range::at`, `Range::key`, `fraction` là private), vẽ gallery, `--ready-file`, bin mở cửa sổ (chỉ test đường thoát mã 2). Lý do: cần cửa sổ thật hoặc gpui test-support; crate không có dev-dependency.
- U6: vẽ mọi component; nút xoá và ô tìm của Combobox (kể cả reset từ khoá khi đóng); luồng Export; nút Today/OK và prop `now` của picker; cấu hình AppToaster; nối `SECTIONS` và `--open` của gallery; nút xoá ô tìm ERD (phần chạy của RG-U6-01, kiểm tay).
- U6: plan không nêu tên, giá trị token màu/chiều cao modal hay chữ ký style của component mới nên chưa có test.
- U6: quy tắc `accepts` cho Mask/Pin/Color plan chưa chốt; chỉ assert chuỗi rỗng.

### File đã đổi (`tools/erd-gpui-trial/tests/`)
- `gallery_u5.rs` (sửa)
- `gallery_u6.rs`, `field_input_u6.rs` (mới)
