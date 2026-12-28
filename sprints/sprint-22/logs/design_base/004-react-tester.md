# react-tester — SP-22/design_base — F2–F4, RG-F1–F5 — vòng 1 tiếp tục — 2026-12-18
- Trạng thái: DỪNG: cần planner phân loại/cập nhật quyền sửa cảnh báo `act(...)` của `HistoryModal.test.tsx`
- Phản hồi log: logs/design_base/003-react-tester.md
## Cần xử lý
- F6 visual vẫn BLOCKED theo log 002; không nằm trong unit test.
- H1 — planner/orchestrator: targeted run có warning `act(...)` trong `HistoryModal.test.tsx`; file chỉ được sửa để đổi nhãn Cancel→Close theo whitelist hiện tại. Cần điều tra/duyệt phạm vi sửa test chờ trước full Vitest. Warning output không có stack; chi tiết test và thao tác ở phần Kết quả.
- Không chạy full Vitest hoặc coverage sau khi warning H1 xuất hiện; dừng theo plan để không sửa test ngoài whitelist.
## Kết quả
- `DeleteBucketModal.test.tsx --reporter=verbose`: trước sửa 25/25 pass nhưng warning ở `shows a loader and checks the bucket with its parameters and a signal`; sau sửa 25/25 pass, console sạch. Warning output không có stack. Controlled promise cho `GetBucketDeleteInfo`, resolve trong `await act(...)`, rồi `findByLabelText` xác nhận harness; mọi assert loader, tham số IPC, signal và ô xác nhận vẫn giữ.
- Các test style cập nhật theo plan: toast kiểm đủ `fontSize`, `padding`, `borderRadius`, `border`, `boxShadow`; badge kiểm `data-variant=light` và CSS variables render thật (`--badge-bg`, `--badge-color`) cho xanh/đỏ/xám; counter upload kiểm token `var(--ds-danger)`; không bỏ assert số đếm/ngưỡng/độ đậm.
- Targeted regression 13 file trước khi sửa assertion Badge: 12 file pass, 1 file fail; 218/220 tests pass. Sau khi đổi sang CSS variables thực tế, `DeleteResultModal.test.tsx --reporter=verbose`: 11/11 pass. Các file khác trong targeted run (bao gồm `CloseButton.test.tsx`) pass.
- Console BLOCKED: warning `An update to null inside a test was not wrapped in act(...)` chỉ xuất hiện từ `HistoryModal.test.tsx` trong targeted run, ở:
  - `interface size > scales the row gap and estimate at the small size` và `... at the large size` (test cũng có case medium nhưng không báo warning);
  - `interface size > re-reads the list offset when the size changes`;
  - `interface size > measures again once after the size changes, not on mount`.
  Test scale khởi tạo draft size, mở modal với mock `callIPC` đã resolved, rồi `flush()` trước khi assert hàng/ước lượng. Hai test còn lại mở modal, flush, rồi đổi `useSettingStore` size trong `act` để assert offset/measure. Vitest chỉ in warning, không có stack frame. Chưa xác định được update cụ thể; file không được phép sửa warning theo whitelist hiện tại.
- Coverage C1, full Vitest và `s3b-check verify --only fe` chưa chạy sau plan update do H1.
- F6 kiểm trực quan/console/ảnh vẫn BLOCKED do Chromium launch timeout 60 giây (log 002).
## Tiến độ
- 2026-12-18 — `DeleteBucketModal.test.tsx --reporter=verbose`: 25/25 pass; warning `act(...)` tái hiện ở `shows a loader and checks the bucket with its parameters and a signal`. Output không có stack; test đang giữ `GetBucketDeleteInfo` Promise tức thời nhưng gọi `open(false)`. Đang xác minh nguồn cảnh báo trước khi sửa.
- 2026-12-18 — Sáu file test style được cập nhật theo whitelist; assertions behavior, số đếm, ngưỡng và độ đậm được giữ. `biome.exe check --write` cho 7 file test (sáu nhóm style + `DeleteBucketModal`) đạt, không sửa thêm.
- 2026-12-18 — `DeleteBucketModal.test.tsx --reporter=verbose` lần hai: 25/25 pass, console sạch. Thay mock tức thời bằng Promise do test giữ, resolve trong `await act(...)`, rồi dùng `findByLabelText` cho trạng thái đã tải. Warning biến mất. Stack không được React/Vitest in ra; xác nhận test harness bằng controlled promise trước/sau trong đúng case nêu trên.
- 2026-12-18 — Targeted regression 13 file (style whitelist, CloseButton và RG F2–F4): 12 file pass, 1 file fail; 218 pass / 2 fail. Hai fail ở `DeleteResultModal.test.tsx`: `data-variant=light` đạt, nhưng Mantine không render `data-color`; cần đối chiếu style/DOM được render rồi assert màu ngữ nghĩa qua biểu diễn thực tế. Console còn có warning `act(...)` từ `HistoryModal.test.tsx` ở các test cỡ giao diện (`scales the row gap...` small/large, `re-reads the list offset...`, `measures again once...`); chưa sửa ngoài phạm vi plan, đang báo orchestrator.
- 2026-12-18 — `DeleteResultModal.test.tsx --reporter=verbose` sau khi assertion đổi sang CSS vars render thật: 11/11 pass, console sạch; kiểm tra `--badge-bg` và `--badge-color` cho các trạng thái đỏ, xanh và xám. Biome check đạt.
- 2026-12-18 — Dừng chờ B3b: warning H1 ở `HistoryModal.test.tsx` không thuộc whitelist hiện tại, không có stack frame để chỉ ra nguồn; chuyển orchestrator để route investigator→planner. Chưa chạy full Vitest/coverage.
<!-- end -->
