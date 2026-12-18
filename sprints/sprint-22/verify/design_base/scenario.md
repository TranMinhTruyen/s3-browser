# Verify Playwright — SP-22/design_base

## Kịch bản

### VF-DSB-01 — Thanh tiêu đề theo theme và cỡ giao diện
- Yêu cầu: R1.
- Điều kiện trước: ứng dụng mở bằng Playwright server mode; không cần Docker.
- Các bước: lần lượt chọn theme sáng/tối và cỡ nhỏ/vừa/lớn trong Settings; áp dụng thay đổi; kiểm tra thanh tiêu đề và rê chuột lên nút đóng.
- Kết quả mong đợi: thanh tiêu đề nền đen, chữ trắng ở cả hai theme; nền nút đóng chuyển đỏ khi rê chuột, ở cả ba cỡ.
- Chế độ: `auto-ui`.
- Ảnh do spec tạo: `out/VF-DSB-01-01.png` đến `out/VF-DSB-01-06.png` (theme sáng rồi tối; mỗi theme theo thứ tự nhỏ, vừa, lớn).

### VF-DSB-02 — So sánh thanh tiêu đề của cửa sổ ERD
- Yêu cầu: R1.
- Điều kiện trước: app desktop chạy cùng profile DB thử nghiệm; Docker profile `db`.
- Checklist manual: mở profile DB, chọn `View ERD`, đặt cửa sổ ERD cạnh cửa sổ chính. So sánh chiều cao thanh tiêu đề, màu nền và kích thước nút trên hai cửa sổ; chụp cả hai cửa sổ trong cùng khung hình.
- Kết quả mong đợi: hai thanh tiêu đề có cùng chiều cao, màu nền và kích thước nút.
- Chế độ: `manual` — runner server mode không bắt được cửa sổ Wails native.
- Bằng chứng manual cần chụp riêng: ảnh hai cửa sổ cùng khung.

### VF-DSB-03 — Thanh điều hướng khi chuyển S3/SQL
- Yêu cầu: R8.
- Điều kiện trước: ứng dụng mở bằng Playwright server mode; không cần Docker.
- Các bước: chụp thanh điều hướng ở S3; chuyển sang SQL; kiểm tra nút lịch sử biến mất và Settings/nút cửa sổ nằm sát nhau; quay lại S3.
- Kết quả mong đợi: SQL không có nút lịch sử; Settings và cụm nút cửa sổ được dồn sát; nút lịch sử xuất hiện lại ở S3.
- Chế độ: `auto-ui`.
- Ảnh do spec tạo: `out/VF-DSB-03-01.png`, `out/VF-DSB-03-02.png`.

### VF-DSB-04 — Hộp thoại cài đặt chưa lưu bằng tiếng Việt
- Yêu cầu: R8.
- Điều kiện trước: ứng dụng mở bằng Playwright server mode; không cần Docker.
- Các bước: đổi ngôn ngữ Settings sang tiếng Việt và lưu; lần lượt áp dụng ba cỡ giao diện, đổi theme nhưng chưa áp dụng, rồi đóng Settings.
- Kết quả mong đợi: hộp thoại “Cài đặt chưa được lưu” hiện ở cả ba cỡ; icon và tiêu đề cùng hàng, không chồng lên nút X.
- Chế độ: `auto-ui`.
- Ảnh do spec tạo: `out/VF-DSB-04-01.png` đến `out/VF-DSB-04-03.png` (nhỏ, vừa, lớn).

### VF-DSB-05 — Bố cục 15 modal mở được từ UI server mode
- Yêu cầu: R1.
- Điều kiện trước: biến môi trường MinIO `E2E_S3_*`, Docker profiles `s3` và `db`; DB MySQL seed `demo.orders`.
- Các bước và route UI:
  1. `ConfirmModal`: mở menu ngữ cảnh của profile S3 thử nghiệm, chọn xoá và giữ modal xác nhận mở.
  2. `DateTimePickerModal`: chuyển SQL, kết nối MySQL, mở `demo.orders`, sửa ô ngày giờ `ordered_at` hàng đầu và mở nút chọn ngày giờ.
  3. `SettingModal`: mở Settings từ thanh tiêu đề.
  4. `UnsavedSettingModal`: đổi theme trong Settings rồi đóng bằng nút X.
  5. `BucketPolicyModal`: mở menu thao tác của bucket thử nghiệm, chọn sửa quyền truy cập.
  6. `CreateBucketModal`: bấm nút tạo bucket trên thanh thao tác S3.
  7. `DeleteBucketModal`: mở menu thao tác của bucket thử nghiệm, chọn xoá.
  8. `ConnectModal`: mở nút kết nối profile trên thanh profile S3.
  9. `DeleteConfirmModal`: chọn object thử nghiệm, bấm xoá object đã chọn.
  10. `DeleteResultModal`: xác nhận xoá object ở bước 9.
  11. `HistoryModal`: mở lịch sử từ thanh tiêu đề S3.
  12. `ExportProfileModal`: mở menu ngữ cảnh profile S3, chọn xuất profile.
  13. `UploadPickerModal`: bấm Upload trong tab S3 và dừng trước nút mở hộp thoại file native.
  14. `DbProfileModal`: chuyển SQL và mở nút tạo profile DB.
  15. `SqlFileChoiceModal`: thêm tab SQL, nhập nội dung vào editor, đóng tab đang sửa.
- Kết quả mong đợi: đủ 15 modal trên đều không cuộn ngang. Nút Huỷ/Quay lại nằm bên trái, có viền, không đỏ; với `HistoryModal`, kiểm nút Đóng cùng kiểu. Ở `ExportProfileModal` và `UploadPickerModal` chỉ kiểm bố cục, dừng trước hộp thoại file native.
- Chế độ: `auto-ui`.
- Ảnh do spec tạo: `out/VF-DSB-05-01.png` đến `out/VF-DSB-05-15.png`, theo đúng thứ tự modal ở trên.

### VF-DSB-06 — Màu nút xác nhận xoá
- Yêu cầu: R1.
- Điều kiện trước: biến môi trường MinIO `E2E_S3_*`, Docker profile `s3`.
- Các bước: mở xác nhận xoá bucket thử nghiệm; sau khi huỷ, mở xác nhận xoá object thử nghiệm.
- Kết quả mong đợi: nút Xoá màu đỏ và khác rõ nút Huỷ ở cả hai modal.
- Chế độ: `auto-ui`.
- Ảnh do spec tạo: `out/VF-DSB-06-01.png`, `out/VF-DSB-06-02.png`.

### VF-DSB-07 — Các modal cần hộp thoại native, thả file và cửa sổ ERD
- Yêu cầu: R1.
- Điều kiện trước: app desktop; Docker profiles `s3` và `db`; profile S3 mã hoá và nhóm file thử nghiệm.
- Checklist manual riêng từng modal:
  1. Chọn profile S3 mã hoá qua hộp thoại OS để mở `ImportPasswordModal`.
  2. Thả nhóm file thật vượt giới hạn số lượng để mở `UploadLimitModal`.
  3. Mở thao tác tạo khoá ngoại trong cửa sổ ERD native để mở `CreateForeignKeyModal`.
- Kết quả mong đợi cho từng modal: không cuộn ngang; nút Huỷ bên trái, có viền, không đỏ.
- Chế độ: `manual` — cần hộp thoại OS, thả file thật và cửa sổ Wails native.
- Bằng chứng manual cần chụp riêng: một ảnh cho mỗi modal.

### VF-DSB-08 — Modal nhập mã MFA khi profile AssumeRole sắp hết hạn
- Yêu cầu: R1.
- Điều kiện trước: môi trường thử nghiệm cấp quyền cho profile S3 AssumeRole có MFA, thông tin xác thực không tự gia hạn và thời hạn kiểm soát được.
- Checklist manual: chờ ứng dụng báo sắp hết hạn và mở `MfaCodeModal`.
- Kết quả mong đợi: modal không cuộn ngang; nút Huỷ bên trái, có viền, không đỏ. Nếu thiếu fixture/điều kiện, ghi `BLOCKED` kèm lý do.
- Chế độ: `manual` — runner hiện chưa có fixture AssumeRole sắp hết hạn.
- Bằng chứng manual cần chụp riêng: ảnh `MfaCodeModal`, hoặc ghi lý do `BLOCKED`.

## Cách chạy

Chạy từ thư mục `frontend/` sau khi verifier khởi động các Docker profile cần thiết:

```powershell
$env:E2E_DIR = '../sprints/sprint-22/verify/design_base'
node_modules/.bin/playwright test
```

VF-DSB-05 cần profile `s3` và `db`; VF-DSB-06 cần `s3`; VF-DSB-02 và VF-DSB-07 cần `db` và/hoặc `s3` như điều kiện từng case. VF-DSB-01, 03, 04 không cần Docker. Thiếu cấu hình S3 hoặc DB thì case tự động liên quan sẽ được skip với lý do.

## Kết quả

| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-DSB-01 | ĐẠT | out/VF-DSB-01-01.png, out/VF-DSB-01-02.png, out/VF-DSB-01-03.png, out/VF-DSB-01-04.png, out/VF-DSB-01-05.png, out/VF-DSB-01-06.png | vòng 17 |
| VF-DSB-02 | MANUAL | | Cần cửa sổ Wails native. |
| VF-DSB-03 | ĐẠT | out/VF-DSB-03-01.png, out/VF-DSB-03-02.png | vòng 17 |
| VF-DSB-04 | ĐẠT | out/VF-DSB-04-01.png, out/VF-DSB-04-02.png, out/VF-DSB-04-03.png | vòng 17 |
| VF-DSB-05 | KHÔNG ĐẠT | out/VF-DSB-05-01.png | Bước 2 `createDbProfile`: profile đã connected nhưng cây DB còn đóng; helper mong đợi `demo` hiện ra nhưng không thấy. Cần mở/expand profile DB trước khi mở `demo.orders`; case dừng trước DateTimePickerModal. Ảnh lỗi và trace không công bố vì chứa thông tin kết nối. Agent nên sửa: e2e-writer. |
| VF-DSB-06 | BLOCKED | | Chưa chạy: Playwright bỏ qua case này sau khi VF-DSB-05 thất bại. |
| VF-DSB-07 | MANUAL | | Cần hộp thoại OS, thả file thật và cửa sổ Wails native. |
| VF-DSB-08 | BLOCKED | | test-env không có profile AssumeRole MFA sắp hết hạn. |

Chạy ngày 2026-12-18, log: logs/design_base/042-verifier.md
