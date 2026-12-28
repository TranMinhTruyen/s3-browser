# 005 planner — design_workspaces (trả lời Q17)
- Trạng thái: SẴN SÀNG
- Đầu vào: câu trả lời Q17 = A "WebView2, dự phòng Chromium" cho log 004-planner.md

## Đã cập nhật
- `plan/design_workspaces.md` dòng đầu: Q17=A.
- F4, mục Hiệu năng:
  - Môi trường: exe portable WebView2 qua fixture desktop (`desktop.fixtures.ts:3-5,43-58`, `playwright.desktop.config.ts`). Fixture không chạy được → đo cả hai bản trên Chromium web (`playwright.config.ts` + `server.mjs`), ghi lỗi fixture và "số đo Chromium, không phải WebView2". Trước và sau luôn cùng môi trường.
  - Bản "trước": `git archive ef5dfa70 | tar -x` ra thư mục tạm ngoài repo, build ở đó như bản sau, dùng lại `s3b_db.dll` (branch không đổi `rust/`). Cấm `checkout`, `switch`, `stash`, `worktree`.
- Checklist verifier: bảng đo có cột môi trường, 3 lần trước/sau, trung vị FPS và khung dài nhất, kết luận ngưỡng; không đo được ở cả hai môi trường → BLOCKED.
- `plan.md`: trạng thái SẴN SÀNG, Q17 cột "Trả lời" = A, mục 2 không còn câu mở.
- `plan/history.md`: thêm một dòng.
- Kích thước: `plan.md` 10850 B, `plan/design_workspaces.md` 17793 B (dưới trần).

## Agent cần giao lại
- Như log 004: react-tester (15 case cũ, RG-F3-03), react-frontend (F3 bước 6), verifier (đo F4 theo môi trường trên).

SẴN SÀNG
