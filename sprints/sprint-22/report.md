## Kết quả sprint-22
- Trạng thái: DONE (2026-12-28), bản beta `1.1.0-beta.22`
- Tổng thay đổi (`31a8f362..a0887258`): 2507 file, +400320 / -6597 dòng (phần lớn là log và ảnh verify trong `sprints/`). Không tính `sprints/` và `docs/`: 567 file, +40878 / -5976 dòng.

### Branch
| Branch | Yêu cầu | Số log review | Commit | PR vào SP-22/release | Trạng thái |
|---|---|---|---|---|---|
| SP-22/cleanup_stable_tests | R5, R6 | 2 | 1cb228ad, e402b10f | [#78](https://github.com/TranMinhTruyen/s3-browser/pull/78) | Đạt, đã merge |
| SP-22/design_base | R1 (nền, modal), R8 (một phần) | 2 | 0ce0c308 | [#80](https://github.com/TranMinhTruyen/s3-browser/pull/80) | Đạt, đã merge |
| SP-22/design_workspaces | R1 (S3, SQL, lưới) | 3 | aea5936c | [#81](https://github.com/TranMinhTruyen/s3-browser/pull/81) | Đạt, đã merge |
| SP-22/user_bugs | R3 | 2 | 3b66ed71 | [#82](https://github.com/TranMinhTruyen/s3-browser/pull/82) | Đạt, đã merge |
| SP-22/sql_profile_transfer | R2, R6 | 2 | 774aefc5 | [#83](https://github.com/TranMinhTruyen/s3-browser/pull/83) | Đạt, đã merge |
| SP-22/sql_editor_tools | R8 (Run, chọn DB, Ctrl+Space), R9 | 3 | 79602faf, a1027378, b1bfa60f | [#84](https://github.com/TranMinhTruyen/s3-browser/pull/84) | Đạt, đã merge |
| SP-22/mongo_documents | R4, R13, R8, UI-1–UI-16, TAB-1, TAB-2, R16 | 19 | 325b3f34 (squash) | [#85](https://github.com/TranMinhTruyen/s3-browser/pull/85) | Đạt, đã merge |
| SP-22/layout_audit | R8 (rà soát), R1 (3 cỡ, 7 ngôn ngữ) | 10 | 4b652238 (commit cuối) | [#86](https://github.com/TranMinhTruyen/s3-browser/pull/86) | Đạt, đã merge |
| SP-22/user_docs | R7 | 1 | a0887258 | [#87](https://github.com/TranMinhTruyen/s3-browser/pull/87) | Đạt, đã merge |

### File sửa đổi và thêm mới
| Vùng | Số file | +/- |
|---|---|---|
| `frontend/` | 333 | +16613 / -2391 |
| `rust/` | 79 | +11214 / -1191 |
| `internal/` | 43 | +4960 / -139 |
| `tools/` | 24 | +3936 / -42 |
| `.claude/` | 23 | +2099 / -863 |
| `docs/` (trước user_docs) | 357 | +1546 / -610 |

Riêng user_docs: 420 file, +8919 / -99 (hướng dẫn, ảnh, PDF, README, CHANGELOG 7 ngôn ngữ).

### Đối chiếu yêu cầu
| Yêu cầu | Trạng thái | Ghi chú |
|---|---|---|
| R1 giao diện mới | Đã làm | #80, #81, #86; VF-DSB-02, 07 kiểm tay |
| R2 Import/Export profile SQL | Đã làm | #83; VF-SPT-04 kiểm tay |
| R3 lỗi người dùng gặp | Đã làm | #82 |
| R4 lỗi nội bộ MongoDB | Đã làm | #85 |
| R5 test không ổn định | Đã làm các test trong plan | #78; vẫn còn test chập chờn khác, xem dưới |
| R6 dọn code chết, config | Đã làm | #78, #83 |
| R7 tài liệu | Đã làm | #87 |
| R8 lỗi bổ sung | Đã làm | #80, #84, #85, #86 |
| R9 cỡ chữ editor, nút encoding | Đã làm | #84 |
| R13 Expand/Collapse All | Đã làm | #85 |
| UI-1–UI-16, TAB-1, TAB-2 | Đã làm | #85; UI-14, UI-15, UI-16 cần kiểm tay trên desktop |
| R16 huỷ lệnh DB (thêm giữa sprint) | Đã làm | #85 |
| R10, R11, R12, R14, R15 | Chuyển sprint-23 | người dùng chốt 2026-12-17 |

### Cần kiểm tay
- VF-DSB-02, VF-DSB-07 (modal native).
- VF-SPT-04 (profile SQL).
- VF-DOC-02: xem 7 file PDF hướng dẫn.
- UI-14, UI-15, UI-16 trên desktop.

### Kết quả kiểm tra
- Mỗi branch được `verifier` và `code-reviewer` chấm trước khi ship; chi tiết và coverage frontend nằm trong `logs/<slug>/`.
- user_docs: review ĐẠT, verify ĐẠT (check-pdf 7 PDF, VF-DOC-01); không đổi Rust, Go, frontend nên không chạy test các lớp đó.

### Vấn đề còn lại
- Test chập chờn: `rust/tests/mysql.rs` (ngưỡng 10 s) và mốc cứng 2–10 s ở `postgres_{tls,cancel_race,schema}.rs`, `mysql.rs`, `mssql.rs`; VF-SET-05; VF-MGD-07.
- R16 (low): C2, C3, C4, C5, T1; SQL chứa ký tự NUL báo `empty statement`; với document rất lớn, Ctrl+Space có thể gợi ý tên db trong chuỗi, regex hoặc comment.
- user_docs (low): ảnh ru `03-connect-modal` có chú thích hơi tràn mép; ảnh `sql-mongo-expanded` chỉ đóng khung một dòng dù chú thích nhắc "fields and arrays".
- Tài liệu, có từ trước: 7 `user-guide.md` còn ghi version 0.0.1-beta.1; PDF không có bookmark; PDF tiếng Việt có ký tự không map Unicode; guide zh-CN, zh-TW có vài chỗ `**` không hiện đậm.
- Plan ghi minimap ERD đã bỏ nhưng app vẫn có; hướng dẫn và ảnh khớp app.
- Phát hiện low khác theo log reviewer trong `logs/<slug>/`.
- Cần cập nhật quy ước (chờ người dùng): `CLAUDE.md` §3 còn ghi Wails v3.1.0 (dependency đã lên 3.2.0); luật màu ở `plan.md` §8 cho `docs/conventions/frontend-ui.md`; `docs/conventions/rust.md` theo hành vi huỷ mới của R16.
