# planner — SP-22/mongo_documents — F16 (UI-16) — vòng 2 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/097-planner.md, 099-investigator.md
- Tiếp tục từ: logs/mongo_documents/097-planner.md

## Cần xử lý
- orchestrator: giao lần lượt react-tester (test F16, đỏ) → react-frontend (F16) → e2e-writer (VF-MGD-18) → verifier (VF-MGD-01 tới 18) → review phần đổi sau log 096 → người dùng kiểm tay UI-14, UI-15, UI-16.
- VF-MGD-16 và VF-MGD-09: spec đã sửa ở log 102 nhưng chưa chạy lại.

## Kết quả
- Thêm F16, RG-F16-01, VF-MGD-18, mục kiểm tay UI-16. Test cũ được phép sửa cho F16: không có.
- Q43 (xét ở cỡ Vừa) đưa vào `docs/conventions/frontend-ui.md:21` ở F16 bước 7, nguyên văn câu thay thế nằm trong plan.
- F14, F15, test, RG của chúng và Q35–Q40 chuyển sang `plan/history.md` (bản rút gọn, không nguyên văn).
- `plan.md` §8: sửa số dòng dẫn tới `frontend-ui.md` (20, 24, 25, 27).
- Kích thước: `plan.md` 11.356 byte, `plan/mongo_documents.md` 23.189 byte, `plan/history.md` 30.964 byte. Grep chữ cấm: không có kết quả.
- Không chạy test, build hay verify.
