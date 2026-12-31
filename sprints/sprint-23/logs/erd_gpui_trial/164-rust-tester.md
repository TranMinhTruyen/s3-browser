# rust-tester — SP-23/erd_gpui_trial — U27 (viết trước) — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: 161-planner.md, 163-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U27 | rust-ui | Làm bước 1–5 rồi 7 (bước 6, 8 ở đợt cuối). Không có test đỏ: U27 b1–b4 không có hàm thuần mới (`U27.md` §Case mới). 257 test hiện đang PASS và phải giữ PASS, không sửa. |
| verify | orchestrator | `verify: dời sang U28` (`dong-task.md`). |

## Kết quả

### Test viết trước
Không thêm hay sửa test: `U27.md` và RG-U27-01 quy định vậy. Case b9 (`glass_for`) chỉ viết khi đợt cuối phải làm bước 9b.

### Hồi quy (code trước U27, chạy sau U26)
| Mã RG | Test | Kết quả |
|---|---|---|
| RG-U27-01 | `gallery_u7` (27), `gallery_tabs` (6), `gallery_u8` (50), `gallery_u9` (59) | PASS: 142/142 |
| RG-U27-01 (phần chạy thật: `data_grid` kính tắt ≤ 70 MB) | không test được ở đây | đợt cuối C |
| RG-U24-02 | `component_style` (13), `theme_kit` (4), `theme_tokens` (11), `gallery_u6` (42), `field_input_u6` (1), và `gallery_u7`, `u8`, `u9`, `tabs` ở trên | PASS |
| RG-U24-02 (`gallery_u5`, ảnh ERD, hai bảng) | gọi exe hoặc chạy thật | không chạy, ở U28 |

- `gallery_glass`: 44/44 PASS. Tổng 10 file: 257 pass, 0 fail, 0 skip. `cargo fmt --check`: 0.
- Lệnh gốc `cargo test --test ...` và `cargo fmt --check` theo `dong-task.md`. Đã grep `CARGO_BIN_EXE|Command::new` trên 10 file và `tests/ui/mod.rs`: không có (`tests/common/mod.rs` có, nhưng 10 file này không nạp).
- Không mở app, không chạy test gọi exe, không chạy `verify`, không dùng `--skip`.
- `recheck`: không chạy vì không sửa file `.rs`.

### Không test được
- Lớp kính ở `tab_frame`, `sortable_tab`, `tab_drag_preview`, khung `data_grid`, `mongo_view` (U27 b1–b5): code vẽ, kiểm bằng mắt và đo RAM, CPU ở đợt cuối (A, B9–B11, C).
- Coverage: không chạy `cargo llvm-cov`.

### File đã đổi
- Không có (chỉ log này).

Hash (`--base bcf8c200`): `rust=e69de29bb2d1 go=9aec05b056ee fe=aebc10daeb34 ui=db89122ecaf7 gotest=9c791e95fbc4 fetest=0f490360c5f6 rusttest=04e300da8204`
