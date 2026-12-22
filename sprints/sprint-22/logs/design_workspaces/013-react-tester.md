# 013 react-tester (đỏ, vòng sửa 1)
Task F3, 2 dòng Case mới (nút huỷ transfer ds-quiet trung tính; nút bỏ file ds-quiet + data-danger).
Test thêm (4, đều FAIL trên code hiện tại, 52 test cũ PASS):
- frontend/src/test/pages/s3/transfer/TransferPanel.test.tsx: cancelAll có ds-quiet, không data-danger
- frontend/src/test/pages/s3/transfer/TransferRow.test.tsx: nút huỷ ds-quiet, không data-danger
- frontend/src/test/pages/s3/modals/upload/UploadFileList.test.tsx: remove có ds-quiet + data-danger
- frontend/src/test/pages/s3/modals/connect/fields/FilePathField.test.tsx: clear có ds-quiet + data-danger
Hành vi bấm giữ nguyên nhờ test cũ. Cascade CSS (B1) để verifier đo. Biome sạch.
