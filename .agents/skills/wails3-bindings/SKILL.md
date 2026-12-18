---
name: wails3-bindings
description: Sinh lại Wails v3 bindings TypeScript cho S3Browser bằng `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`, rồi kiểm tra frontend còn import và gọi binding đúng không. Dùng ngay sau khi sửa handler, model hay event Go, hoặc khi cần xác nhận frontend/bindings khớp với code Go.
---

# Sinh và kiểm tra Wails v3 bindings

Skill có hai phần. **Phần A** (sinh bindings) chỉ `go-backend` hoặc session chính được chạy. **Phần B** (kiểm tra) thì `verifier` cũng được chạy, nhưng **không được chạy Phần A**: nếu Phần B phát hiện bindings cũ, báo lại để `go-backend` sinh lại.

Mọi lệnh chạy ở gốc repo (trừ `tsc` chạy trong `frontend/`). Không bao giờ sửa tay `frontend/bindings/**`.

> `frontend/bindings` nằm trong `.gitignore`, nên **không dùng `git status`/`git diff` để xem binding thay đổi**: git không thấy thư mục này. Skill so sánh với bản chụp tạm (snapshot) trước khi sinh.

## Phần A: Sinh bindings

1. Đảm bảo code Go build được trước, vì generator cần parse được package:
   ```bash
   go build ./...
   ```
   Lỗi build thì dừng, sửa lỗi Go trước.
2. Trên Windows, chạy đoạn PowerShell sau để tạo snapshot riêng cho lần chạy này. Giữ đường dẫn được in ra để dùng ở Phần B, kể cả khi mở shell mới. Nếu lệnh sao chép lỗi, dừng trước khi sinh bindings.

   ```powershell
   $snapshot = Join-Path ([IO.Path]::GetTempPath()) ("s3browser-bindings-" + [guid]::NewGuid().ToString("N"))
   if (Test-Path -LiteralPath frontend/bindings -PathType Container) {
       Copy-Item -LiteralPath frontend/bindings -Destination $snapshot -Recurse -ErrorAction Stop
       Write-Output $snapshot
   }
   ```

   Trên macOS/Linux, nếu đã có bindings, tạo thư mục riêng bằng `mktemp -d` rồi sao chép `frontend/bindings` vào đó. Nếu chưa có bindings trước khi sinh, ghi nhận mọi file sinh ra là mới.

3. Sinh bindings (luôn chạy, kể cả khi nghĩ signature không đổi):
   ```bash
   go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts
   ```
   - `-ts`: sinh file `.ts`. `-clean=true`: xoá bindings cũ trước khi sinh, để binding của service/method đã xoá không còn sót lại.
   - Output: `frontend/bindings/S3Browser/<go package path>/<file>.ts`, frontend import qua alias `@wails/...` (ví dụ `@wails/S3Browser/internal/handlers/buckethandler`, `@wails/S3Browser/models/bucket`).
4. Nếu lệnh lỗi vì flag không còn hợp lệ (Wails v3 còn thay đổi), chạy `go tool wails3 generate bindings -help`, đối chiếu với https://v3.wails.io/reference/cli/ và báo lại cho người dùng flag đã đổi. **Không tự đổi sang flag khác** mà chưa báo, vì lệnh này được ghi trong `docs/conventions/go.md` (mục Lệnh) và `docs/conventions/process.md` (B4).

## Phần B: Kiểm tra frontend còn khớp

1. **Binding thay đổi** (chỉ khi có snapshot từ Phần A). Dùng đường dẫn tuyệt đối của bản sao làm `<snapshot>`. Chạy từ gốc repo.

   ```text
   git diff --no-index --no-renames --name-status -- "<snapshot>" frontend/bindings
   ```

   Mã thoát 0 là giống nhau, 1 là có khác biệt, mã khác là lỗi. Phân loại A (mới), D (xoá), M (sửa). Với file sửa, dùng `git diff --no-index -- "<snapshot>/<file>" "frontend/bindings/<file>"` để xác định hàm hoặc model đổi tên, tham số hay kiểu trả về. Khi xong, chỉ xoá bản sao tạm của lần chạy này sau khi kiểm tra đường dẫn tuyệt đối nằm trong thư mục tạm và đúng tên đã tạo. Nếu verifier chạy riêng Phần B, bỏ qua so sánh và ghi "không có snapshot".
2. **Import trỏ tới binding không tồn tại**: grep mọi đường dẫn `@wails/...` trong `frontend/src` (pattern `from '@wails/[^']+'`), rồi kiểm tra từng đường dẫn có file `frontend/bindings/<path>.ts` hoặc thư mục `frontend/bindings/<path>/` tương ứng (PowerShell dùng `Test-Path -LiteralPath`). Đường dẫn không có là lỗi.
3. **Type-check** toàn bộ frontend (chạy trong `frontend/`). `verifier` bỏ qua bước này vì `s3b-check verify` đã chạy `tsc`, dùng kết quả đó:
   - Windows: `node_modules/.bin/tsc.exe --noEmit`
   - macOS/Linux: `node_modules/.bin/tsc --noEmit`
   Không dùng `npx tsc`. Lỗi trong `bindings/` hoặc lỗi kiểu ở chỗ gọi binding là dấu hiệu Go và frontend lệch nhau.
4. **Bindings có thể đã cũ**: nếu `frontend/bindings` không tồn tại, hoặc có file Go trong `main.go`, `internal/handlers`, `internal/modules`, `models` mới hơn bindings, khả năng cao Phần A chưa được chạy:
   Trên Windows, khi thư mục bindings tồn tại, chạy PowerShell từ gốc repo.

   ```powershell
   $generated = (Get-Item -LiteralPath frontend/bindings).LastWriteTimeUtc
   Get-ChildItem -LiteralPath main.go,internal/handlers,internal/modules,models -Recurse -File |
       Where-Object { $_.Extension -eq '.go' -and $_.LastWriteTimeUtc -gt $generated } |
       Select-Object -ExpandProperty FullName
   ```

   Trên macOS/Linux dùng `find main.go internal/handlers internal/modules models -name '*.go' -newer frontend/bindings`.
   Có kết quả thì ghi "bindings có thể đã cũ" và liệt kê file.

## Giới hạn

Phần B chỉ bắt được lỗi import và lỗi kiểu. Nó **không** bắt được thay đổi về ý nghĩa (ví dụ field cùng kiểu nhưng đổi nghĩa, message code mới chưa xử lý ở frontend). Phần đó vẫn do `code-reviewer` kiểm tra.

## Kết quả trả về

```markdown
## Wails bindings
- Lệnh sinh: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG | LỖI | KHÔNG CHẠY (chỉ kiểm tra)
- tsc --noEmit: PASS | FAIL | BỎ QUA (lý do)
- Bindings cũ: KHÔNG | CÓ THỂ (danh sách file Go mới hơn)

### Binding thay đổi
| File | Loại (mới/xoá/sửa) | Hàm / model thay đổi |
|---|---|---|

### Chỗ frontend cần sửa
- [file.tsx:42](frontend/src/.../file.tsx#L42): nguyên văn lỗi tsc hoặc import tới binding đã mất. Agent nên sửa: react-frontend | go-backend
```

Không có thay đổi và tsc PASS thì ghi ngắn: "Bindings khớp, frontend không cần sửa."
