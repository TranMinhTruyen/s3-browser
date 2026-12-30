# rust-tester — SP-23/erd_gpui_trial — U16, U17, U18, RG-U16-01, RG-U17-01, RG-U18-01 — vòng 1 (viết trước) — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/59-rust-ui.md, sprints/sprint-23/investigation/bs-11.md
- Tiếp tục từ: không có

## Cần xử lý
Không có.

## Kết quả
- Chế độ: viết trước. Không sửa code production. Chỉ chạy hẹp (bản release), không chạy `verify`.
- File test (trong `tools/erd-gpui-trial/tests/`): `assets.rs` (mới, 6 test), `erd_pointer.rs` (thêm 3), `erd_canvas.rs` (thêm 11; chỉ đổi dòng `use` và chú thích đầu file, test cũ giữ nguyên).
- Trên code hiện tại: cả ba file không biên dịch, chỉ vì E0432 (`erd_gpui_trial::assets`, `hand_cursor`, `LENS_INSET`, `LENS_MIN`, `lens_frame`).
- U15, U14: "Dòng chưa có test" của log 59 chỉ có `.rounded_t(radius)` (kiểm bằng ảnh), plan không đòi test; không thêm.
- Đối chiếu test (vì test mới chưa biên dịch được): bản sao crate trong thư mục tạm, đã xoá.
  - Bản giả giữ hành vi cũ (`AppAssets` chuyển thẳng sang `Assets`, `hand_cursor` và `lens_frame` trả `None`): mọi RG PASS; 4 test U16, 1 test U17, 7 test U18 FAIL ở assert.
  - Bản tham chiếu dựng theo plan: 40/40 PASS (`assets` 6, `erd_canvas` 19, `erd_pointer` 15); clippy `-D warnings` sạch. `icon_assets!` và `gpui_kit::AssetSource` biên dịch được như §API component ghi.
  - Bản sao dùng chung `target/` của crate: đã `touch` `src/lib.rs`, `src/main.rs` (không đổi nội dung) và build lại, không đụng `build/bin`.
- `s3b-check recheck`: đã chạy.

### RG
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-U16-01 | `assets::rg_u16_01_*` (2 test) | PASS với hành vi cũ (bản giả); code hiện tại chưa biên dịch |
| RG-U17-01 | `erd_pointer::rg_u17_01_port_edge_label_minimap_and_unknown_keep_the_kit_cursor`; test U13 giữ nguyên | PASS (bản giả); 12 test U13 PASS trên code hiện tại trước khi sửa file |
| RG-U18-01 | `erd_canvas::rg_u18_01_a_large_enough_lens_gets_no_extra_frame`; test `minimap_size`, `appearance` giữ nguyên | PASS (bản giả); 8 test cũ của `erd_canvas` PASS trên code hiện tại trước khi sửa file |

### Test viết trước
| Test | Mã | Code hiện tại | Bản giả hành vi cũ | Phải đạt sau code |
|---|---|---|---|---|
| `assets::u16_b1_*` (4 test) | U16 b1 | FAIL (biên dịch) | FAIL | PASS |
| `erd_pointer::u17_b1_open_and_closed_hand_...` | U17 b1 | FAIL (biên dịch) | FAIL | PASS |
| `erd_pointer::u17_b1_other_cursors_...` | U17 b1 | FAIL (biên dịch) | PASS (ca phủ định) | PASS |
| `erd_canvas::u18_b1_*` (10 test) | U18 b1 | FAIL (biên dịch) | 7 FAIL; `constants`, `no_room`, `non_finite` PASS | PASS |

### Không test được
- U16 b2–3 (`main.rs` dùng `AppAssets`, icon hiện trên cửa sổ): ảnh.
- U17 b2–3 (`held`, lớp đặt con trỏ, không chặn chuột): bảng kiểm U17 bước 4.
- U18 b2–3 (cell vùng đang xem, lớp phủ, màu theo theme): ảnh U18 bước 4.

## Cần hỏi người dùng
Không có.
