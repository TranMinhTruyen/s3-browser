# 002 react-tester: F2 sửa test FE chập chờn

## Kết quả
- F2 xong. Chỉ sửa 3 file test; 3 file `SettingModal*.test.tsx` không cần sửa (xem dưới). Không sửa code production, không đổi timeout/retry/skip.
- Chạy cả bộ FE 10 lần dưới tải (20 tiến trình `while($true){}`, bằng 20 nhân logic): bốn nhóm F2 đạt 10/10.

## Số `expect(` trước/sau
| File | Trước | Sau |
|---|---|---|
| WarningIcon.test.tsx | 5 | 5 |
| ConnectModal.auth.test.tsx | 214 | 214 |
| ExportProfileModal.test.tsx | 56 | 58 (thêm 2 `waitFor(expect)` chờ kết quả trước assert phủ định) |
| SettingModal.test.tsx | 175 | 175 (không đổi) |
| SettingModalClear.test.tsx | 1 | 1 (không đổi) |
| SettingModalSize.test.tsx | 12 | 12 (không đổi) |

## Nguyên nhân và cách sửa
- WarningIcon: `act(async () => {})` rỗng rồi `getByRole('tooltip')`. Sửa: `await screen.findByRole('tooltip')`, bỏ import `act`.
- ConnectModal.auth: 67 lần `await user.click` (mỗi lần chuỗi sự kiện pointer + độ trễ của userEvent) cộng `user.clear/type` ô Duration. Sửa: `fireEvent.click` và `fireEvent.change` (helper `type` sẵn có) cho bước chuẩn bị/thao tác; giữ `user.type` ở ô Buckets (kiểm Enter), `user.tab`, `user.hover`. Bỏ biến `user` không còn dùng ở 7 test (oxlint sạch).
- ExportProfileModal: `user.type` mật khẩu/xác nhận (8-9 ký tự, mỗi ký tự render lại form) thành `fireEvent.change`; `flush()` rỗng đứng trước assert phủ định nay có `waitFor` trên kết quả thấy được (confirm được gọi / callIPC được gọi). Giữ `user.paste` ở test emoji.
- SettingModal, SettingModalSize, SettingModalClear: không có test trên 0,5 giây khi máy rảnh (lớn nhất 463 ms), nên không sửa; các `waitFor(updaterCalls)` đã có sẵn. Cần quan sát thêm nếu muốn cứng hơn.

## Thời gian (máy rảnh tương đối, có Rust build chạy cùng)
| Test | Trước | Sau |
|---|---|---|
| ConnectModal.auth, test chậm nhất (assumeRole validates... / region optional) | 1819 ms / 1759 ms | không test nào trên 1000 ms |
| ExportProfileModal, chậm nhất | không đo trước | 525 ms |
| SettingModal, chậm nhất | không đo trước | 463 ms |
| WarningIcon | không đo trước | 4 test pass |

Trước sửa, ConnectModal.auth có 16 test trên 1000 ms (15 test 1,0-1,8 s).

## 10 lần chạy cả bộ FE dưới tải (20 tiến trình tải, PID tạo bởi tôi, đã dừng hết, còn lại 0)
| Lần | Bốn nhóm F2 | Toàn bộ | Thời gian |
|---|---|---|---|
| 1 | đạt | 1 fail ngoài nhóm | 172 s |
| 2-10 | đạt | 5636/5636 | 159-187 s |

Fail ngoài bốn nhóm (không tự sửa): lần 1, `src/test/pages/sql/utils/sqlFormat.test.ts` > formatEditorSql > "formats the whole document when nothing is selected", 7380 ms (vượt timeout 5 s; có vẻ do import động `sql-formatter` lần đầu khi máy tải). Các lần 2-10 đạt.

## Điều còn mở
- Test `sqlFormat` ở trên chập chờn dưới tải, ngoài phạm vi F2: cần thêm vào R5 hoặc sửa riêng (đề xuất: nạp trước module trong `beforeAll`, không tăng timeout).
- `biome check` báo `biome.json` `$schema` 2.6.6 lệch CLI 2.6.11 (F1 sẽ sửa); biome vẫn định dạng được file test.
- RG-F1-01 chưa làm ở lượt này.

## Báo cho planner
- Plan F2 bước 2 nói "test trên 1,5 giây" nhưng chỉ ConnectModal.auth có; ba file Setting* không có test nào gần ngưỡng. Đã không sửa chúng để khỏi đổi thừa.
- Có thêm test ngoài bốn nhóm chập chờn (sqlFormat), xem trên.
