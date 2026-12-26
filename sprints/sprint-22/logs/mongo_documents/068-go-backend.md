# go-backend — SP-22/mongo_documents — kiểm Wails 3.2.0 và dependency bị nâng — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### Lỗi cho react-frontend — F1 (high): `tsc --noEmit` FAIL do nâng dependency
- 4 lỗi TS2322/TS2345: `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx:145` (2 lỗi), `:151`; `frontend/src/test/pages/sql/components/sqlEditor/SqlEditor.keys.test.tsx:42`. Nguyên văn: `Types have separate declarations of a private property 'dispatchTransactions'` (hai bản `EditorView`/`KeyBinding`).
- Nguyên nhân: commit `39bab9dc` nâng `@codemirror/view` `^6.44.3` -> `^6.44.4`, nhưng `bun.lock` (bị gitignore) và `node_modules` còn bản lồng `@codemirror/autocomplete/node_modules/@codemirror/view` 6.44.3 bên cạnh bản gốc 6.44.4. Không liên quan bindings hay Wails.
- Rủi ro (chưa xác minh khi chạy): hai bản `@codemirror/view` có thể làm extension của autocomplete không được editor nhận.
- Cách sửa: gộp về một bản 6.44.4 (khử trùng lặp trong `bun.lock` rồi `bun install`), không đổi range trong `package.json`. Chưa thử.
- Tiêu chí xong: chỉ còn một thư mục `@codemirror/view` trong `node_modules`; `node_modules/.bin/tsc.exe --noEmit` PASS.

### Ghi chú cho orchestrator / verifier
- https://v3.wails.io/ trả 403 cho agent (đúng pitfall 2026-11-05): tài liệu 3.2.0 **chưa xác minh trên v3.wails.io**; đã dùng release notes https://github.com/wailsapp/wails/releases/tag/v3.2.0 và diff mã nguồn module 3.1.0/3.2.0.
- Chưa chạy app. Nên kiểm khi verify vì 3.2.0 đổi phần này: đóng app (cửa sổ chính kéo theo ERD, shutdown hook chạy đúng), mở/đóng/mở lại cửa sổ ERD, kéo thả file (upload, SQL), event lớn, server mode cho Playwright.
- `CLAUDE.md` có thay đổi chưa commit xuất hiện trong lúc tôi chạy (`v3.1.0` -> `v3.2.0` và dòng trống sau heading); không phải do go-backend.
- Đề xuất pitfall: `[frontend] [wails] [sprint-22]` nâng dependency khi `bun.lock` gitignore có thể để lại bản lồng cũ của `@codemirror/view` -> `tsc` lỗi hai kiểu; kiểm `tsc` sau mỗi lần nâng.

## Thiết kế
Không sửa code Go/SQL/locale: bản mới không làm hỏng build hay test nên không có thiết kế.

## Kết quả

### Ảnh hưởng của Wails 3.2.0 tới app
| Thay đổi | Ảnh hưởng |
|---|---|
| `DisableBounce` đổi tên `DisableOverscroll` | app không dùng |
| Shutdown hook chạy khi cửa sổ cuối đóng; cửa sổ huỷ đồng bộ khi quit (không phát `WindowClosing` ở bước này) | `app.Shutdown` chạy một lần (`performingShutdown`); hook `WindowClosing` khi người dùng đóng cửa sổ giữ như cũ |
| Lỗi/panic khi mã hoá kết quả hoặc event sang JSON trả lỗi cho lời gọi, không sập app | model có `MarshalJSON` trong `models/db` không cần sửa |
| Kết quả binding chỉ marshal để log khi bật Debug | tốt cho hiệu năng khi build thường |
| Cơ chế giao event lớn đổi (#6766) | runtime JS phải cùng 3.2.0: `node_modules` và `bun.lock` đã 3.2.0 |
| Server mode: xử lý tín hiệu/shutdown đổi | build `-tags server,portable` PASS; chưa chạy |

### Kiểm
- `go build ./...`, `-tags server,portable`, `-tags production`: PASS. `go mod tidy -diff`: không lệch.
- **Test Go** (`go test -count=1 -v -tags portable ./...`): 245 PASS / 245 (tính cả subtest), 0 FAIL, 0 SKIP. Không tag: 204 PASS, 34 SKIP (test cần `-tags portable`), 0 FAIL. Không sửa `*_test.go`.
- `s3b-check verify --only go --skip-tests`: ĐẠT

| Kiểm tra | Kết quả |
|---|---|
| File Go đổi có test | PASS |
| alias.go | PASS |
| Message code đủ 7 ngôn ngữ | PASS |
| go vet | PASS |
| go build | PASS |
| golangci-lint | PASS |

### Wails bindings
- Lệnh sinh: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG (Wails v3.2.0; 6 service, 83 method, 1 enum, 216 model, 17 event)
- tsc --noEmit: FAIL (4 lỗi do hai bản `@codemirror/view`, mục F1; không phải do bindings)
- Bindings cũ: KHÔNG (vừa sinh lại)

#### Binding thay đổi
Không có: `diff -r` giữa snapshot và bản mới giống hệt.

#### Chỗ frontend cần sửa
- Do bindings: không có.
- Do dependency: F1.
- `bun install`: máy này không cần cho `@wailsio/runtime` (đã 3.2.0, `knip` đã 6.58.0); cần thao tác cho F1. Máy khác phải `bun install` sau khi pull. `frontend/bun.lock` bị gitignore nên không commit lockfile.

### API cho frontend
Không đổi.

### File
- Sửa/tạo code: không có. `go.mod`, `go.sum`, `frontend/package.json` giữ nguyên như đầu phiên.
- Sinh lại: `frontend/bindings/**` (nội dung không đổi).
- Function đã sửa (cho `go-tester`): không có.
- **Đã rà lại**: không đổi file code nên không có gì để rà.
