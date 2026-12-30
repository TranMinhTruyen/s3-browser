# rust-tester — SP-23/erd_gpui_trial — U14, U15, U16, U17, U18 — vòng 1 (bổ sung) — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/59-rust-ui.md, sprints/sprint-23/logs/erd_gpui_trial/62-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý
- Dòng chưa có test (không unit test được, cần cửa sổ; plan kiểm bằng ảnh hoặc bảng kiểm tay): `.rounded_t(radius)`, lớp con trỏ trong `canvas_host`, `held` (`on_press`, `release`), `lens_painter`, `window_rect`, `grid_painter` (`src/erd/screen.rs`), `with_assets(AppAssets)` (`src/main.rs`).
- orchestrator: U17 bước 4 (a)–(f) theo log 62 cần người dùng xem tay; test không thay được.

## Kết quả
- Chế độ: bổ sung. Không thêm hay sửa file test, không sửa code production. Hai log code không có "Test cần tester xem" hay "Test cũ cần cập nhật theo plan"; phần logic thuần của "Hàm đã sửa" đã có test viết trước (log 57, 61).
- `s3b-check verify --only ui --base bcf8c200`: ĐẠT (fmt, clippy, cargo test, i18n PASS).
- cargo test (release): 228 PASS, 0 FAIL, 0 ignored (PERF chạy, không bị bỏ qua).
- Cảnh báo "Test cũ không bị sửa": `DbProfilesErd.test.tsx` (2 dòng), `DbProfilesFilter.test.tsx` (1 dòng), thuộc task F1 trước, không thuộc U14–U18.
- Coverage: không đo được. `cargo llvm-cov --release` chạy 228/228 PASS nhưng báo `not found *.profraw files`; thử lại với `CARGO_PROFILE_RELEASE_STRIP=false` vẫn vậy. Chưa rõ nguyên nhân.
- `build/bin/erd-gpui-trial.exe`: không build đè, không tắt (35.133.440 byte, 10:41 trước và sau).
- `s3b-check recheck`: không cần, không sửa file `.rs`.

### RG
| Mã RG | Test | Kết quả |
|---|---|---|
| RG-U13-01, RG-U13-02 | `tests/erd_pointer.rs` | PASS |
| RG-U15-01 | `tests/erd_layout.rs` (`rg_u15_01_*`, `u3_*`) | PASS |
| RG-U15-02 | `tests/positions.rs` | PASS; phần `relayout` không gọi `layout_graph` khi có vị trí: reviewer đọc diff |
| RG-U16-01 | `tests/assets.rs` | PASS |
| RG-U17-01 | `tests/erd_pointer.rs` | PASS |
| RG-U18-01 | `tests/erd_canvas.rs` | PASS |

### Hàm đã kiểm
| Hàm | Nơi gọi đã kiểm | Test | Kết quả |
|---|---|---|---|
| `layout_graph`, `groups`, `layout_group`, `layout_loose`, `layout_input`, `node_id` | `Screen::relayout` | `erd_layout` | PASS |
| `shelf`, `wrap_layers`, `columns` | `layout.rs` | `erd_arrange` | PASS |
| `AppAssets::load`, `list` | `main.rs` | `assets` | PASS |
| `hand_cursor` | `Screen::canvas_host` | `erd_pointer` | PASS |
| `lens_frame` | `lens_painter` | `erd_canvas` | PASS |
