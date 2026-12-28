# e2e-writer — SP-22/sql_editor_tools — ANN-1 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/sql_editor_tools/014-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
- V1 (verifier): chạy lại `verify.spec.mts` để chụp lại ảnh. Chưa chạy Playwright, nên bố cục ảnh mới chưa được xem. Cần mở lại: VF-SET-01-01, 02-01..04, 03-01..05, 04-01, 04-02, 05-01..06 (kể cả `-narrow`): viền không đè nhau, chữ không đè nhau, mũi tên không cắt viền khác.
- F1 (orchestrator): `out/VF-SET-02-01-zoom2.png`, `-02-02-zoom2.png`, `-02-03-zoom2.png` (chưa track) là ảnh cũ, spec nay sinh `-zoom1`. Xoá trước khi commit (e2e-writer không có quyền xoá).
- F2 (e2e-writer, chưa làm): assert "một hàng" chập chờn của VF-SET-05 mà log 014 ghi (nay ở `verify.spec.mts:566-567`) vẫn giữ nguyên, vì task này không cho đổi assert.

## Kết quả
`verify.spec.mts` (biome, oxlint: sạch); không đổi hay nới `expect` nào; API `Note` không đổi.

| Ảnh | Sửa |
|---|---|
| 04-01, 04-02, 02-04, 03-05, 03-0n (ghi chú n.1) | Hàm mới `lineText`: khoanh vừa chữ của dòng đầu thay vì cả `.cm-line`; khung chữ cắt tại mép trên popup gợi ý |
| 04-01 | Chữ 1 bên phải (`gap: 300`), chữ 2 bên dưới; bỏ `dx: 500` |
| 02-01..03 | Bỏ viền dòng đang gõ, chỉ còn một ghi chú khoanh popup (nội dung dòng nằm trong tiêu đề ghi chú); cuộn mục mong đợi vào tầm nhìn; "Thực tế" đọc từ đúng mục đó; zoom thành `-zoom1` |
| 03-0n (ghi chú n.2) | Khoanh số dòng "1" thay vì cả gutter |
| 01-01 | Chữ của toast hạ `dy: 35` để không chạm thanh tiêu đề |
| 01-02, 03-0n (lưới) | Khoanh ô cột 0 thay vì cả hàng |
| 05-0n, 05-0n-narrow | Chỉnh `dx` của chữ để mũi tên không cắt nhau |

- `scenario.md`: chỉ đổi dòng danh sách ảnh VF-SET-02 (`-zoom2` thành `-zoom1`).
- Case: auto-ui không đổi số lượng; Docker profile `db`.
