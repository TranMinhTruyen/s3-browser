# 71 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi log: `70-rust-tester.md` (U6, `FieldKind::Number` với chuỗi đang gõ dở)

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U6 b1 bổ sung | rust-tester | Thêm vào `gt/tests/gallery_u6.rs` các ca ở dòng "U6 b1 bổ sung" của §Case mới (`accepts`, `settle_number`). Case đã viết giữ nguyên |
| U6 | rust-ui | Làm sau lượt trên. `accepts`, `settle_number`, cách nối và phần khác React: §Dữ liệu và chữ ký của U5–U9, phần U6. Hai dòng "U6 đường module", "U6 clippy" của log 70 vẫn áp dụng |

## Quyết định
- Chọn A: `accepts` nhận chuỗi dở `-`, `.`, `-1.`. Không cần hỏi người dùng, căn cứ:
  - React: `FieldInput` loại `number` là `NumberInput` của Mantine 9.9.2. `react-number-format` 5.4.5 giữ `-`, `.` khi gõ (`removeFormatting`, `getNumberRegex`); `handleValueChange` giữ `-1.` ở dạng chuỗi.
  - Kit: `InputState::validate` nhận cả chuỗi sắp có và bỏ lần gõ khi trả false (`gpui-base` 1.2.0, `input/base/state.rs:6137`). Theo B thì `-` bị chặn, không gõ được `-1.5`.
- Hệ quả của A: rời ô có thể còn lại `-`. React xoá chuỗi không có chữ số và bỏ số 0 thừa khi rời ô; `gpui-base` khi rời ô chỉ kẹp `min`, `max`. Vì vậy thêm hàm thuần `settle_number`.
- Chốt luôn `accepts` cho 11 loại còn lại: luôn true (log 70 báo Mask, Pin, Color chưa chốt). Case chuỗi rỗng đã có là đủ.

## Chưa xác minh
- Hành vi React ở trên đọc từ mã nguồn thư viện, chưa chạy thử trên app.
- Chuỗi `-0` khi rời ô: React hiện gì chưa rõ, plan không đặt case.

## File đã sửa
- `plan/erd_gpui_trial.md` (§Dữ liệu và chữ ký của U5–U9, U6 bước 1 và dòng Test, §Case mới), `plan/history.md`. RG và phạm vi không đổi. File branch vượt trần 25 KB theo Q16 = B.
