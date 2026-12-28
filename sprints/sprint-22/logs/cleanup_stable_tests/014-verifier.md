# 014 verifier: cleanup_stable_tests, sau vòng sửa 1 (2026-12-17)

Kết luận: ĐẠT, còn lưu ý về số liệu dưới tải của FE và Rust DB (dưới).

## s3b-check verify --require-db (405 s, không tải): ĐẠT
Mọi dòng PASS (rust, fe); Go, i18n, coverage BỎ QUA vì không có file thuộc lớp đó. vitest 241 file / 5636 test, cargo test PASS (238 s).

## Playwright (không retries)
- Bản server: không build lại. Ngoài `sprints/` và các file test, working tree không có file code app nào đổi (cùng danh sách `git status` với lần 009), `find` file nguồn Go/FE mới hơn `build/bin/S3Browser-server.exe` ra 0.
- Không tải: VF-CST-01, 02, 03 đều passed (3 passed, 30,9 s).
- VF-CST-02 dưới tải: 20 tiến trình node (pid ghi trong scratchpad `pids2.txt`), `-g VF-CST-02 --repeat-each=10`: 10 passed, 0 failed, 0 skipped (5,3 phút). Đã taskkill 20 pid theo từng pid, tasklist còn 0.
- VF-CST-03 không chạy lại dưới tải (spec không đổi; vòng 009 đã 10/10).

## Đối chiếu "10 lần dưới tải" (log 012, 013)
- sqlFormat (bản cuối, import tĩnh), ConnectModal.auth: 10/10 dưới 20 tiến trình (012, đợt 2; ConnectModal.auth lâu nhất 2823 ms, giới hạn 5 s). WarningIcon, ExportProfileModal: 10/10 (012, đợt 1). Lưu ý: đợt 1 đo `sqlFormat` bản `beforeAll` cũ, bản cuối đo ở đợt 2; WarningIcon/ExportProfileModal không đổi giữa hai đợt.
- postgres cả binary: 10/10 dưới tải sau T1-T3 (013, T1 lâu nhất 10,6 s, 63 passed). mysql 146 passed, mssql 75 passed chỉ chạy không tải ở 013. Số liệu 10/10 dưới tải của mysql `cancel_while_peeking` và mssql `abandoning_a_big_cursor` là của log 003; 013 chỉ ngắt dòng mysql.rs và thêm câu doc comment mssql.rs.
- Không có bằng chứng mutation T1 do tôi chạy lại (chỉ đọc log 013).

## Ngoài ý muốn
`git status --short` trước và sau giống hệt. Tôi xoá và sinh lại `sprints/.../out/**` (output Playwright).
