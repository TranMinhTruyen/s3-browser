# Checkpoint sprint-20 (phạm vi lượt này: R5 nhập/xuất file .sql)
- Cập nhật: 2026-12-02
- Giai đoạn: B6
- Branch đang làm: SP-20/sql_file_io (từ f9e059f; docs sprint-20 chưa commit, không stage)
- Bước hiện tại: B6 — người dùng báo DONE (hoãn đo hiệu năng); report.md, memory, CHANGELOG 7 bản, version `1.1.0-beta.20` đã ghi trong working tree
- Bước tiếp theo: git-flow branch `SP-20/sprint_docs` → commit (sprints/sprint-20/**, memory/*.md, CHANGELOG*.md, build/config.yml; KHÔNG .claude/settings.json) → publish; rồi promote `SP-20/release` → `staging`
- Câu hỏi đang chờ: không có

## Quyết định đã chốt
- R5 chốt 2026-12-01 (mục "Câu hỏi đã biết" của requirement); R6 bỏ. Duyệt plan R5f: có (2026-12-01).
- 2026-12-01: Q35=nút encoding trên toolbar; Q36=cả tab nháp (đổi hành vi cũ, cần RG đóng tab/đóng nhiều/disconnect/restore workspace); Q37=dùng encoding dò được; Q38=A (chardetng cửa sổ 1 MiB).

## Branch
| Branch | Trạng thái | Bước đã đạt | Mốc (hash lớp) | Vòng review | Log mới nhất | Commit | PR |
|---|---|---|---|---|---|---|---|
| SP-20/sql_file_io | ĐÃ MERGE (#60) | B GT F FT V R C P | - | 2/3 ĐẠT | verifier:009, code-reviewer:010 | 122f900 | #60 ready |
| SP-20/sql_file_native | ĐÃ MERGE (#59) | N RT B V R C P | rust=3b7c22339784 | 2/3 ĐẠT (T1 low chưa sửa) | verifier:008, code-reviewer:009 | 66cf270 | #59 ready |
| SP-20/sql_file_encoding | ĐÃ MERGE (#61) | - | - | - | - | ddaddfa | #61 |

## Việc mở
- R1–R3 chưa làm (ngoài phạm vi lượt này); NSIS chưa kiểm (test tay); verifier không xoá file trong build/bin; cần chạy windows:build để có lại s3b_db.dll
