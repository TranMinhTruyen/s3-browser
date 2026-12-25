# code-reviewer-recheck — SP-22/mongo_documents — sửa clippy `redundant_closure` (CI `rust`, PR #85) — vòng 7 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/113-code-reviewer-recheck.md, 117-rust-tester.md
- Tiếp tục từ: không có

## Cần xử lý

**0. Kết quả review lại (log 113)**
- Q2: chưa sửa (frontend không đổi giữa hai snapshot); để ngỏ, `low` không chặn
- Q3: chưa sửa (`biome.json` không đổi giữa hai snapshot); để ngỏ, `low` không chặn
- Q4: chưa sửa (`SortableTabRow.tsx` không đổi giữa hai snapshot); để ngỏ, `low` không chặn
- C2: chưa sửa; để ngỏ, `low` không chặn
- B2: chưa sửa (CSS tab không đổi; chờ người dùng xem khi kiểm desktop); `low` không chặn

**1. Phát hiện mới**
Không có.

**2. Kế hoạch sửa**
Không có.
Bỏ qua được (low, không chặn): Q2, Q3, Q4, C2, B2.

## Kết quả

Phạm vi: phần khác nhau giữa `review-7.diff` và `review-8.diff` (+50/-2 dòng snapshot).

| Mục | Kết quả |
|---|---|
| `rust/tests/ffi_tls.rs` (`concurrent_init_is_safe`) | đạt: vẫn 8 thread gọi `s3b_init` đồng thời, mỗi lời gọi phải trả 0; assert fail trong thread thì `join().unwrap()` panic nên test vẫn fail. Thân closure là `assert_eq!` nên không còn dạng `redundant_closure`. Comment nêu đúng lý do không truyền thẳng hàm. Không đổi production, chữ ký, FFI. |
| `.claude/settings.json` (`.env*` từ deny sang ask) | hunk mới trong snapshot, ngoài phạm vi sửa CI; checkpoint ghi người dùng chốt giữ, KHÔNG commit (đưa vào `exclude` khi ship). Hiện chỉ sửa ở cây làm việc, không tính là phát hiện của branch. |
| `memory/pitfalls.md` | không review (memory) |

- Không chạy clippy/test (`verifier` 118 chạy song song). Clippy 1.101 của CI chưa kiểm được ở máy này (log 117); chỉ CI xác nhận.

**3. Kết thúc**
- **Vấn đề có sẵn:** test `cancel_while_waiting_for_a_table_lock_returns_cancelled_creates_no_fk_and_connection_stays_usable` (`rust/tests/create_foreign_key.rs:603`) chập chờn, FK vẫn được tạo sau khi huỷ (log 117, tôi chưa tự kiểm). Câu hỏi xử lý thế nào đang chờ người dùng.
- **Cần cập nhật CLAUDE.md:** không có mục mới; mục §3 Wails `v3.1.0` ở log 113 vẫn còn.
- **Kết luận:** ĐẠT
