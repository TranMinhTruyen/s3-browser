# e2e-writer — SP-22/design_base — VF-DSB-05 — vòng 12 — 2026-12-18
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-22/logs/design_base/032-verifier.md`
- Tiếp tục từ: `sprints/sprint-22/logs/design_base/032-verifier.md`

## Cần xử lý
không có

## Kết quả
- VF-DSB-05: bỏ tên nút giả định `Search profile` trên target đóng. Dùng nút Connect trong landmark `main` để scope vào nhóm TabActionBar, rồi tìm button target có `aria-haspopup="listbox"` trong nhóm đó.
- Mở picker, điền textbox placeholder i18n `search.placeholderProfile`, chọn option profile đúng tên; xác nhận target hiển thị profile và bucket fixture có trong danh sách.
- Không dùng selector class; không sửa production code hoặc `scenario.md`; không ghi biến môi trường.
- `bunx biome check sprints/sprint-22/verify/design_base/verify.spec.mts`: thoát 0, sạch.
- `bunx oxlint sprints/sprint-22/verify/design_base/verify.spec.mts`: thoát 0, sạch.
- Không chạy Playwright hoặc verifier theo yêu cầu.
