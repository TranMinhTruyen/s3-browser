# e2e-writer — SP-22/sql_editor_tools — VF-SET-03 (ANN-1) — vòng 4 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/sql_editor_tools/018-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
- V1 (verifier): chạy lại `verify.spec.mts` để chụp lại VF-SET-03-01..04 (và `-zoom1`). Chưa chạy Playwright, nên khung gộp và vị trí chữ chưa được xem: khung không che số dòng và chữ mã, ba ghi chú không đè nhau.
- F1 (orchestrator): `out/VF-SET-03-01-zoom2.png`, `-03-02-zoom2.png`, `-03-03-zoom2.png`, `-03-04-zoom2.png` là ảnh cũ, spec nay sinh `-zoom1`. Xoá (bằng git nếu đã track) trước khi commit; e2e-writer không có quyền xoá.

## Kết quả
- `verify/sql_editor_tools/verify.spec.mts`, case VF-SET-03: số dòng và chữ mã chung một khung (`getByText('1').or(lineText)`), một ghi chú `n.1` có Mong đợi/Thực tế của cả cỡ số dòng và cỡ chữ mã, `zoom: true`; thanh công cụ thành `n.2`, lưới thành `n.3`. Không đổi assert nào.
- `verify/sql_editor_tools/scenario.md`: dòng "Ảnh" của VF-SET-03 (`-zoom2` thành `-zoom1`). Không đụng bảng kết quả.
- biome, oxlint: sạch. Không sửa `frontend/e2e/annotate.ts`.
