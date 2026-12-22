# 006 react-tester — design_workspaces (bổ sung, F1–F5)
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Đã làm
- Chạy vitest toàn bộ: 11 fail, đều là test cũ mâu thuẫn plan (log 002 ghi 15; thực tế 11, `DbProfileItem.test.tsx` không fail nên không sửa).
- Sửa giá trị mong đợi (giữ thao tác):
  - `test/pages/sql/navbar/DbTreeRow.test.tsx` 3 case: icon `stroke var(--ds-muted)`; DB chưa mở/đang mở có `opacity 0.5`; DB mở không có `opacity`.
  - `test/pages/s3/navbar/ConnectionProfileItem.test.tsx` 4 case: chữ `var(--ds-ink)` (3 case); thẻ nền trung tính, `--profile-color` đúng.
  - `test/pages/s3/navbar/ConnectionProfiles.test.tsx` 3 case: chữ `var(--ds-ink)`.
  - `test/pages/sql/components/sqlEditor/sqlEditorTheme.test.ts`: chấp nhận `color-mix(...)`, cấm hex/rgb cứng.
- Xoá `test/common/theme/tintedColor.test.ts` (theo yêu cầu; hàm `tintedColor.ts` còn dùng ở `UploadPickerModal.tsx:279` cho tới khi react-frontend làm F3 bước 6, nhớ xoá `tintedColor.ts` cùng lúc để knip/coverage không báo).
- RG-F3-03: thêm case "styles "Remove selected" as a light red button..." trong `UploadPickerModal.test.tsx` (`data-variant=light`, style chứa `--mantine-color-red-light` và `-light-color`, không `color-mix`). Các ý "disabled khi chưa chọn" và "bấm bỏ đúng file đã chọn, `(n)` cập nhật" đã có sẵn và PASS (case `shows the ticked count...`, `removes the ticked files...`).

## Kết quả
- 6 file test chạy hẹp: 212 pass, 1 fail (chủ ý).
- Test còn đỏ chủ ý: `UploadPickerModal > remove files > styles "Remove selected" as a light red button using the Mantine variant colors` (code còn `tintedColor` → react-frontend làm xanh bằng `color="red"` kiểu light).
- Console: sạch (không thấy warning ở lần chạy hẹp).

## Lưu ý
- `git rm` đã được dùng để xoá `tintedColor.test.ts` nên việc xoá đã vào index (staged); không có lệnh git khác đổi cây.
- Chưa chạy `s3b-check verify` (còn 1 test đỏ chủ ý).

XONG
