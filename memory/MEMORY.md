# S3Browser — Memory

> Nạp vào mọi session và subagent (import trong `CLAUDE.md`), nên **chỉ giữ trạng thái hiện tại**: tối đa 30 dòng, khoảng 3 KB. Lịch sử sprint nằm ở `sprints/sprint-NN/report.md`. Chỉ `orchestrator` ghi (xem `CLAUDE.md` mục 7). Không ghi secret, endpoint thật, đường dẫn máy cá nhân. Mâu thuẫn với code hoặc `CLAUDE.md` thì code và `CLAUDE.md` đúng.

## 1. Trạng thái hiện tại (cập nhật 2026-12-09)

- **Sprint-21** (nối 5 DB mạng, Commit dữ liệu bảng, connect modal SQL, loại file query, cú pháp mongosh, gợi ý editor, ERD, tài liệu SQL): **đang làm B4**, 9 branch tuần tự (`sprints/sprint-21/plan.md` mục 5), branch sau chỉ tách khi PR branch trước đã merge (Q2). Trạng thái chi tiết: `sprints/sprint-21/logs/checkpoint.md`.
  - Xong: #1 (PR #65), #2 (PR #66) đã merge; #3 `mongo_redis_connect` (N4, N13 refactor Rust, B3, F5-F7) PR #67; R10 (Mongo Grid/Tree/JSON kiểu Navicat, N15 canonical EJSON) trong #67; #67 đã merge (2350d56, 2026-12-09).
  - Cũng đã merge: 3b `sql_connect_modal` (#68), 4 `table_data_commit` (#69, gồm N14 WAL), 5 `query_file_types` (#71), chore mem-bench (#70).
  - Đang làm: 6 `mongo_shell_syntax` (đã tách 2026-12-10, kèm Q47: Mongo -7 thành Int64 ở command.rs, tab SQL). Sau đó `sql_editor_hints`, `erd_view`, `sql_mode_docs`.
  - Chuyển sang sprint-22: Import profile (FileUp) ở `SqlHeaderButtonGroup`, Export trong menu chuột phải profile SQL.
- Từ 2026-12-09: planner được chia task trong một branch thành nhóm song song (không chung file, không phụ thuộc kết quả), mỗi agent code kèm tester (`process.md`, planner bước 13b).
- Từ 2026-12-07: mọi branch có kịch bản verify Playwright (`sprints/sprint-NN/verify/<slug>/`, `docs/conventions/testing.md` mục Verify Playwright). Sprint-21 đang viết bù cho #1, #2.
- **Release**: stable mới nhất `1.0.1` (`master`); beta mới nhất `1.1.0-beta.20` (sprint-20 DONE một phần, chờ người dùng merge PR docs rồi PR `SP-20/release` → `staging`). Chỉ build Windows.
- **Hoãn**: đo hiệu năng sprint-20 (R1 đo lại, R2, R3) — đo một lần khi chức năng SQL hoàn thiện (`sprints/sprint-20/measurements.md`).

## 2. Chưa test tay (gặp lỗi thì mở sprint sửa)

- Sprint-20 R5: hộp thoại Open/Save native, kéo thả thật, NSIS/portable có `s3b_file.dll`, bản dịch ở 3 cỡ (`sprints/sprint-20/report.md`).
- Sprint-19: TC-R1-33/34 (bản dịch, WebView2 DPI 125–150%); Go `-race` của #46 (`sprints/sprint-19/report.md`).
- Sprint-18: nút X tab, viền focus SQL editor, hàng upload, `HistoryModal` ở 3 cỡ; test case R8 trong `testcases.md` lệch code (`sprints/sprint-18/report.md`).
- Sprint-13/16: bucket khác region, Object Lock/versioning khi xoá, tạo bucket public AWS, lưu đè ở hộp thoại lưu native, PBKDF2 600.000 vòng trên máy yếu (`sprints/sprint-13/report.md`, `sprints/sprint-16/report.md`).
- Sprint-21: Select loại DB ở 3 cỡ; profile mạng không cần mật khẩu có mở modal mỗi lần Connect không (rủi ro R8).
- Bản dịch vi/ja/zh-CN/zh-TW/ru/de từ sprint-16 chưa có người bản ngữ duyệt.

## 3. File memory khác (không tự nạp, grep theo tag khi cần)

- `memory/decisions.md`: quyết định kèm lý do (`[quy trình]`, `[sprint-NN]`, `[frontend]`, `[sql]`, `[docs]`...).
- `memory/pitfalls.md`: lỗi và bẫy (`[frontend]`, `[test]`, `[rust]`, `[git]`, `[wails]`, `[sprint-NN]`...).
