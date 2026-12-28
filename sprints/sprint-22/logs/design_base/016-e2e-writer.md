# e2e-writer — SP-22/design_base — VF-DSB-04 — vòng 4 — 2026-12-18
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-22/logs/design_base/015-verifier.md`
- Tiếp tục từ: `sprints/sprint-22/logs/design_base/015-verifier.md`

## Cần xử lý
không có

## Kết quả
- VF-DSB-04: nút lưu sau khi chọn tiếng Việt được định vị bằng `button.save` với locale `vi` (nhãn giao diện `Lưu`). Giữ nguyên thao tác đổi theme, đóng Settings và kiểm tra UnsavedSettingModal ở ba cỡ.
- Không sửa `scenario.md`; giữ nguyên kết quả verifier.
- `bunx biome check sprints/sprint-22/verify/design_base/verify.spec.mts`: thoát 0, sạch.
- `bunx oxlint sprints/sprint-22/verify/design_base/verify.spec.mts`: thoát 0, sạch.
- Không chạy Playwright theo yêu cầu.
