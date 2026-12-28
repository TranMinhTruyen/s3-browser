# 021-verifier — design_workspaces

Chạy lại toàn bộ 6 case Playwright (Docker s3+db đã bật, `e2e:build` OK). Không chạy lại s3b-check (FE không đổi).

Kết quả: 4 đạt (01, 02, 03, 06), 2 KHÔNG ĐẠT.
- VF-DSW-04: `[class*="handle"]` `.first()` trúng dải ngang `aria-valuenow=18` bị hidden; Q2 và B1 chưa được kiểm. Sửa: e2e-writer.
- VF-DSW-05: không thấy `[data-vf-orders]` trong profile MongoDB (cây chưa mở rộng). Sửa: e2e-writer.
- Ảnh lỗi: `frontend/e2e/.run/results/`. Bảng `scenario.md` đã cập nhật đủ 6 dòng.
