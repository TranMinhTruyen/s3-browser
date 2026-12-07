# Checkpoint sprint-21
- Cập nhật: 2026-12-07
- Giai đoạn: B4
- Branch đang làm: SP-21/mongo_redis_connect (sắp tách)
- Bước hiện tại: docs — git-flow branch SP-21/sprint_docs — CHỜ NGƯỜI DÙNG (git-flow từ chối: luật branch chỉ cho ` M` với memory/*.md và build/config.yml; checkpoint.md/progress.md là ` M`). Chưa tạo branch nào.
- Bước tiếp theo: 5d — rust-native — task native của plan/mongo_redis_connect.md
- Câu hỏi đang chờ: Q20 — luật git-flow `branch` chặn ` M` dưới sprints/sprint-21/logs/. Phương án: A (Recommended) người dùng sửa .claude/agents/git-flow.md cho phép ` M` dưới sprints/sprint-NN/ khi branch là sprint_docs; B người dùng tự đưa 2 file log ra ngoài working tree (hoặc tự git checkout/commit), rồi tách branch, sau đó đưa lại; C người dùng tự tạo branch bằng git switch -c (file đi theo), orchestrator làm tiếp từ 5d.

## Yêu cầu thêm 2026-12-04 (người dùng, poll)
- R-connect mới: nút Connect (PlugZap) ở SqlHeaderButtonGroup.tsx (hiện notifyNoBackend) mở modal connect giống S3 (showConnectModal mode connect, ConnectModal.tsx); thông tin nhập tay LUÔN lưu thành profile, mật khẩu chỉ lưu khi tick "Save password"; sửa Go (ConnectDb hiện chỉ nhận DbProfileRefInput) + FE. Làm trong sprint-21 branch mới; Q2=A: chưa tách branch khi #66 chưa merge. Đang: investigator bổ sung rồi planner (Q15, hợp đồng Go-FE, vị trí branch). KHÔNG tách branch/sửa code.
- Planner (2026-12-04): R8 = branch mới SP-21/sql_connect_modal, vị trí 3b (sau mongo_redis_connect, trước table_data_commit), tách sau khi #3 merge. Phạm vi: Go 1 method mới (DbProfileInput + savePassword, trả profile), FE tái dùng DbProfileModal mode connect + action store; không Rust. Plan/sql_connect_modal.md CHƯA tạo, chờ Q15-Q17. Gọi lại planner kèm trả lời.
- Planner xong R8 (SẴN SÀNG): plan/sql_connect_modal.md, tasks B7, F16, F17, F18, 10 RG; method Go mới ConnectDbWithInput + TestDbConnection (ConnectDbInput{profile, savePassword}); không câu hỏi mới. Chỉ tách branch sau khi #66 rồi PR branch 3 (mongo_redis_connect) được merge. Rủi ro #15: profile mạng không cần mật khẩu vẫn mở modal mỗi lần Connect từ danh sách (xem lại khi test tay).
- Việc chuyển sprint sau (sprint-22): nút Import profile (FileUp) ở SqlHeaderButtonGroup và Export trong menu chuột phải profile SQL.

## Quyết định đã chốt
- 2026-12-07 Q19=2: commit docs (checkpoint.md, progress.md) ở SP-21/sprint_docs trước, working tree sạch rồi mới tách mongo_redis_connect; không để checkpoint/progress ở trạng thái sửa chưa commit trước lúc tách branch.
- 2026-12-07 Q18=A: người dùng xác nhận trực tiếp (poll session chính) ngoại lệ Q13 áp dụng cho checkpoint.md, progress.md và mọi thay đổi dưới sprints/sprint-21/ (kể cả file đã track bị sửa); đi theo sang branch mới, chỉ commit ở SP-21/sprint_docs. Verify bù #1, #2: chọn A, KHÔNG chạy verifier, chỉ giữ thư mục verify đã viết.
- 2026-12-04 R8: Q15=CÓ Test connection (Go mở thử rồi đóng, không lưu); Q16=mở modal Connect điền sẵn profile để nhập mật khẩu (không tạo profile mới, tick Save password thì lưu); Q17=Save password không tick sẵn.
- 2026-12-04 Q14=A: loại cũ là SQLite, cổng đang là cổng mặc định của bất kỳ loại mạng nào thì đổi sang cổng mặc định loại mới; cổng tự gõ giữ.
- 2026-12-03 (trong requirement): R5 đuôi .sql/.js,.mongodb/.redis,.txt, Save as theo provider, tab file chưa gắn connection; R6 ERD 5 DB SQL, tab theo schema chỉ xem, elkjs Web Worker, Rust `schemaRelations`; R7 hint schema/table/cột, một lệnh Rust dùng chung R6, Mongo collection+method, Redis chỉ lệnh không key; chia Go/Rust như requirement; S3 không chuyển Rust.

- 2026-12-03 Q1=làm đủ R1–R7 (R4 làm cuối); Q2=merge xong mới tách branch kế; Q3=đóng T3/T4/C2/P5; Q4=thêm MongoDB cho Commit (không rollback khi standalone, báo rõ); Q5=chỉ SQLite read-only; Q6=toast; Q7=hỏi chỉ khi có xoá (kèm số dòng); Q8=đọc lại theo trang LIMIT/OFFSET; Q9=khung JSON theo nội dung ≤~15 dòng; Q10=thêm cú pháp mongosh (Rust dịch sang runCommand); Q11=người dùng chọn lang-json nhưng mâu thuẫn Q10 (mongosh là JS) → hỏi lại.
- 2026-12-03 Q12=@codemirror/lang-javascript cho Mongo (Redis chữ thường), thay Q11; duyệt plan: có (2026-12-03), bắt đầu branch 1, dừng chờ merge sau PR.
- 2026-12-03 Q13=cho phép ngoại lệ: thay đổi dưới `sprints/sprint-21/` (kể cả ` M requirement.md`) đi theo sang branch, không commit/stash/reset; chỉ commit ở SP-21/sprint_docs. Đường dẫn khác bẩn thì vẫn dừng.

## Branch
| Branch | Trạng thái | Bước đã đạt | Mốc (hash lớp) | Vòng review | Log mới nhất | Commit | PR |
|---|---|---|---|---|---|---|---|
| SP-21/known_issues_low | ĐÃ MERGE | N RT B GT F FT V R C P | rust=812aca787f79 go=ffa4108470ee fe=ad3a3d4fdd48 | 2/3 ĐẠT | code-reviewer:016, verifier:015 | ef20987 | #65 merged |
| SP-21/mysql_mssql_connect | ĐÃ MERGE | N RT B GT F FT V R C P | - | 3/3 ĐẠT | code-reviewer:019 | 5543b32 | #66 merged |
| SP-21/mongo_redis_connect | ĐANG LÀM | - | - | 0/3 | - | - | - |

## Việc mở
- không có
