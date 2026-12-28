# Checkpoint sprint-22
- Cập nhật: 2026-12-28
- Giai đoạn: B6
- Branch đang làm: không
- Bước hiện tại (ngoài B4): B6 bước 17 — người dùng DONE và đồng ý tạo PR (2026-12-28); report, memory, version đã ghi
- Bước tiếp theo (ngoài B4): git-flow branch SP-22/sprint_docs → ship → promote → bước 18
- Quyết định 2026-12-28: user_docs tách từ origin/SP-22/release (ngoại lệ); version beta 1.1.0-beta.22, ngày 2026-12-28
- Câu hỏi đang chờ (cấp sprint): không có (2026-12-28: người dùng trả lời chưa DONE, chờ test)

## Quyết định đã chốt (cấp sprint)
- Triển khai sprint-22 đủ R1–R15; duyệt plan: có (2026-12-17). R16 (huỷ lệnh DB) thêm sau, đã ship.
- R10, R11, R12, R14, R15 chuyển sang sprint-23
- Git: tự tạo branch, commit, push, tạo PR từng branch sau khi đạt; người dùng tự merge, merge xong mới làm branch sau
- Ship: commit hết file trong sprints/sprint-22/, trừ file lộ secret/thông tin máy
- Mỗi lần bắt đầu branch mới thì xoá checkpoint cũ, chỉ giữ trạng thái hiện tại (2026-12-26)
- Container test chạy bằng Kiri

## Branch
| Branch | Trạng thái | Tách từ | Commit | PR |
|---|---|---|---|---|
| SP-22/cleanup_stable_tests | ĐÃ SHIP (merged) | - | - | #78 |
| SP-22/design_base | ĐÃ SHIP (merged; VF 02/07 MANUAL) | - | - | #80 |
| SP-22/design_workspaces | ĐÃ SHIP (merged) | - | - | #81 |
| SP-22/user_bugs | ĐÃ SHIP (merged) | - | - | #82 |
| SP-22/sql_profile_transfer | ĐÃ SHIP (merged; VF-SPT-04 MANUAL) | - | - | #83 |
| SP-22/sql_editor_tools | ĐÃ SHIP (merged) | - | - | #84 |
| SP-22/mongo_documents | ĐÃ SHIP (merged, gồm R16) | - | 230bea5d (squash 325b3f34) | #85 |
| SP-22/layout_audit | ĐÃ SHIP (merged) | 325b3f34 | 4b652238 | #86 |
| SP-22/user_docs | ĐÃ SHIP (chờ merge; VF-DOC-02 MANUAL) | c5db8157 | a0887258 | #87 |

## Việc mở (cấp sprint)
- user_docs/F3: hỏi version beta trước khi viết CHANGELOG
- B5 ghi memory/pitfalls.md (nếu chưa có): v8 đếm sai nhánh `if` sau `await` (tách hàm đồng bộ); test Go `t.Skip` khi thiếu `-tags portable` làm verify báo ok giả (dùng `keyring.MockInit()`); kéo tab dnd-kit không DragOverlay trong dải cuộn không tính độ cuộn
- Đã tạo sprints/sprint-23/requirement.md (2026-12-28: R1 bản thử ERD GPUI có cổng dừng + R10, R11, R12, R14, R15); chưa commit, đưa vào `exclude` khi ship user_docs, đi cùng sprint_docs. Lập plan sau khi sprint-22 xong
- layout_audit: tài liệu dài trong editor nhảy vị trí cuộn khi giảm cỡ chữ (V5: đã sửa, commit 4b652238)
- Báo cáo (R16, low): C2, C3, C4, C5, T1; SQL chứa NUL → `empty statement`; document rất lớn thì Ctrl+Space có thể gợi ý db trong chuỗi/regex/comment
- Báo cáo (low các branch khác): theo log reviewer trong logs/<branch>/
- Test chập chờn: rust/tests/mysql.rs:1115 (ngưỡng 10 s) và mốc cứng 2–10 s ở postgres_{tls,cancel_race,schema}.rs, mysql.rs, mssql.rs; VF-SET-05; VF-MGD-07
- Chờ người dùng: CLAUDE.md §3 còn ghi Wails v3.1.0 (dependency đã lên 3.2.0); rule màu plan.md §8 vào docs/conventions/frontend-ui.md (chưa xác nhận đã dán đủ)
<!-- end -->
