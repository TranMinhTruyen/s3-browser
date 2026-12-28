# 012 react-tester: đo dưới tải (bản cuối)

- Tải: 20 powershell `while($true){}` (20 nhân logic), CPU tổng 100% (Get-Counter, mỗi lần đo). Đã dừng đúng 20 PID, còn 0.
- Sửa thêm: sqlFormat.test.ts dùng `import 'sql-formatter';` tĩnh (bỏ beforeAll); ConnectModal.auth.test.tsx bỏ tham số `user` thừa ở chooseProfile/chooseFiles và nơi gọi.
- biome (4 file), oxlint src/test, tsc: sạch.

## Đợt 1 (3 file, 10 lần, test lâu nhất): đều đạt 10/10
sqlFormat 157-373 ms (bản beforeAll), WarningIcon 176-261 ms, ExportProfileModal 546-1073 ms.
## Đợt 2 (bản cuối, sqlFormat + ConnectModal.auth, 10 lần): đều đạt 10/10
sqlFormat 157-374 ms; ConnectModal.auth 1583-2823 ms (giới hạn 5 s).
