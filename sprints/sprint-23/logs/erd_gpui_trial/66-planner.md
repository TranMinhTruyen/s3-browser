# 66 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Đầu vào: `65-rust-tester.md` (ba câu về plan, hai ghi chú cho rust-ui); câu trả lời Q30 của người dùng: "Đo xong mới ship".

## Quyết định
Quy tắc người dùng đã đặt: giống frontend, lệch thì theo frontend. Cả ba câu có đáp án trong code React nên không hỏi.

1. **StatusDot**: giữ chữ ký `style(state, theme)`; `state.error` = true là mất nối. `StatusDot.tsx` dùng Mantine green-6 `#40c057`, red-6 `#fa5252`, nên thêm token `status_on`, `status_off`; không dùng `green`, `red` của palette vì đó là màu nút.
2. **WarningIcon**: `modalColors.ts` dùng `light-dark(yellow-6, yellow-4)`, nên thêm token `warning_icon` `#fab005` / `#ffd43b`.
3. **TagsInput**: `add_tag` là một tag, không tách. Tách ở hàm mới `split_tags`; `typed_tags` quyết định khi nào tách lúc gõ. Dán thì tách qua `Input::on_paste`. Khác React một điểm, ghi vào `gt/COMPONENTS.md`: gõ dấu phẩy ở giữa chữ thì bản Rust tách tại đó, React lấy cả chữ làm một tag.
4. **LoadingState**: có `impl Default`, bằng `new()`.
5. **Test cũ `u16_b1_list_merges_both_sources_sorted_without_duplicates`**: so bằng đúng bộ mặc định cộng bốn icon, nên thêm icon là fail. `rust-tester` viết lại một lần ở lượt bổ sung của U5; `rust-ui` không sửa test. U5 không thêm icon nào.
6. **Q30 = B**: U10 xong → 8b → 8c → đủ sáu ô mới ship. Không còn trạng thái hoãn hay dấu "mở lại 8b". Vòng 2 vẫn chưa mở, giữ điều kiện cũ. Ngưỡng, kịch bản, `MIN_ZOOM` 10% không đổi.

## Chưa xác minh
- `on_paste` và `InputEvent` đọc từ source crate 1.2.0, chưa chạy thử. `rust-ui` thử tay trong gallery ở U5.
- Mã màu Mantine lấy theo bảng màu mặc định; grep `frontend/src/common/theme` không thấy chỗ ghi đè green, red, yellow.

## Cần xử lý
- `rust-tester`: lượt bổ sung U5: hai dòng "bổ sung" ở §Case mới, viết lại test ở điểm 5.
- `rust-ui`: U5, sau lượt trên.
- `orchestrator`: ghi Q30 = B vào checkpoint và memory. Trước 8b cần người dùng chuẩn bị máy theo U11 bước 8.

## Cần hỏi người dùng
không có
