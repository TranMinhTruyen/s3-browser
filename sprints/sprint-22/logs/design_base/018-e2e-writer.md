# e2e-writer — SP-22/design_base — VF-DSB-04 — vòng 5 — 2026-12-18
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-22/logs/design_base/017-verifier.md`
- Tiếp tục từ: `sprints/sprint-22/logs/design_base/017-verifier.md`

## Cần xử lý
không có

## Kết quả
- VF-DSB-04: scope nút `common.window.close` vào locator `settings` (dialog Settings đang mở) trước khi đóng để mở `UnsavedSettingModal`. Selector vẫn dùng role button và nhãn tiếng Việt; luồng kiểm tra giữ nguyên.
- Không sửa `scenario.md`; giữ nguyên kết quả verifier.
- `bunx biome check sprints/sprint-22/verify/design_base/verify.spec.mts`: thoát 0, sạch.
- `bunx oxlint sprints/sprint-22/verify/design_base/verify.spec.mts`: thoát 0, sạch.
- Không chạy Playwright hoặc verifier theo yêu cầu.
