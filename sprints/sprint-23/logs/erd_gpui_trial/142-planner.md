# 142 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: `141-rust-ui.md` (U8 bước 8, RAM đứng yên 70,9 MB, trần 70)

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-ui | U8 bước 8g: `ends` từ `usize` sang `u32`, đo lại. Cần màn hình mở khoá khi đo. Không cần rust-tester |
| 2 | người dùng | Xem lại mục `data_grid` và dòng thêm trường của cây mongo (U9 bước 8) |
| 3 | verifier, rồi reviewer | §Thứ tự chạy mục 6 |

## Quyết định
- Giảm thêm RAM, giữ trần 70 MB. Người dùng đã chọn phương án ước tính khoảng 68 MB; bản hiện tại 70,9 MB chưa tới mức đó. Nâng trần sau khi đo trượt là đổi điều đã chọn, phải hỏi; còn cách nhỏ trong phạm vi nên không cần hỏi.
- Cách giảm: vị trí cuối của ô dùng 4 byte thay vì 8. 1.200.000 ô × 4 byte = 4,8 triệu byte, khoảng 4,6 MB; dự tính đứng yên khoảng 66 MB. Đây là ước tính, chưa đo.
- Phạm vi: một file code (`rows.rs`), vài dòng, chữ ký công khai và test không đổi, người dùng không thấy gì khác.
- Đổi lại quyết định ở `138-planner.md` (bỏ `u32` vì giới hạn cỡ dữ liệu). Khi đó dự tính `usize` đã đủ 66 MB, số đo cho thấy không đủ. Giới hạn là 2 GiB chữ trong một lưới; `new` có assert nên vượt thì dừng rõ ràng, không ra sai ô.
- Vẫn trên 70 sau 8g → là lần trả về thứ hai, planner sẽ hỏi người dùng.
