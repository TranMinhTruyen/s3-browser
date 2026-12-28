# e2e-writer — SP-22/layout_audit — sửa spec theo 02-verifier — 2026-12-26
- Trạng thái: XONG (biome, oxlint sạch; chưa chạy Playwright)
- Phản hồi log: sprints/sprint-22/logs/layout_audit/02-verifier.md
- File: sprints/sprint-22/verify/layout_audit/{verify.spec.mts,scenario.md}

## Đã sửa
| Mã | Sửa |
| --- | --- |
| E1, E2 | ô form DB tìm theo `textbox` (tên chính xác); mật khẩu theo `input[type=password]`; Mongo dùng `usernameOptional` |
| E3, E4 | nút Connect, ô chọn profile chỉ tìm trong tabpanel đang hiện; bỏ qua nếu nút đã khoá |
| E5 | cây tìm theo hàng `div.ds-row`; thu cây PostgreSQL trước khi mở Mongo (hàng bảng không có `data-profile-key` nên không lọc theo profile được); cuộn danh sách ảo |
| E6 | mở ô chọn Theme rồi chọn option Dark |
| E7 | tìm/thay: hộp `.ds-float` có tiêu đề `find.title` |
| E8 | cuộn phần tử vào khung nhìn rồi mới rê; bị che thì ghi "Chưa kiểm", không lưu cache, không tính lỗi |
| E9 | dòng nhắc ERD `pointer-events: none` trước khi chọn cột |
| E10 | `audit-parts` cộng dồn qua các lượt; mỗi test xoá phần cũ của mình; `audit.json.tests.missing`; lệnh chia lượt theo ngôn ngữ trong `scenario.md` |
| Thêm | quy tắc 6 "chữ co mất hẳn"; quy tắc 3 bắt nút rớt dòng trong hàng flex-wrap; tự kiểm thêm mẫu p6, p7; audit có cột chữ; timeout test 300 s |

## Ghi chú
- L1, dòng gộp có `sql-home`: card S3 và DB dùng chung `ProfileCard.module.css` nên selector badge trùng nhau; khả năng là badge của card DB, không phải đo phần ẩn (đo đã lọc bằng `checkVisibility`). Cột "chữ" mới của audit cho biết đúng badge nào.
- Vòng đầy đủ: xoá `out/audit-parts/` trước (đang còn phần của lượt thăm dò).
