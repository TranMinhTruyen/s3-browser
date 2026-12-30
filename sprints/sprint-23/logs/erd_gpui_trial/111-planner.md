# 111 — planner — erd_gpui_trial
- Trạng thái: CHỜ TRẢ LỜI (Q34, chỉ chặn code U9)
- Phản hồi: `110-rust-tester.md` ("Cần hỏi người dùng" 1–2, "Lỗi cho rust-ui"), bước 11b của `.claude/agents/planner.md`

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | người dùng | Q34: trần RAM tăng thêm của U9. Không chặn việc 2, 3 |
| 2 | rust-tester | Test U7 bước 5 ở `gt/tests/gallery_tabs.rs` (case U7 b5, RG-U7-01); siết `gt/tests/gallery_u9.rs:741-744` thành `(DocChanges::new(), None)`, bỏ ghi chú 743. Chạy `cargo test --test gallery_tabs` |
| 3 | rust-ui | U7 bước 5: sửa lỗi tab; chạy `--test gallery_tabs`, `--test gallery_u7`; ảnh ở 2 theme, 3 cỡ; log có "Người dùng cần thử" |
| 4 | planner | Khi có trả lời Q34: điền ba trần ở U9 §Ngân sách RAM, đổi trạng thái `plan.md` |
| 5 | rust-ui | U9 (bước 1–6) → U10 → mục 6 của §Thứ tự chạy |

## Quyết định
- Delete trên ô khác String: bỏ qua, không lỗi. Plan sai so với React: `useMongoDocs.ts:304-305` bỏ qua im lặng; quy tắc chung U5–U9 là file React hiện tại thắng. Không cần hỏi người dùng.
- Lỗi tab: tách luật chân trái thành `TabPlace`, `has_left_foot`, và khoảng cách thành `fixed_gap`, để rust-tester viết test trước. Dải không có tab cố định giữ đúng luật cũ `x >= foot`.
- `tab_drag_preview.rs` không đổi: React cũng dùng `rect.left - left < foot` cho hình đang kéo, có hay không có tab cố định.
- Chân trái của tab đầu sau tab cố định hiện đủ như tab giữa, đúng ý ghi trong comment CSS của React; React thật cắt phần tràn còn khoảng 1 px. Đọc từ code, **chưa xác minh** trên app đang chạy; người dùng xem ở mục "Người dùng cần thử" của việc 3.
- Bước 11b áp cho U9: số dòng cây và document đã parse tăng theo dữ liệu. Vừa khung/zoom/pan được thay bằng đóng/mở hết/đóng lại vì đây là danh sách. Trần tính theo phần tăng thêm so với cùng exe khi rỗng, vì chưa có số đo nào của cửa sổ mẫu.
- Số trong Q34 là ước lượng tay, chưa đo: đóng khoảng 25–30 MB, mở hết 110.000 dòng thêm khoảng 25–40 MB.

## File đã sửa
- `plan/erd_gpui_trial.md`: §Thứ tự chạy mục 5; hợp đồng U7, U9; U7 bước 5; U9 bước 5, 6 và Ngân sách RAM; U10 bước 1; case U7 b5, U9 b2; RG-U7-01; test cũ được sửa; checklist verifier.
- `plan.md`: trạng thái, Q34, RG của R1; rút ngắn phương án của Q2–Q5, Q16, Q18 để giữ trần 12 KB.
- `plan/history.md`: một dòng.
- Tôi chỉ đọc log, plan và code, không build hay chạy test.
