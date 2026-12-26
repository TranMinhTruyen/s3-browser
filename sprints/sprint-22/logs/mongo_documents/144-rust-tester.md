# rust-tester — SP-22/mongo_documents — N7 b8 (bổ sung: `is_complete`, byte NUL) — vòng 1 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: `142-rust-native.md`
- Tiếp tục từ: không có

## Cần xử lý
Không.

## Kết quả

### Test bổ sung (PASS trên code hiện tại, không có test đỏ)
| Test | Kiểm |
|---|---|
| `is_complete_treats_sql_with_nul_as_complete` (`raw`) | NUL ở đầu, cuối, trước `;` của SQL chưa trọn (kể cả thân trigger) → `true`, không panic; bỏ NUL → `false` |
| `next_statement_with_a_later_nul_keeps_the_earlier_trigger_whole` (`split`) | NUL ở câu sau không cắt trigger đứng trước; vòng tách luôn tiến và đi hết script |

- Nhánh NUL trước đó đã được chạy gián tiếp qua case `"SELECT 1\0x; SELECT 2;"` của `next_statement_still_cuts_other_statements_at_the_first_semicolon`; hai test trên thêm kiểm trực tiếp.

### File test đã sửa
- `rust/tests/unit/drivers/sqlite/raw.rs`
- `rust/tests/unit/drivers/sqlite/split.rs`
- Không sửa code production.

### Lệnh đã chạy (`rust/`)
| Lệnh | Kết quả |
|---|---|
| `cargo test -q --lib drivers::sqlite::` | 80 pass, 0 fail, 0 ignored |
| `cargo fmt --check` | sạch |
| `cargo clippy --all-targets -- -D warnings` | sạch |
| `s3b-check recheck` (gốc repo) | đã chạy |

- Không chạy `verify` (theo yêu cầu: chỉ test hẹp). Coverage: không có `cargo llvm-cov`.
- Không cần DB mạng; không khởi động hay dừng container.

### Ghi chú (ngoài phạm vi, chỉ đọc code, chưa chạy)
- `drivers/sqlite/actor.rs` `execute`: script có NUL sau một câu chạy được (vd `INSERT ...;\0`) có vẻ kết thúc bằng lỗi nội bộ `empty statement` và mất kết quả các câu đã chạy. Nhánh này đã có ở `origin/SP-22/release`, không phải thay đổi của branch.
