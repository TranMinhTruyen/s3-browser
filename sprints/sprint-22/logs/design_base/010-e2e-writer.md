# e2e-writer — SP-22/design_base — VF-DSB-01..08 — vòng 1 — 2026-12-18
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: `sprints/sprint-22/logs/design_base/009-e2e-writer.md`

## Cần xử lý
- VF-DSB-02 — verifier — manual vì runner server mode không bắt được cửa sổ Wails native; mở `View ERD` từ profile DB, đặt cạnh cửa sổ chính và chụp hai cửa sổ trong cùng khung.
- VF-DSB-07 — verifier — manual vì cần hộp thoại OS, thả nhóm file thật và cửa sổ ERD native; chấm riêng `ImportPasswordModal`, `UploadLimitModal`, `CreateForeignKeyModal`.
- VF-DSB-08 — verifier — manual; test-env chưa có fixture AssumeRole MFA sắp hết hạn. Nếu môi trường không cấp được profile đúng điều kiện, ghi `BLOCKED` kèm lý do theo plan.

## Kết quả
- Tạo `sprints/sprint-22/verify/design_base/scenario.md` cho VF-DSB-01..08; VF-DSB-05 liệt kê đủ 15 modal và route UI, VF-DSB-07/08 có checklist manual riêng.
- Tạo `sprints/sprint-22/verify/design_base/verify.spec.mts` với 5 test `auto-ui` cho VF-DSB-01, 03, 04, 05, 06; không tạo test Playwright cho ba case manual.
- VF-DSB-05 dừng trước hộp thoại file native ở `ExportProfileModal` và `UploadPickerModal`; dữ liệu S3/DB lấy từ test-env, case tự skip khi thiếu biến S3 hoặc DB MySQL không sẵn sàng.
- Lệnh `bunx biome check sprints/sprint-22/verify/design_base/verify.spec.mts`: thoát 0, sạch.
- Lệnh `bunx oxlint sprints/sprint-22/verify/design_base/verify.spec.mts`: thoát 0, sạch.
- Không chạy Playwright theo yêu cầu. Chưa có kết quả thực thi hay ảnh bằng chứng.
