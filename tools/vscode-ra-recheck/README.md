# vscode-ra-recheck

Extension nhỏ cho VS Code: khi `s3b-check recheck` ghi file `.signal` trong thư mục này, extension chạy lần lượt `rust-analyzer: Clear flycheck diagnostics` và `rust-analyzer: Run flycheck` để xoá warning cũ trong Problems.

## Cài (một lần)

1. Mở Command Palette (`Ctrl+Shift+P`), chọn **Developer: Install Extension from Location...**.
2. Chọn thư mục `tools/vscode-ra-recheck`.
3. Chạy **Developer: Reload Window**.

Cần cài sẵn extension rust-analyzer và mở VS Code ở gốc repo. Sửa `extension.js` thì chạy lại **Developer: Reload Window**.

## Dùng

Ở bất kỳ đâu trong repo:

```sh
tools/s3b-check/target/release/s3b-check.exe recheck
```
