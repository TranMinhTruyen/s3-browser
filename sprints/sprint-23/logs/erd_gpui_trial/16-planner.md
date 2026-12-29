# planner — SP-23/erd_gpui_trial — U4 (bước 3b) — vòng 2 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `15-rust-ui.md`
- Tiếp tục từ: `13-planner.md`

## Cần xử lý
Không có câu hỏi cho người dùng lúc này.

### Việc cho rust-tester
Viết case `U11 b2` (`visible_rows`, PERF-U11-01). Chưa viết case `U11 b4`; chỉ viết khi log của rust-ui ghi "cần test U11 b4".

### Việc cho rust-ui
Làm `plan/erd_gpui_trial.md` §U11 theo thứ tự 1–5. Bước 1 (đo tìm nguyên nhân) phải xong trước khi sửa; số không khớp giả thuyết → dừng, "Báo cho planner". Cập nhật `gt/REPORT.md` ở bước 5.

### Báo cho orchestrator
1. Thứ tự: rust-tester (U11 b2) → rust-ui (U11) → đọc bảng năm cổng. Không cổng nào `KHÔNG ĐẠT` → U5. Còn cổng `KHÔNG ĐẠT` → hỏi người dùng trước U5.
2. Khả năng cổng 1 vẫn không đạt là đáng kể. `requirement.md` xét cả khung **chậm nhất**, và số U4 ở zoom 0,1 đã không đạt khi kéo bảng (26,0 ms, React 19,9), dù `REPORT.md` ghi zoom 0,1 "ngang nhau". Sửa hàng cột không giúp ô này, vì ở zoom 0,1 node không vẽ hàng.
3. Plan không nới ngưỡng. Muốn chỉ chấm theo trung bình, hay cho dung sai, là quyết định của người dùng.

## Kết quả
| Việc | Kết luận | Căn cứ |
|---|---|---|
| Nguyên nhân zoom chậm | Giả thuyết, chưa đo: dựng mọi hàng của bảng kể cả ngoài khung nhìn; cỡ chữ đổi mỗi khung nên cache layout chữ trượt | `gt/src/erd/screen.rs:277-311`, `gpui-0.3.0/src/text_system/line_layout.rs:996-998` |
| Hướng sửa | Chỉ dựng hàng trong khung nhìn; chưa đủ mới làm tròn cỡ chữ 0,25 px | `NodeRenderContext.item.screen_top_left`; Q17 cho phép khác nhỏ về giao diện |
| Cổng 5 | Không chặn, ghi `chờ người dùng`; danh sách điểm khác vẫn phải đủ | Q17, Quyết định 7 |

- File sửa: `plan/erd_gpui_trial.md` (§Thứ tự chạy, Quyết định 7, chữ ký U11, §U11, phụ thuộc U5–U9, case, checklist, tiêu chí xong), `plan.md` (Q17, Q18, bảng Branch, rủi ro 2, 9), `plan/history.md` (một dòng).
- Chỉ đọc source và tài liệu; không build, không chạy test, không đo.
