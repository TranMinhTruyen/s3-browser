# rust-tester — SP-23/erd_gpui_trial — U13, RG-U13-01, RG-U13-02 — vòng 1 (bổ sung) — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: logs/erd_gpui_trial/53-rust-ui.md
- Tiếp tục từ: không có

## Cần xử lý
- Cần hỏi người dùng (không chặn, suy ra từ source, chưa nhìn trên cửa sổ thật): mode nghỉ `Hand` làm con trỏ có thể là bàn tay (`Grab`) cả khi rê trên đường nối và cổng, trước đây (`Select`) là `Pointer` (`jellyflow-0.21.0/src/interaction/mod.rs:488-505`). Plan không nói về con trỏ. Lựa chọn: giữ như hiện tại (Recommended, bản thử) / yêu cầu đổi con trỏ theo vật thể đang rê.
- Người dùng kiểm tay: (h), (i) như log 53; thêm lăn chuột và chuột giữa trên cửa sổ thật (mới test ở engine).

## Kết quả
- Chế độ: bổ sung. Không sửa code production.
- `tests/erd_pointer.rs`: 12/12 PASS (10 test viết trước + 2 test mới).
- `s3b-check verify --only ui --base bcf8c200`: ĐẠT (fmt, clippy, cargo test PASS). CẢNH BÁO "Test cũ không bị sửa" chỉ nêu `frontend/src/test/pages/sql/navbar/{DbProfilesErd,DbProfilesFilter}.test.tsx`, ngoài U13.
- `recheck` đã chạy. Không build đè `build/bin/erd-gpui-trial.exe` (không chạy task wails).

### Test thêm
| Test | Nội dung | Kết quả |
|---|---|---|
| `u13_wheel_at_idle_mode_behaves_as_in_select` | Lăn và Ctrl+lăn (nguồn chuột) ở `IDLE_MODE` zoom, cho kết quả giống `Select` | PASS |
| `u13_middle_drag_at_idle_mode_pans_as_in_select` | Kéo chuột giữa trên nền và trên bảng ở `IDLE_MODE` giống `Select` | PASS |

Hai test dùng profile mặc định của `CanvasEngine` (trial không đặt profile riêng).

### RG
| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-U13-01 | `rg_u13_01_dragging_a_table_moves_only_that_table`, `rg_u13_01_clicking_a_table_or_an_edge_selects_it` | PASS (engine); thứ tự đổi mode của `Screen`: chạy thật (b)-(d) log 53 |
| RG-U13-02 | `rg_u13_02_minimap_never_deselects_and_background_click_still_does` | PASS; phần chạy thật (e), (g) log 53 |

### Rà thêm (đọc code)
- Nút zoom/fit là anh em của `canvas_host` và có `.occlude()`, nên nhấn nút không bị coi là nhấn nền.
- Kéo nền đi rồi quay về đúng chỗ cũ (lệch ≤ 5 px) sẽ bỏ chọn: đúng định nghĩa `is_click` trong plan.

### Không test được
- `canvas_host`, `on_press`, `release`, `window_point` trong `screen.rs`: cần cửa sổ; plan cấm thêm feature `test-support`.
- Coverage: không chạy `cargo llvm-cov`.
