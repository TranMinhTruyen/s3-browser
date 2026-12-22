# 030 planner — design_workspaces (F6 dải Splitter, sửa VF-DSW-04/05)

Đầu vào: 028-planner (CẦN ĐIỀU TRA), 029-investigator, 027-verifier; người dùng chọn "làm rõ dải trong branch này" (ghi thành Q18=A) và "sửa spec lần 7".

## Kết luận
SẴN SÀNG.

## Đã đổi
- `plan/design_workspaces.md`: thêm F6 (`SqlWorkspace.tsx:78`, `S3Workspace.tsx:8` thêm `lineSize={1} withHandle={false} handleColor="var(--ds-hairline)"` như `ErdWorkspace.tsx:56-58`); dòng bảng tác động, quyết định, case F6 bước 1–2, RG-F6-01, checklist verifier/review, tiêu chí branch; F5 bước 5 trỏ F6.
- Verify Playwright: VF-DSW-04 (B1 chọn vùng ≥ 2 ô; Q2 đo dải editor/kết quả `SqlTabDetail` ở tab query tạo bằng "Add tab"); VF-DSW-05 (so tên field trong vùng dữ liệu Tree/JSON, ô dữ liệu Grid); thêm VF-DSW-07 (dải sidebar SQL, S3: 1px hairline, không thumb, kéo được, 2 theme). Hai điểm chưa rõ của 029 giao e2e-writer tự xác minh.
- `plan.md`: Q18, bảng branch F1–F6 / RG-F6-01. `plan/history.md`: một dòng.

## Quyết định
- Không tô `--ds-accent` khi rê/kéo: ERD không có; thêm riêng hai workspace làm ba workspace lệch nhau, sửa ERD ngoài phạm vi Q18.
- `SqlTabDetail` giữ nguyên (không thuộc Q18), chỉ đo ở VF-DSW-04.
- Vùng nắm còn 1px như ERD (rủi ro thấp, con trỏ resize vẫn báo).

## Giao lại
react-tester (case F6, RG-F6-01) → react-frontend F6 → e2e-writer (VF-DSW-04, 05, 07) → verifier → code-reviewer-recheck (hunk F6).
