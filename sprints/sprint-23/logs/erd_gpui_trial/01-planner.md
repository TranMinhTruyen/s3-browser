# planner — SP-23/erd_gpui_trial — U1–U10 — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
Không có câu hỏi cho người dùng. Các API tài liệu không nêu rõ, U1 bước 6 kiểm trên source crate trước khi task sau dùng (crate không có → "Báo cho planner"):
- `TitleBar`: tắt nút cửa sổ dựng sẵn; API vùng kéo, thu nhỏ, phóng to, đóng của `gpui` (U2).
- Tên trường của `ThemeColor` (U2).
- `ZoomRange`, tên biến thể `LayoutDirection`, cỡ khung minimap (U3).
- Đường import `menu::` hay `popup_menu::` (U8, U9).

## Kết quả
- Mã: N1–N10 → U1–U10, cùng số; `PERF-N*` → `PERF-U*`. Mọi file nằm ngoài `rust/` nên không còn task `N` nào.
- Người làm: `rust-ui` viết code, `rust-tester` viết test trước ở `tools/erd-gpui-trial/tests/`. Kiểm bằng `s3b-check verify --only ui`.
- Cổng dừng Q13 giữ nguyên: U1 → U4, dừng nếu có cổng KHÔNG ĐẠT, rồi mới U5 → U10. Test của U5–U9 chỉ viết sau cổng.
- Thêm vào `plan/erd_gpui_trial.md`: §Hợp đồng thiết kế (D1–D10), §API component, "Tiêu chí UI" ở U2 và U3, case test token đối chiếu thẳng với `design.css`, dòng thiết kế ở hai checklist và tiêu chí xong.
- Quyết định kỹ thuật mới:
  - Giữ `gpui-component` 1.2.0 qua `Cargo.lock`, không thử ép về 1.1.0.
  - Bản thử và React cùng dùng phông Segoe UI khi đo và chụp.
  - Hai điểm GPUI không làm giống hẳn: nền mờ (tô đục cùng màu), chữ trong nút không co khi nhấn (chỉ nền và icon co). Ghi vào `REPORT.md` là điểm khác không sửa được.
- `plan.md`: đổi mã ở bảng §5, Q16, rủi ro 2 và 8; thêm một tiêu chí hoàn thành. Thứ tự branch đã đúng Q12, giữ nguyên.
- Không đổi RG (không có) và không có case VF (branch không có task F).
- File đã đổi: `plan.md` (10,5 KB), `plan/erd_gpui_trial.md` (47,2 KB, Q16 cho phép vượt trần), `plan/history.md`.
