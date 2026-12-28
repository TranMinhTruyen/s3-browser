# verifier — SP-22/mongo_documents — chạy lại phần S3 BLOCKED của VF-MGD-09, 11, 12, 18 — vòng 12 — 2026-12-25
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/114-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
- Người dùng: `<repo>/test-env/.env.e2e` vẫn không có (tool đọc đúng đường dẫn này, `tools/s3b-check/src/e2e.rs:53`). `ls -A test-env` và tìm theo tên trong repo (bỏ `node_modules`, `target`, `.git`) không thấy `.env.e2e` hay tên gần giống; file `*.env*` duy nhất là `test-env/db/db.env`. `git worktree list` chỉ có một worktree. Không đọc nội dung file env nào. Trong PowerShell ở gốc repo, chạy `Get-ChildItem -Force test-env` để xem file thực nằm đâu; cần đủ 3 dòng `E2E_S3_ENDPOINT`, `E2E_S3_ACCESS_KEY`, `E2E_S3_SECRET_KEY`. Sau đó chạy lại: `s3b-check e2e --e2e-dir sprints/sprint-22/verify/mongo_documents --grep "VF-MGD-(09|11|12)|VF-MGD-18 .*trang S3" --max-failures 0`.

## Kết quả
- Lệnh trên (chế độ server, foreground): ĐẠT 6, KHÔNG ĐẠT 0, flaky 0, bỏ qua 10, 45s. Build không đổi, app do tool mở và tự tắt.
- Dòng "Env" của tool: "không có test-env/.env.e2e".
- ĐẠT: VF-MGD-09 SQL light, dark; VF-MGD-11 cây database; VF-MGD-12 SQL small, medium, large.
- Bỏ qua: VF-MGD-09 S3 light, dark; 11 S3; 12 S3; 18 trang S3 6 biến thể.
- Không bật thêm container (không chạy `env up`, không kiểm lại trạng thái MinIO ở vòng này).
- Không chạy lại `s3b-check verify`, bindings (chỉ yêu cầu chạy lại phần S3).
- Cộng dồn: ĐẠT 14 (01-08, 10, 13-17), BLOCKED 4 (09, 11, 12, 18), KHÔNG ĐẠT 0, MANUAL 0.
- Bảng kết quả `scenario.md`: đổi ghi chú 4 dòng (09, 11, 12, 18) và dòng ngày.
