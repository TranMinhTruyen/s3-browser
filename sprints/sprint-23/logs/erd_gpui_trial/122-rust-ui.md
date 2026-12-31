# 122 rust-ui: build lại exe để thử tay (2026-12-31)

Chỉ build, không sửa nguồn/test/plan, không đo, không lệnh git ghi.

| Lệnh | Kết quả |
|---|---|
| `cargo build --release --locked --target x86_64-pc-windows-msvc` (tools/erd-gpui-trial) | đạt, không warning |
| `go tool wails3 task tools:erd-gpui-trial` | đạt |
| `go tool wails3 task windows:build` | đạt (frontend, bindings, dll: up to date) |

- `tools/erd-gpui-trial/target/x86_64-pc-windows-msvc/release/erd-gpui-gallery.exe` 08:51:36
- `tools/erd-gpui-trial/target/x86_64-pc-windows-msvc/release/erd-gpui-trial.exe` 08:51:36
- `build/bin/erd-gpui-trial.exe` 08:51:36 (sha256 trùng bản trong target)
- `build/bin/S3Browser.exe` 08:58:23
