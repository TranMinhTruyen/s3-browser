## Kết quả sprint-20
- Trạng thái: DONE 2026-12-02 (người dùng báo `sprint-20 DONE`), hoàn thành một phần: R4 và R5 xong; R1 mới có công cụ đo và số đo nền; R2, R3 chưa làm. Version beta `1.1.0-beta.20` (CHANGELOG 7 bản, gộp cả mục Unreleased của `21d683a` từ sprint-19).
- Quyết định của người dùng: hoãn mọi phép đo hiệu năng (`sprints/sprint-20/measurements.md`) vì còn nhiều chức năng chưa làm xong; khi hoàn thiện các chức năng sẽ đo toàn bộ một lần. Vì vậy chưa đo lại sau #54/#55; R2, R3 không làm ở sprint này.
- Tổng thay đổi qua PR: #54 +527/-113 (11 file), #55 +456/-92 (5), #56 +666/-87 (7), #57 +130/-2 (7), #58 +4495/-878 (76), #59 +1843/-155 (22), #60 +3523/-68 (55), #61 +808/-32 (25). Ngoài PR, người dùng commit thẳng vào `SP-20/release`: E2E + quality CI + test-env (`157f620`), seed dữ liệu, cập nhật dependency, agent/skill, sửa khoảng cách cây profile, workspace/tab SQL (`9246d42`, `d8508f1`), sửa CI `ea2736d`.

### PR vào SP-20/release (đã merge hết)
| PR | Nội dung | Yêu cầu | Ghi chú |
|---|---|---|---|
| #54, #56 | công cụ đo RAM (mem-bench), cổng CDP devtools, control run, fetch-all | R1 | số đo nền đo trên `eae30fe`, chưa đo lại (hoãn) |
| #55 | logger: bỏ log args/result của binding (lộ secret, tốn RAM) | R4 log (plan mục 1) | |
| #57 | Rust: không mất cancel giữa set flag và check running | sửa lỗi | |
| #58 | PostgreSQL thật, cây mọi database kiểu Navicat, cờ done chính xác, sửa race `tabConnOf` | R4 (plan mục 9) | |
| #59 | `s3b_file.dll` (chardetng + encoding_rs), crate FFI dùng chung | R5 (plan mục 11) | review 2/3 ĐẠT, T1 low chưa sửa |
| #60 | Open/Save/Save as, kéo thả, tab file, hỏi lưu khi đóng | R5 | review 2/3 ĐẠT |
| #61 | lưu theo encoding, nhớ encoding mỗi file | R5 | |
| `ea2736d` (không PR) | CI quality: build `golangci-lint`/`wails3` cho host rồi chạy với `GOOS=windows` | CI | trước đó job `go` và `frontend` luôn fail "exec format error" |

### Đối chiếu yêu cầu
| Yêu cầu | Trạng thái | Ghi chú |
|---|---|---|
| R1 công cụ đo RAM + số đo nền | Một phần | Có công cụ và số nền; chưa đo lại sau #54/#55; chưa có số A5:SQL Mk-2/Navicat. Hoãn |
| R2 tối ưu theo số đo | Chưa làm | Hoãn |
| R3 giảm RAM idle | Chưa làm | Hoãn |
| R4 PostgreSQL thật + cây Navicat (và bỏ log secret) | Xong | #55, #58 |
| R5 nhập/xuất `.sql` | Xong | #59–#61 |
| R6 tách `s3b_db.dll` theo driver | Bỏ | xem `memory/decisions.md` |

### Kết quả kiểm tra
- R5: verifier không còn FAIL (`logs/sql_file_native/008`, `logs/sql_file_io/009`), code-reviewer vòng 2 ĐẠT (`009`, `010`).
- Chưa chạy verifier trên toàn `SP-20/release` sau khi gộp. Log của #54–#58 và #61 không nằm trong `logs/` của sprint.
- CI `quality` chạy được từ `ea2736d`; xem kết quả ở PR promote.

### Vấn đề còn lại
- Hoãn đo hiệu năng (R1 đo lại, R2, R3): đo toàn bộ một lần khi hoàn thiện chức năng.
- R5: T1 low của `sql_file_native`; test tay hộp thoại native, kéo thả thật, NSIS/portable có `s3b_file.dll`, bản dịch 7 ngôn ngữ ở 3 cỡ giao diện.
- MySQL, MariaDB, SQL Server, MongoDB, Redis chưa nối Go/FE; Commit dữ liệu bảng còn khoá; tài liệu chế độ SQL: chuyển sang sprint-21.
- `.claude/settings.json` có thay đổi cục bộ chưa commit (comment 2 dòng deny `Edit(/.claude/**)`, `Edit(/CLAUDE.md)`); không đưa vào sprint_docs, nên khôi phục như #49.
