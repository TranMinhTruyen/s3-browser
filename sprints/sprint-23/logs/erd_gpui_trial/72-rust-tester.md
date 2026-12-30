# rust-tester — SP-23/erd_gpui_trial — U6 b1 bổ sung (viết trước) — vòng 1 — 2026-12-30
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-23/logs/erd_gpui_trial/71-planner.md`
- Tiếp tục từ: `sprints/sprint-23/logs/erd_gpui_trial/70-rust-tester.md`

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U6 b1 bổ sung | rust-ui | Test import thêm `settle_number` từ `gc::inputs::field_input`. Ngoài dòng "U6 b1 bổ sung" của plan, test còn đòi: `1.0` → `1`, `000` → `0`, `100` giữ nguyên; đủ 15 chữ số thập phân thì giữ nguyên (14 thì dọn); không mất chữ số với số lớn (không đi qua `f64`) |

## Kết quả
| Test (`tests/gallery_u6.rs`) | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `u6_b1_number_accepts_unfinished_input`, `u6_b1_number_rejects_signs_exponents_separators_spaces_and_wide_digits` | U6 b1 bổ sung: `accepts` | FAIL (chưa biên dịch) |
| `u6_b1_settle_number_*` (5 test) | U6 b1 bổ sung: `settle_number` | FAIL (chưa biên dịch) |

- `cargo test --test gallery_u6`: 6 lỗi biên dịch E0432/E0433, đều là tên chưa có.
- Đối chiếu kỳ vọng `accepts`/`settle_number` của `Number` bằng stub tạm ngoài repo (`rustc --test`): 9 test pass (7 mới, 2 cũ).
- `rustfmt --check`, `s3b-check recheck`: OK. Chưa chạy `verify` (bước red), clippy chưa chạy cho case mới.
- Case đã viết giữ nguyên; chỉ thêm `settle_number` vào dòng `use`.
- Với số nguyên vượt `Number.MAX_SAFE_INTEGER`, React (Mantine `parseFloat` khi rời ô) làm tròn; test theo quy tắc của plan là giữ đủ chữ số.

### Không test được
- Nối `accepts` vào `InputState::validate` và `settle_number` vào `InputEvent::Blur` (gồm phát `InputEvent::Change`): cần cửa sổ thật hoặc gpui test-support.
- `-0` khi rời ô: plan không đặt case.

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_u6.rs`
