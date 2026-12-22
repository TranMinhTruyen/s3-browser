# 021-planner (vướng mắc VF-UBG-04, log 020)
- Nguyên nhân: plan sai so với hành vi thật. Ngắt ở cửa sổ chính phát sự kiện, mọi tab ERD thành connected=false, hiện dòng "The connection is closed..." và không tải lại, nên không có lời gọi nào để bắn toast. Đây là hành vi đã chốt (decisions 2026-12-15 [sprint-21]: ngắt kết nối thì giữ sơ đồ, khoá thao tác), không phải lỗi chức năng: người dùng vẫn thấy báo mất kết nối bằng dòng trong tab.
- Đường toast kép (B12, sprint-21 031) chỉ xảy ra khi tab chưa biết mất kết nối; UI không tái hiện ổn định. Unit case F2 (`ErdPickers`, `erdStore.loadSchemaNames`: cả hai lượt lỗi → 1 toast) phủ đúng đường này; RG-F2-03 giữ hành vi cũ.
- Chọn (a): VF-UBG-04 giữ auto-ui, kỳ vọng "không quá một toast lỗi; 0 toast kèm dòng connection closed là đạt". Vẫn giữ ý R3 (không toast trùng) trên đường UI tới được, không bỏ kiểm tra UI. Đã sửa bảng Verify Playwright và tiêu chí xong F2 trong `plan/user_bugs.md`; checklist không cần đổi. Không đổi code, hợp đồng, RG.
- Giao lại: e2e-writer sửa kỳ vọng spec và scenario VF-UBG-04 (≤ 1 toast, 0 toast cần thấy dòng connection closed), rồi verifier.

## Cần xử lý
- Không.
