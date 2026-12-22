# e2e-writer — SP-22/sql_editor_tools — VF-SET-01..05 — vòng 2 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: logs/sql_editor_tools/009-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- File: `sprints/sprint-22/verify/sql_editor_tools/verify.spec.mts` (biome, oxlint: sạch; chưa chạy Playwright). `scenario.md` không đổi (case và danh sách ảnh giữ nguyên).
- Locator "Connect" khớp 2 phần tử (VF-SET-01, 02, 03, 05): hàm `button` giới hạn trong `tabpanel` đang hiện, áp dụng cho mọi nút trên thanh công cụ tab SQL.
- Ghi chú ảnh đè lên thanh tab và thanh công cụ (VF-SET-04-01): chữ đặt dưới phần tử (`place: 'bottom'`); làm tương tự cho các ảnh khác có nút trên thanh công cụ. Vị trí chữ chưa kiểm được vì không chạy Playwright.
- VF-SET-01: assert kết quả đổi từ cả hàng (cột số thứ tự cũng là "1" nên luôn đúng) sang ô `[data-col="0"]`.
- Đã rà với code, không cần đổi: ô chọn profile/database (`aria-haspopup="listbox"`, có database khi chưa kết nối), `option`, `data-row`, khoá `toast.notConnected`, `tooltip.*`, thứ tự 9 encoding.
