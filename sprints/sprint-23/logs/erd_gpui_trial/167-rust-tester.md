# rust-tester — SP-23/erd_gpui_trial — U27 b3 (viết trước) — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: 166-planner.md
- Tiếp tục từ: không có

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U27 b3 | rust-ui | Thêm `pub fn split(style: GlassStyle) -> [GlassStyle; 2]` vào `tools/erd-gpui-trial/src/theme/glass.rs` (`U27.md` §Hợp đồng riêng của task). `gallery_glass` đang không biên dịch (`E0425`, không có `split` trong `glass`, dòng 1432 và 1448): red đúng. Sau đó làm phần còn lại theo log 166, không sửa test. |
| verify | orchestrator | `verify: dời sang U28` (`dong-task.md`). |

## Kết quả

### Test viết trước
| Test (`gallery_glass.rs`) | Mã | Code cũ / code mới |
|---|---|---|
| `u27_b3_split_body_keeps_the_face_without_rim_and_lit` | U27 b3 | chưa có hàm / FAIL (không biên dịch) |
| `u27_b3_split_edge_keeps_only_rim_and_lit` | U27 b3 | chưa có hàm / FAIL (không biên dịch) |

Mỗi test chạy trên ba `Surface` × hai theme và một style mẫu có sáu trường khác nhau, đều khác trong suốt (bắt lỗi giữ nhầm hay tráo trường, ví dụ `lit` của `Floating` sáng vốn đã trong suốt). So bằng đúng cả struct.

### Hồi quy (chạy trước khi thêm test)
| Mã RG | Test | Kết quả |
|---|---|---|
| RG-U27-01 | `gallery_u7` (27), `gallery_tabs` (6), `gallery_u8` (50), `gallery_u9` (59) | PASS: 142/142 |
| RG-U27-01 (phần chạy thật: `data_grid` kính tắt ≤ 70 MB) | không test được ở đây | đợt cuối C |

- `gallery_glass` trước khi thêm: 44/44 PASS. Sau khi thêm: không biên dịch nên 44 test cũ cũng chưa chạy lại được cho tới khi có `split`.
- RG-U24-02: lượt này chỉ chạy phần nằm trong các file trên; phần còn lại không chạy lại.
- `cargo fmt --check`: 0. `clippy` không chạy (test chưa biên dịch).
- Lệnh gốc `cargo test --test ...` và `cargo fmt --check` theo `dong-task.md`. Đã grep `CARGO_BIN_EXE|Command::new` trên 5 file đã chạy và `tests/ui/`: không có.
- Không mở app, không chạy test gọi exe, không chạy `verify`.
- `recheck`: đã chạy.

### Không test được
- Lớp viền và thân trên khung `DataGrid`, `MongoGrid`, `JsonDocumentList` (U27 b3, b4): code vẽ, kiểm ở đợt cuối.
- Coverage: không chạy `cargo llvm-cov`.

### File đã đổi
- `tools/erd-gpui-trial/tests/gallery_glass.rs` (chỉ thêm hai test ở cuối file).

Hash (`--base bcf8c200`): `rust=e69de29bb2d1 go=9aec05b056ee fe=aebc10daeb34 ui=82c9ef1c321a gotest=9c791e95fbc4 fetest=0f490360c5f6 rusttest=c6d34374629a`
