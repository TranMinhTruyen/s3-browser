# Checkpoint sprint-22
- Cập nhật: 2026-12-18 19:18
- Giai đoạn: B4
- Branch đang làm: SP-22/design_base
- Bước hiện tại: e2e-writer 043 đã mở cây DB qua nút `tree.expand` trong thẻ profile; Biome/oxlint PASS.
- Bước tiếp theo: chạy verifier 044 với thao tác mở cây DB đã thêm.
- Cấu hình: E2E_S3_* đã lưu ở Windows User và Process từ MinIO test local; profile MFA cho VF-DSB-08 chưa có.

## Quyết định đã chốt
- Người dùng yêu cầu triển khai sprint-22 với đủ R1–R15 (2026-12-17); duyệt plan: có (2026-12-17), phạm vi 9 branch
- Session chính đóng vai điều phối (không chạy qua `claude --agent orchestrator`)
- Q1=A (thanh tiêu đề đen), Q2=A (vạch màu profile), Q3=A (chờ merge từng PR), Q4=A (nhớ không mật khẩu sau lần đầu)
- Q5=A, Q6=A, Q7=A, Q8=A, Q9=A, Q10=A, Q11=A, Q12=C (cả Builder và gõ WHERE/ORDER BY, khác đề xuất), Q13=A, Q14=A, Q15=A
- Chuyển sang sprint-23: data_filter_sort (R12), db_objects (R10, R11), app_update (R14, R15)
- Người dùng chốt qua poll 2026-12-17: test Postgres chập chờn sửa luôn trong cleanup_stable_tests (chỉ code test, task N3); lỗi mất yêu cầu huỷ Postgres sửa trong sprint-22, thêm vào branch user_bugs
- Q16=A (huỷ Postgres không gửi được: lệnh kế báo lỗi, giữ kết nối) — áp dụng ở user_bugs/N1
- Người dùng (2026-12-17): xong cleanup_stable_tests thì làm các task design trước để đồng bộ UI sớm nhất (design_base, design_workspaces ngay sau; không chen branch khác vào giữa)
- Điều phối quyết: sqlFormat.test.ts nạp trước bằng import tĩnh ở đầu file thay cho beforeAll (review T2; beforeAll bị chặn bởi hookTimeout 10 s)
- Người dùng chốt qua poll 2026-12-17: CLAUDE.md commit nguyên trạng trong PR cleanup_stable_tests; cho phép session chính dán frontend-md-thay-the.md vào docs/conventions/frontend.md (chỉ lần này), đã dán
- Git: người dùng cho phép tự tạo SP-22/release, commit, push, tạo PR từng branch sau khi đạt; người dùng tự merge, PR trước merge xong mới làm branch sau

## Branch
| Branch | Trạng thái | Bước đã đạt | Mốc (hash lớp) | Vòng review | Log mới nhất | Commit | PR |
|---|---|---|---|---|---|---|---|
| SP-22/cleanup_stable_tests | XONG (đã merge) | 5a–13 | rust=43277ea3e1f2 go=636b2c3a6b9e fe=8cfe5d1b9676 | 1/3 | logs/cleanup_stable_tests/015-code-reviewer.md | 1cb228ad, e402b10f | #78 |
| SP-22/design_base | ĐANG VERIFY (ủy quyền liên tục) | s3b-check + E2E build PASS; VF-DSB-01/03/04 PASS; VF-DSB-05 FAIL ở bước 2: DB profile connected nhưng cây còn đóng nên `demo` không hiện; VF-DSB-06 chưa chạy; ảnh lỗi không lưu vì có thông tin kết nối; 02/07 MANUAL; 08 BLOCKED MFA | fe=699efefb1ba8 | review 0/3; verifier 17 lượt, tiếp tục đến đạt | logs/design_base/043-e2e-writer.md; đang gọi 044-verifier.md | - | - |
| SP-22/design_workspaces | CHƯA LÀM | - | - | 0/3 | - | - | - |
| SP-22/user_bugs | CHƯA LÀM | - | - | 0/3 | - | - | - |
| SP-22/sql_profile_transfer | CHƯA LÀM | - | - | 0/3 | - | - | - |
| SP-22/sql_editor_tools | CHƯA LÀM | - | - | 0/3 | - | - | - |
| SP-22/mongo_documents | CHƯA LÀM | - | - | 0/3 | - | - | - |
| SP-22/layout_audit | CHƯA LÀM | - | - | 0/3 | - | - | - |
| SP-22/user_docs | CHƯA LÀM | - | - | 0/3 | - | - | - |

## Việc mở
- user_docs/F3 cần hỏi version beta trước khi viết CHANGELOG
- Tạo requirement sprint-23 từ R10, R11, R12, R14, R15 và 3 file plan đã viết
- sqlFormat.test.ts ("formats the whole document when nothing is selected") fail 1/10 lần dưới tải (7,4 s > 5 s, nghi import động sql-formatter): giao react-tester sửa ở lượt chạy lại toàn bộ test FE, không tăng timeout
- postgres::cancel_in_a_script_stops_the_whole_request fail 1 lần ở postgres.rs:819 (lệnh SAU khi huỷ > 5 s) khi chạy cả workspace: chưa rõ do máy chậm hay do mất lệnh huỷ (lỗi driver thật). Đã hỏi rust-tester số đo; sau B1 chạy lặp để xác định, KHÔNG nới ngưỡng trước khi biết nguyên nhân
- (tiếp) rust-tester đính chính: mất số đo, cả binary postgres chạy 30,41 s ≈ pg_sleep(30) nên nghi MẤT LỆNH HUỶ (lỗi driver). Nghi ngờ: CancelTarget::send bỏ qua lỗi nối (rust/src/drivers/postgres/mod.rs), hoặc huỷ tới server giữa Parse và Execute. Session chính đang chạy lặp 40 lần bản copy ở scratchpad/pgcancel/summary.txt. Sửa driver nằm ngoài plan branch này ("không đổi code driver Rust"): phải qua investigator/planner
- (kết quả tái hiện, 26 lần đầu: 2 fail) lần 15: 5 test fail CÙNG LÚC, gồm cả test chỉ mở kết nối localhost (2,25 s, không huỷ gì) -> mở kết nối mới tới Docker bị nghẽn vài giây; "lệnh sau huỷ" 5,295 s ≈ CANCEL_TIMEOUT 5 s. Giả thuyết race Parse/Execute KHÔNG có bằng chứng. Điểm yếu có thật trong code: yêu cầu huỷ cần kết nối mới, quá 5 s hoặc lỗi nối thì bị bỏ im lặng, lệnh kế chờ câu cũ chạy hết; khớp với lần 30,41 s nhưng chưa tái hiện được lần ~30 s. Lần 8: peek 3,77 s > ngưỡng 2 s (cùng kiểu R5 của mysql.rs). Chờ đủ 40 lần rồi hỏi người dùng: sửa test/driver ở branch nào
- Chưa soát ngưỡng thời gian: wait_until_active (rust/tests/pg_common/mod.rs, 10 s) và rust/tests/postgres_{cancel_race,commit,binary_vs_text,tls}.rs; chưa thấy fail. Cân nhắc khi làm user_bugs/N1
- Review ghi nhận ngoài phạm vi: postgres_tls.rs, postgres_cancel_race.rs, postgres_schema.rs, và test khác trong mysql.rs, mssql.rs còn mốc cứng 2–10 s (danh sách dòng ở log 010)
- Cho user_bugs/N1: bỏ cursor của câu đọc bọc ngoặc `(select ...)` thì driver Postgres không gửi huỷ mà đọc bỏ hết, lệnh kế treo tới khi câu xong (đo 632 s với 500 triệu dòng, log 013). Hỏi planner khi bắt đầu branch đó
- Quyết định người dùng cần: có cho phép vòng verifier thứ tư cho design_base không; nếu tiếp tục, cấu hình local `E2E_S3_*` hoặc chấp nhận VF-DSB-05/06 BLOCKED và thiếu MFA cho VF-DSB-08
