# Checkpoint sprint-21
- Cập nhật: 2026-12-04
- Giai đoạn: B4
- Branch đang làm: SP-21/known_issues_low
- Bước hiện tại: 5c — XONG (commit ef20987, PR #65), CHỜ NGƯỜI DÙNG merge; code-reviewer vòng 2 ĐẠT (016; Q1 go, Q4 comment JSDoc rowsHeight low không sửa), verifier PASS (015). Đã sửa vòng 2: 011 rust-native, 012 rust-tester, 013 react-frontend, 014 react-tester. Review 1 CHƯA ĐẠT (B1,B2,T1 medium đã sửa; Q1 low go bỏ qua, Q2,Q3,T2 low đã làm). Mốc rust=812aca787f79 go=ffa4108470ee fe=ad3a3d4fdd48
- Bước tiếp theo: sau khi người dùng merge #65 vào SP-21/release: git-flow `branch` SP-21/mysql_mssql_connect (branch 2: N2, N3, B2, F3, F4)
- Câu hỏi đang chờ: không có

## Quyết định đã chốt
- 2026-12-03 (trong requirement): R5 đuôi .sql/.js,.mongodb/.redis,.txt, Save as theo provider, tab file chưa gắn connection; R6 ERD 5 DB SQL, tab theo schema chỉ xem, elkjs Web Worker, Rust `schemaRelations`; R7 hint schema/table/cột, một lệnh Rust dùng chung R6, Mongo collection+method, Redis chỉ lệnh không key; chia Go/Rust như requirement; S3 không chuyển Rust.

- 2026-12-03 Q1=làm đủ R1–R7 (R4 làm cuối); Q2=merge xong mới tách branch kế; Q3=đóng T3/T4/C2/P5; Q4=thêm MongoDB cho Commit (không rollback khi standalone, báo rõ); Q5=chỉ SQLite read-only; Q6=toast; Q7=hỏi chỉ khi có xoá (kèm số dòng); Q8=đọc lại theo trang LIMIT/OFFSET; Q9=khung JSON theo nội dung ≤~15 dòng; Q10=thêm cú pháp mongosh (Rust dịch sang runCommand); Q11=người dùng chọn lang-json nhưng mâu thuẫn Q10 (mongosh là JS) → hỏi lại.
- 2026-12-03 Q12=@codemirror/lang-javascript cho Mongo (Redis chữ thường), thay Q11; duyệt plan: có (2026-12-03), bắt đầu branch 1, dừng chờ merge sau PR.
- 2026-12-03 Q13=cho phép ngoại lệ: thay đổi dưới `sprints/sprint-21/` (kể cả ` M requirement.md`) đi theo sang branch, không commit/stash/reset; chỉ commit ở SP-21/sprint_docs. Đường dẫn khác bẩn thì vẫn dừng.

## Branch
| Branch | Trạng thái | Bước đã đạt | Mốc (hash lớp) | Vòng review | Log mới nhất | Commit | PR |
|---|---|---|---|---|---|---|---|
| SP-21/known_issues_low | CHỜ MERGE | N RT B GT F FT V R C P | rust=812aca787f79 go=ffa4108470ee fe=ad3a3d4fdd48 | 2/3 ĐẠT | code-reviewer:016, verifier:015 | ef20987 | #65 ready |

## Việc mở
- không có
