# planner — SP-22/sql_profile_transfer — vướng mắc từ 001 go-tester, 002 react-tester — 2026-12-21
- Trạng thái: SẴN SÀNG
## Cần xử lý
- Không có. go-backend, react-frontend làm theo `plan/sql_profile_transfer.md` đã cập nhật.
## Kết quả
- Nguyên nhân: plan thiếu (chưa chốt tên symbol Go cấp module/submodule, chưa nói `sqlToast.ts` còn `truncateSql`, danh sách test cũ được sửa thiếu hai file assert props modal).
- (1) "Test cũ được phép sửa" thêm `ConnectionProfiles.test.tsx`, `S3HeaderButtonGroup.test.tsx`: chỉ đổi object props truyền vào `showExportProfileModal`/`showImportPasswordModal` theo F1 bước 1; các assert khác giữ nguyên. Lý do: hệ quả trực tiếp của props mới đã chốt ở F1.
- (2) `sqlToast.ts` giữ lại với `truncateSql`, chỉ xoá `notifyNoBackend` và TODO; `sqlToast.test.tsx` chỉ bỏ case `notifyNoBackend`. Lý do: phạm vi R6 chỉ là `notifyNoBackend`, xoá file sẽ phải chuyển `truncateSql` ngoài yêu cầu.
- (3) Thêm mục "Tên symbol Go" vào Hợp đồng: giữ đúng mọi tên go-tester đã dùng; cả ba giả định hành vi khớp với `exportTo` của S3 (`submodule_file_mng.go:85-96`: tên gợi ý `safeFileName(name)+".json"`, ép đuôi `.json`) và B2 bước 4 (chữ `SQLite file`, `CA certificate`), nên tự chốt, không có mâu thuẫn với plan.
- Mã bị ảnh hưởng: B2, F1, F2, RG-F1-01. Không đổi hành vi, hợp đồng JSON, message code, case VF. Không cần giao lại tester.
