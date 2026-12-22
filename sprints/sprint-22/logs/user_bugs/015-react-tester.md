# 015 react-tester, SP-22/user_bugs (bổ sung, vòng sửa 1)

- Thêm test cho nhánh chưa phủ (verifier 012):
  - connectSchema.test.ts: `a1b://localhost` (scheme có chữ số, regex dòng 28 không khớp, nhánh `?? ''` đạt được) và `http:localhost` (không có `//`, RAW_HOST_REGEX không khớp, dòng 31). Cả hai trả false.
  - dbProfileStore.test.ts: hồ sơ bị xoá trong lúc ConnectDb đang chạy rồi trả null: không tạo lại hồ sơ (nhánh `if (stored)` sai).
- Coverage: connectSchema.ts B 131/131 (100%), dbProfileStore.ts B 48/48 (100%), dòng 100%.
- `s3b-check verify --only fe --include <2 file>`: ĐẠT.
- Không có lỗi cho react-frontend (các nhánh đều đạt được, không cần đơn giản hoá).
