## Kết quả sprint-21
- Trạng thái: DONE 2026-12-16 (người dùng báo `sprint-21 DONE`). Version beta `1.1.0-beta.21`.
- Tổng thay đổi qua PR: 12 PR đã merge vào `SP-21/release` (bảng dưới), cộng phần sửa ba lỗi tab SQL làm thẳng trên release (Q94).

### Branch
| Branch | Yêu cầu | Vòng review | Commit merge | PR vào SP-21/release | +/- (file) | Trạng thái |
|---|---|---|---|---|---|---|
| SP-21/known_issues_low | R3 | 2/3 | ef20987 | #65 | +659/-67 (27) | Đạt |
| SP-21/mysql_mssql_connect | R1 | 3/3 | 5543b32 | #66 | +16432/-483 (88) | Đạt |
| SP-21/mongo_redis_connect | R1, R9, R10 | 4 | 2350d56 | #67 | +13209/-1519 (231) | Đạt |
| SP-21/sql_connect_modal | R8 | 1/3 | 053d298 | #68 | +3777/-72 (163) | Đạt |
| SP-21/table_data_commit | R2, R11, R12 | 4 (Q65) | 39a5526 | #69 | +29108/-316 (212) | Đạt |
| SP-21/ci_mem_bench | chore | - | - | #70 | +14/-9 (3) | Đã merge |
| SP-21/query_file_types | R5 | 1/3 | 7d4f6fd | #71 | +266/-50 (19) | Đạt |
| SP-21/mongo_shell_syntax | R7 (mongosh) | 2/3 | eccd587 | #72 | +10397/-144 (53) | Đạt |
| SP-21/sql_editor_hints | R7 | 2/3 | 160cf19 | #73 | +4789/-164 (55) | Đạt |
| SP-21/erd_view | R6 | 6 | 3d6ef55 | #74 | +12281/-224 (171) | Đạt |
| SP-21/sql_mode_docs | R4 | 2/3 | 5d45734a | #75 | +2824/-324 (355) | Đạt |
| SP-21/erd_view_fixes | R6 (sửa thêm) | 2/3 | 7a6bf9f5 | #76 | +111/-18 (7) | Đạt |
| (thẳng trên release) | ba lỗi tab SQL | 1/3 | commit trên `SP-21/release` | - | - | Đạt review |

### Đối chiếu yêu cầu
| Yêu cầu | Trạng thái | Ghi chú |
|---|---|---|
| R1 nối MySQL, MariaDB, SQL Server, MongoDB, Redis | Xong | Redis chỉ chạy lệnh, chưa duyệt key |
| R2 Commit dữ liệu bảng | Xong | Mongo standalone không rollback được, có cảnh báo DBW001 |
| R3 lỗi nhỏ tồn đọng | Xong | |
| R4 tài liệu chế độ SQL 7 ngôn ngữ, PDF, ảnh | Xong | CHANGELOG là nguồn release notes |
| R5 loại file query | Xong | |
| R6 ERD (cửa sổ riêng, tạo khoá ngoại) | Xong | SQLite không tạo được khoá ngoại |
| R7 cú pháp mongosh, gợi ý editor | Xong | |
| R8 modal Connect SQL | Xong | |
| R9 refactor đường request Rust | Xong | trong #67 |
| R10 Mongo Grid/Tree/JSON | Xong | trong #67 |
| R11 chọn ngày giờ trong ô, R12 canh ActionIcon | Xong | trong #69 |
| Ba lỗi tab SQL (2026-12-16) | Xong code | Run chạy vùng chọn; hỏi mật khẩu khi kết nối từ tab; chặn 100 tab |
| Import/Export profile SQL | Chuyển sprint-22 | |

### Kết quả kiểm tra
- Phần sửa ba lỗi tab SQL: vitest 5636/5636 (241 file), C1 98,68–100% ở mọi file đã đổi, tsc và biome sạch; review 001 đạt.
- Playwright trên app thật: `sql_tab_fixes` 3/3, `sql_connect_modal` 8/8, `query_file_types` 2/2, `sql_editor_hints` 9/10. VF-SEH-05 (Redis) fail vì Docker Desktop hỏng chuyển cổng 10035 (host gửi PING bị ECONNRESET), cần chạy lại sau khi khởi động lại Docker.
- Số liệu từng branch: log verifier và code-reviewer trong `sprints/sprint-21/logs/<branch>/`.

### Cần test tay (chưa kiểm)
- Cửa sổ ERD trên app cài: mở phóng to, đưa lên trước, đóng (VF-ERD-11); độ mượt với schema lớn.
- Hộp thoại Open/Save native và kéo thả file thật (VF-QFT-M1..M5); VF-KIL-04, VF-KIL-09; VF-MMC-M1..M4; VF-MRC-M1..M3; VF-TDC-M1.
- DPI 125–150% trên WebView2; bản dịch chưa có người bản ngữ duyệt.
- Workflow release mới (release notes từ CHANGELOG) chưa chạy trên GitHub Actions.

### Vấn đề còn lại
- Đo hiệu năng (sprint-20 R1–R3, 10.000 dòng trên DB thật) vẫn hoãn.
- Low chưa sửa: mongo_shell_syntax C1 (`db.runCommand({})` báo lỗi thiếu dòng/cột), P1 (insertMany 4,4 MB đạt đỉnh 491 MB RAM tạm); erd_view B8, B12; Q10, Q11 của log 030; spec VF-MRC-14..21 chỉ chạy một cỡ.
- Test flaky khi máy tải cao: `rust/tests/mysql.rs` (ngưỡng 2 s), `abandoning_a_big_cursor_makes_the_next_command_fast`, `bench_db_sqlite_measures_every_row_count`, VF-TDC-06.
- Có sẵn: tab S3 không giới hạn 100 trong khi Go từ chối lưu quá 100 (`tabListStore.addTab`).
- Server mạng không cần mật khẩu vẫn mở modal Connect mỗi lần kết nối, giờ cả từ tab SQL (rủi ro #15).
- Ảnh ERD trong hướng dẫn còn minimap cũ (trước #76).
- Cần người dùng cập nhật quy ước: sửa thẳng trên `SP-NN/release` khi hết task (CLAUDE.md luật 2, `process.md`, `git-flow.md`); `git-flow.md` cho `CHANGELOG*.md`; `frontend.md` ngoại lệ px cho padding bù viền.
