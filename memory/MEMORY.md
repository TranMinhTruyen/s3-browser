# S3Browser — Memory

> Bộ nhớ giữa các session, được import vào `CLAUDE.md` nên mọi session và subagent đều đọc, nên chỉ giữ trạng thái hiện tại. Chỉ `orchestrator` ghi, ở B5 của mỗi sprint (xem `CLAUDE.md` mục 7). Tối đa 60 dòng. Không ghi secret, endpoint thật, đường dẫn máy cá nhân. Khi mâu thuẫn với code hoặc `CLAUDE.md` thì code và `CLAUDE.md` đúng.

## 1. Trạng thái hiện tại

- Cập nhật: 2026-11-23.
- Sprint-20 (việc chuyển từ sprint-19: nối Go/FE 6 DB mạng, Commit dữ liệu bảng, known issues low, tài liệu chế độ SQL): **đã tạo** `sprints/sprint-20/requirement.md`, chưa lập plan; chạy `claude --agent orchestrator` → `làm sprint-20`. Nên merge PR `SP-19/release` → `staging` (bổ sung 21d683a) trước khi tạo `SP-20/release`.
- Sau khi sprint-19 promote (#52), `21d683a` vào thẳng `SP-19/release` (người dùng cho commit không PR): tab Data sửa tại chỗ (Commit còn khoá), Fit columns, Copy, Fetch all (`FetchRowsInput.All`), Loaded rows, Refresh. PR release → staging giữ version `1.1.0-beta.19` (tag có rồi nên workflow bỏ qua); ra cùng beta của sprint-20; CHANGELOG ở mục Unreleased.
- Sprint-19 (SQL: backend SQLite R2, driver Rust 6 DB R3, cây object + TableStructure R1): **DONE** 2026-11-22, đã lên `staging` (#51, #52, tag `v1.1.0-beta.19`). R2 #43 (merge 2026-11-18); R3 vào `SP-19/release` không qua PR (dc5d07e) rồi sửa review ở #44; R1 + B7 + C1 ở #45; sửa race `CloseDbTab` + `SqlResultPanel` display-none ở #46; #47 (2 test sửa sau Docker + unit test B4 MySQL); #48 (unit test Rust chuyển sang `rust/tests/unit/` nối bằng `#[path]`); #49 (khôi phục deny rules `.claude/settings.json`); #50 (người dùng tự sửa `CLAUDE.md`, `.claude/agents/rust-tester.md`). Tất cả đã merge vào `SP-19/release` (đỉnh `6616668`). Test DB thật Docker: 1491 pass / 0 fail / 5 ignored, không SKIP; P4 và B2 đã xác minh. QA R1 (qa-tester, người dùng yêu cầu): 34 case PASS 32 / MANUAL 2, Excel đã sinh; banner Wails server mode lọc ở harness. Version `1.1.0-beta.19`; PR `SP-19/sprint_docs` (report, memory, plan, testcases, evidence, CHANGELOG 7 bản, version) vào release và PR `SP-19/release` → `staging` chờ người dùng merge (docs trước, promote sau). Chưa xác minh: Go `-race` của #46; WebView2/DPI 125–150% và bản dịch (TC-R1-33/34, người dùng test tay); NSIS/portable, hộp thoại chọn file native. Còn dở mức low: Q6, Q8 (R2); P5, T3, T4, C2 (R3); P1, B3, B4 (R1); B2 (#46).
- Chế độ SQL: SQLite chạy qua backend thật (Connect, Execute, cây object, tab TableStructure); PostgreSQL profile lưu DB app nhưng Connect/cây/dữ liệu vẫn mock. Driver Rust cho MySQL, MariaDB, PostgreSQL, SQL Server, MongoDB, Redis đã có nhưng chưa nối Go/FE (việc sprint sau: plan 10.13).
- Sprint-18 (chế độ SQL chỉ UI: chuyển S3/SQL, profile DB mock trong RAM, tab SQL với editor, Ctrl+Q/F/E, R8 Find/Replace, R10 cỡ giao diện): **DONE** 2026-11-16; PR #36–#40 đã merge vào `SP-18/release` (đỉnh `d90cb6c`). PR `SP-18/sprint_docs` (report, memory, CHANGELOG `[1.1.0-beta.18]` 7 bản, version `1.1.0-beta.18`) vào release và PR `SP-18/release` → `staging` chờ người dùng merge (docs trước, promote sau).
- Sprint-17 (dọn issue low, KiB/MiB/GiB): **DONE** 2026-11-10, đã lên `staging` và `master` (`1.0.1`, #35).
- Chế độ SQL chưa có tài liệu README/user guide.
- Sprint-16 (export/import profile, công tắc cập nhật có hiệu lực ngay): **DONE** 2026-11-09, đã lên `staging`; bản `1.0.0` đã lên `master` (#23). Bản dịch vi/ja/zh-CN/zh-TW/ru/de của sprint-16 và 17 chưa có người bản ngữ duyệt.
- Sprint-15 (tài liệu v0.1: README, user guide + PDF, ARCHITECTURE, CHANGELOG 0.1.0, `shots.mjs` chụp ảnh có ghi chú): **DONE** 2026-11-09, đã lên `staging` (`5570c4d`).
- Sprint-14 (badge policy type, `CloseButton` dùng chung, auto-update từ GitHub Releases): **DONE** 2026-11-06, đã lên `staging`; #8 đưa sprint-12/13/14 R1-R3 lên `master`. Không có `report.md`.
- Release: stable mới nhất `1.0.1`; `SP-19/sprint_docs` đổi `build/config.yml` thành `1.1.0-beta.19`. Chỉ build Windows (bỏ macOS/Linux/iOS ở `cedf08a`); có workflow `release.yml` và `pre-release.yml` (pre-release từ `staging`).
- Sprint-13 DONE 2026-11-05 (PR #6); sprint-12 DONE 2026-11-04.
- Repo đã tách khỏi monorepo ngày 2026-11-03 (`TranMinhTruyen/s3-browser`); từ sprint-15 dùng luồng `SP-NN/release` (`memory/decisions.md`).
- 2026-11-06: thêm agent `go-tester` và quy tắc test hồi quy (xem `CLAUDE.md` mục 4 và `docs/conventions/testing.md`).
- Chưa test tay: lưu đè file ở hộp thoại lưu native của Windows, `AddFilter`/`AttachToWindow` của `SaveFile()` (docs Wails 403), tốc độ 600.000 vòng PBKDF2 trên máy yếu; các mục test tay của sprint-13 (bucket khác region, Object Lock/versioning khi xoá, xoá file/folder sau khi sửa `batchDeleter`, tạo bucket public trên AWS) chưa ghi nhận kết quả; gặp lỗi thì mở sprint sửa. Sprint-18: nút X tab, viền focus SQL editor, hàng upload, hàng đầu `HistoryModal` ở 3 cỡ; checklist badge F14; test case R8 trong `testcases.md` lệch code, cần `qa-tester` cập nhật.
- Việc tiếp theo: người dùng merge PR `SP-19/release` → `staging` (bổ sung 21d683a), test tay TC-R1-33/34 (bản dịch, hộp thoại chọn file native, WebView2, DPI 125/150%); rồi làm sprint-20. Sprint-18 đã DONE và lên `staging` (`1.1.0-beta.18`, #42).

## 2. File memory khác (không tự nạp, đọc khi cần)

- `memory/decisions.md`: quyết định đã chốt kèm lý do (grep theo tag `[quy trình]`, `[sprint-NN]`, `[frontend]`, `[sql]`, `[docs]`...).
- `memory/pitfalls.md`: lỗi và bẫy đã gặp (grep theo tag `[frontend]`, `[test]`, `[rust]`, `[git]`, `[wails]`, `[sprint-NN]`...).
