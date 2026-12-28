# verifier — SP-22/design_base — vòng 20 — 2026-12-21
- Trạng thái: ĐẠT. Spec thật chạy đủ 6 test, 6 đạt (42s), không bản sao, không sửa spec.
- Hash: fe=d45a7866f24d, fetest=465537e4ab44, không đổi so với lượt 050 (rust/go/gotest/rusttest rỗng). Giữ kết quả s3b-check 050 (ĐẠT), không chạy lại; exe server build sau code cuối nên không build lại.

## Playwright (server mode, serial)
- VF-DSB-01, 03, 04: ĐẠT.
- VF-DSB-05: ĐẠT, lần đầu chạy hết 15 modal trên spec thật. Xem ảnh 02 (DateTimePickerModal: không cuộn ngang, Cancel bên trái có viền, không đỏ) và 11 (HistoryModal: nút Close chân modal có viền, không đỏ); các bước còn lại do spec kiểm bằng code (không cuộn ngang, vị trí trái, viền, không đỏ), đủ 15 ảnh.
- VF-DSB-06: ĐẠT, cả hai hộp xoá có nút Delete đỏ.
- VF-DSB-08: ĐẠT (auto, giả lập sự kiện `bucket:credential-expiring`). Ảnh out/VF-DSB-08-01.png: đúng MfaCodeModal ("Renew credentials", ô MFA code), Cancel bên trái có viền xanh, không đỏ, Renew bên phải, không cuộn ngang. Dialog hiện đúng thời điểm, không có lỗi thời điểm phát sự kiện.
- VF-DSB-02, 07: giữ MANUAL.

## Ghi chú
- scenario.md cập nhật bảng kết quả và dòng ngày. Lần này sửa bằng script thay đúng các dòng bảng (một lượt, không đổi thứ tự hay chỗ khác), không bằng `Edit`.
- Ảnh trong `out/` chứa tên profile thử nghiệm và cổng DB nội bộ của test-env; chỉ là ảnh do spec sinh, không chép vào log.
