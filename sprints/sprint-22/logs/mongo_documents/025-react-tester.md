# react-tester — SP-22/mongo_documents — T1 (F6), F7/RG-F7-01, RG-F7-02 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-22/logs/mongo_documents/024-react-frontend.md`
- Tiếp tục từ: không có

## Cần xử lý
### Cần hỏi người dùng — planner
- Q1 (chặn F7 xanh hoàn toàn). Bốn assert cũ so đúng nguyên tham số lời gọi, sẽ FAIL sau F7 (bước 3 thêm `danger: true`, bước 5 thêm `secondaryColor: 'green'`) nhưng không nằm trong "Test cũ được phép sửa theo plan". Chưa sửa. Dòng:
  - `frontend/src/test/pages/s3/navbar/ConnectionProfiles.test.tsx:589` (`{ type: 'warning', confirmCode: 'C000002' }`)
  - `frontend/src/test/pages/sql/navbar/DbProfiles.test.tsx:544` (như trên)
  - `frontend/src/test/pages/sql/stores/sqlTabStore.file.test.ts:556` và `:575` (tham số hộp thoại xung đột không có `secondaryColor`)
  - Lựa chọn: (1) `(Recommended)` thêm 4 assert này vào danh sách được phép sửa, react-tester thêm đúng prop mới vào kỳ vọng; (2) giữ nguyên 4 assert và đổi thiết kế F7 để tham số lời gọi không đổi.

### Ghi chú — react-frontend
- Trên code chưa có F7, console có `React does not recognize the secondaryColor prop` (`SqlFileChoiceModal`) và `Received false for a non-boolean attribute danger` (`ConfirmModal`) do prop mới còn rơi xuống DOM. Hết khi component nhận và không chuyển tiếp hai prop đó.

## Kết quả
- Chế độ: Bổ sung (T1, F6) và Đỏ (F7).
- T1: viết lại `kindTokens.test.ts` theo luật khớp `document.body` ở cả hai theme; 7/7 PASS trên code hiện tại; thiếu token tối thì FAIL.
- F7: chạy hẹp 33 file, 48 FAIL (case F7 mới và 3 test cũ được phép sửa) / 1059 PASS. Không chạy coverage và `s3b-check verify` (chế độ đỏ). `biome check --write` đã chạy trên các file test đã đổi.
- Console: ngoài hai cảnh báo ở "Ghi chú", không thấy cảnh báo nào khác.

### Test đỏ
| File test (dưới `frontend/src/test/`) | Mã | Trên code hiện tại |
|---|---|---|
| `common/theme/buttonTokens.test.ts` (mới) | F7 bước 1 | FAIL mới (2) |
| `components/buttons/{Button,ActionIcon}.test.tsx` | F7 bước 2 | FAIL mới |
| `components/modals/confirm/ConfirmModal.test.tsx` | F7 bước 3 | FAIL mới; RG-F7-02 PASS cũ |
| `components/modals/{dateTimePicker,profileFile,setting}/*.test.tsx` | F7 bước 4 | FAIL mới |
| `pages/s3/modals/**`, `pages/s3/components/BucketPicker.test.tsx`, `pages/erd/modals/CreateForeignKeyModal.test.tsx` | F7 bước 4 | FAIL mới |
| `pages/sql/modals/{dbProfile,fileChoice}/*.test.tsx`, `pages/sql/stores/sqlTabStore.file.test.ts` | F7 bước 4, 5 | FAIL mới |
| `pages/s3/navbar/ConnectionProfiles.test.tsx`, `pages/sql/navbar/DbProfiles.test.tsx`, `pages/s3/object/ObjectListView.test.tsx` | F7 bước 3 (`danger`) | FAIL mới |
| `UpdateSection`, `UploadPickerModal`, `UploadFileList` (3 test cũ trong danh sách được phép sửa) | UI-6 | FAIL mới |

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F7-01 | test sẵn có của từng modal F7 (Huỷ, xác nhận, Escape) | PASS |
| RG-F7-02 | `components/modals/confirm/ConfirmModal.test.tsx` (C000001, C000012: OK trả `true`, Huỷ trả `false`) | PASS |

### File đã sửa / tạo mới
- Mới: `frontend/src/test/common/theme/buttonTokens.test.ts`, `frontend/src/test/_helpers/buttonFill.ts`.
- Sửa: `frontend/src/test/common/theme/kindTokens.test.ts` và các file test F7 nêu ở bảng "Test đỏ".
