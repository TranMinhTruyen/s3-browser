# S3Browser — Memory

> Nạp vào mọi session và subagent (import trong `CLAUDE.md`), nên **chỉ giữ trạng thái hiện tại**: tối đa 30 dòng, khoảng 3 KB. Lịch sử sprint nằm ở `sprints/sprint-NN/report.md`. Chỉ `orchestrator` ghi (xem `CLAUDE.md` mục 7). Không ghi secret, endpoint thật, đường dẫn máy cá nhân. Mâu thuẫn với code hoặc `CLAUDE.md` thì code và `CLAUDE.md` đúng.

## 1. Trạng thái hiện tại (cập nhật 2026-12-28)

- **Sprint-22** (design mới, profile SQL import/export, lỗi người dùng, huỷ lệnh DB, tài liệu): **DONE** 2026-12-28, beta `1.1.0-beta.22`; PR #78–#87 đã merge vào `SP-22/release` (`sprints/sprint-22/report.md`).
  - PR `sprint_docs` (#88) và `SP-22/release` → `staging` (#89) đã merge 2026-12-28.
  - Sprint-23: plan đã duyệt 2026-12-28, đang làm (R1 bản thử ERD GPUI, R10–R12, R14, R15), trạng thái ở `sprints/sprint-23/logs/checkpoint.md`.
  - Kiểm tay: VF-DSB-02/07, VF-SPT-04, VF-DOC-02, UI-14/15/16.
- Planner được chia task trong một branch thành nhóm song song (`process.md`, planner bước 13b); mọi branch có kịch bản verify Playwright (`docs/conventions/testing.md`).
- **Release**: stable mới nhất `1.0.1` (`master`); beta mới nhất `1.1.0-beta.21`. Chỉ build Windows.
- **Hoãn**: đo hiệu năng sprint-20 (R1 đo lại, R2, R3), đo một lần khi chức năng SQL hoàn thiện (`sprints/sprint-20/measurements.md`).

## 2. Chưa test tay (gặp lỗi thì mở sprint sửa)

- Sprint-20 R5: hộp thoại Open/Save native, kéo thả thật, NSIS/portable có `s3b_file.dll`, bản dịch ở 3 cỡ (`sprints/sprint-20/report.md`).
- Sprint-19: TC-R1-33/34 (bản dịch, WebView2 DPI 125–150%); Go `-race` của #46 (`sprints/sprint-19/report.md`).
- Sprint-18: nút X tab, viền focus SQL editor, hàng upload, `HistoryModal` ở 3 cỡ; test case R8 trong `testcases.md` lệch code (`sprints/sprint-18/report.md`).
- Sprint-13/16: bucket khác region, Object Lock/versioning khi xoá, tạo bucket public AWS, lưu đè ở hộp thoại lưu native, PBKDF2 600.000 vòng trên máy yếu (`sprints/sprint-13/report.md`, `sprints/sprint-16/report.md`).
- Sprint-21: cửa sổ ERD trên app cài, hộp thoại Open/Save native và kéo thả file query, DPI 125–150%; server không cần mật khẩu vẫn mở modal mỗi lần kết nối (danh sách trong `sprints/sprint-21/report.md`).
- Bản dịch vi/ja/zh-CN/zh-TW/ru/de từ sprint-16 chưa có người bản ngữ duyệt.

## 3. File memory khác (không tự nạp, grep theo tag khi cần)

- `memory/decisions.md`: quyết định kèm lý do (`[quy trình]`, `[sprint-NN]`, `[frontend]`, `[sql]`, `[docs]`...).
- `memory/pitfalls.md`: lỗi và bẫy (`[frontend]`, `[test]`, `[rust]`, `[git]`, `[wails]`, `[sprint-NN]`...).
