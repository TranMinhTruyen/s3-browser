# react-tester — SP-22/design_base — F2–F4, RG-F1–F5 — vòng 1 — 2026-12-18
- Trạng thái: DỪNG: cần planner giải quyết phạm vi test cũ trước khi hoàn tất verifier
- Phản hồi log: logs/design_base/002-react-frontend.md
## Cần xử lý
- F6-BLOCKED: không thuộc phạm vi test unit; trạng thái UI vẫn bị verifier chặn vì Chromium không launch được.
- T1: tooltip tiêu đề dài đã pass trong full Vitest sau khi dùng heading 200 ký tự liền nhau.
- T2 — planner: full Vitest có 8 assertion fail do test cũ mong style trước đổi theo plan; test ngoài danh sách được phép sửa (App/AppToaster, DeleteResultModal, UploadFileList, UploadLimitModal, UploadPickerModal) chưa sửa theo ràng buộc plan. Cần xác nhận phạm vi test nào được phép cập nhật, hoặc sửa code nếu hành vi lệch plan.
- T3: `CloseButton.test.tsx` đã được sửa theo thay đổi được phép (bỏ import CSS module đã xoá, kiểm `ds-quiet`); thay đổi này xảy ra sau full suite nên chưa có kết quả mới.
- T4: lần targeted trước đó báo React `An update to null inside a test was not wrapped in act(...)` ở `DeleteBucketModal.test.tsx`; cần kiểm lại console khi chạy sau sửa test.
## Kết quả
- `vitest run --coverage.enabled --coverage.provider=v8 --coverage.reporter=text --coverage.include=src/components/modals/header/ModalHeader.tsx --coverage.thresholds.branches=95 --coverage.thresholds.lines=95 --coverage.thresholds.perFile` chạy toàn bộ FE: 242 test files, 235 passed và 7 failed; tổng 5630 test, 5622 passed và 8 failed. Một failed suite `src/test/components/buttons/CloseButton.test.tsx` không load vì còn import `CloseButton.module.css` đã xoá (được sửa sau lần chạy). Tám assertion fail thuộc sáu file: `App.test.tsx`, `AppToaster.test.tsx`, `DeleteResultModal.test.tsx`, `UploadFileList.test.tsx`, `UploadLimitModal.test.tsx`, `UploadPickerModal.test.tsx`. Không có coverage summary vì test fail.
- `ModalHeader.test.tsx`: cả 6 case được thực thi trong full Vitest đều pass, gồm icon tùy chọn, closeDisabled, hideClose, onClose một lần và tooltip tiêu đề 200 ký tự.
- Biome `check --write`: PASS cho 6 test cập nhật ban đầu và `CloseButton.test.tsx` sau chỉnh sửa; không có lỗi format. Chưa chạy lại test CloseButton.
- RG đang được phủ bởi suite hiện có; full Vitest không pass nên không thể đánh dấu branch RG hoàn tất. Không chạy `s3b-check verify --only fe --include ...` vì test trước đó fail.
- Console: targeted run có React warning trong `DeleteBucketModal.test.tsx`: `An update to null inside a test was not wrapped in act(...)`; cần xác định lại sau khi giải quyết plan.
- Các test fail liên quan style:
  - `App.test.tsx`, `AppToaster.test.tsx`: mong chỉ `fontSize`/`padding`; source theo plan bổ sung `border`, `borderRadius`, `boxShadow`.
  - `DeleteResultModal.test.tsx`: mong token `--mantine-color-red-6`/`gray-6`; source dùng light variant `red`/`gray`.
  - `UploadFileList.test.tsx`, `UploadLimitModal.test.tsx`, `UploadPickerModal.test.tsx`: mong literal `red`; source dùng `var(--ds-danger)`.
- `Cần hỏi planner`: plan nói các test cũ này pass nguyên trạng, nhưng chúng assert style cố ý đổi trong F1–F5 và không nằm trong danh sách test được phép sửa.
## Tiến độ
- 2026-12-18 — Nhóm test mục tiêu lần 1: 6 file, 73 passed / 6 failed; sau sửa HistoryModal hai nút Close trùng nhãn, assert màu Mantine và query tooltip: 78 passed / 1 failed (ModalHeader title dài). Còn warning React act trong DeleteBucketModal.
- 2026-12-18 — Biome `check --write` cho 6 test cập nhật: PASS. Full Vitest với coverage include ModalHeader (lệnh vô tình chạy cả bộ FE theo quy trình coverage): 242 test files, 5622 passed / 8 failed; một suite `CloseButton.test.tsx` không load vì import CSS module bị xoá. Các fail: `App.test.tsx`, `AppToaster.test.tsx` (style toast); `DeleteResultModal.test.tsx` (red/gray theme variable); `UploadFileList.test.tsx`, `UploadLimitModal.test.tsx`, `UploadPickerModal.test.tsx` (token `--ds-danger`). Không có coverage summary vì test fail.
- 2026-12-18 — Sửa `CloseButton.test.tsx` theo phần test được plan cho phép; chưa chạy lại. `ModalHeader` long-title test pass trong full Vitest. Chờ planner giải quyết phạm vi test cũ trước khi sửa thêm các test đang fail.
- 2026-12-18 — Full FE Vitest: 242 files (235 pass, 7 fail), 5630 tests (5622 pass, 8 fail); 1 suite `CloseButton.test.tsx` không load do CSS module cũ, 8 assertion fail ở 6 test files vì style thay đổi theo plan. `ModalHeader.test.tsx` 6/6 pass. Coverage summary không có do test fail; cần planner làm rõ permission test updates.
- 2026-12-18 — Sửa `CloseButton.test.tsx` theo plan: bỏ import `CloseButton.module.css` đã xoá, kiểm `ds-quiet` và caller class. `biome check --write` PASS; chưa chạy lại test, dừng chờ planner.
<!-- end -->
