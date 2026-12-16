# 005 react-frontend: D4 ARCHITECTURE 7 ngôn ngữ

- Task: D4 (`plan/sql_mode_docs.md`), theo mục "Điều chỉnh so với lúc lập plan". Trạng thái: xong (bị ngắt một lần do hạn mức, làm tiếp từ `git diff`).
- Sửa: `docs/ARCHITECTURE.md`, `docs/ARCHITECTURE.{vi,ja,zh-CN,zh-TW,ru,de}.md`. Không sửa code app, `docs/conventions/**`, xlsx; không chạy git thay đổi gì.

## Thay đổi (mỗi file, cùng cấu trúc)
- Mục 2.11 viết lại: sơ đồ luồng store -> `DbHandler` -> `modules/db` -> `s3b_db.dll`/`s3b_file.dll`; nạp 2 DLL; bảng method Rust (11 method, hàm Go gọi, driver hỗ trợ); `readOnly` DBE023; mã lỗi `s3b_file`; các `Cmd`/`Driver` trait mới; kết nối theo database/tab; commit (Mongo standalone không rollback); mục "ERD window" (cửa sổ riêng, hàng chờ `TakeErdRequests`, server mode, event giữa hai cửa sổ, elkjs Worker); "Adding a capability" theo 5 chỗ của `rust/README.md`.
- Sửa nhỏ ngoài 2.11 (nói sai rõ): dòng cây thư mục `rust/` (`registry,runtime` đã bỏ -> `context`, thêm `crates/{s3b_ffi,s3b_file}`); mục 4 "copy `s3b_db.dll`" thêm `s3b_file.dll` (bản `en` còn đổi "the DLL" thành "the DLLs").
- 7 file cùng 394 dòng, 20 heading `###`, 12 đoạn in đậm, 46 dòng bảng, 4 khối mermaid; LF.

## Đã kiểm trong code
- `rust/src/dispatch.rs` (`route`: 11 method + `__panic` debug), `rust/src/drivers/mod.rs` (`supported_by`), `rust/src/drivers/*/actor.rs` (`METHODS` từng driver; `mysql` dùng chung cho mariadb), `rust/README.md`, `rust/src/ffi.rs`, `rust/src/context.rs`, `rust/crates/s3b_file/src/dispatch.rs` (+ `protocol.rs` mã lỗi), `rust/src/protocol/mod.rs` (`READ_ONLY`), `rust/src/drivers/mongodb/commit.rs` (transaction chỉ replica set/mongos).
- `internal/modules/db/events.go`, `module.go`, `submodule_erd_mng.go` (hàng chờ `pending`, cửa sổ `erd`, `CloseErd`), `submodule_conn_mng.go`, `submodule_native_mng.go` (`errorCodeMessage`), `native_windows.go` (2 DLL), `submodule_sql_file_mng.go`; `models/db/erd_input.go`, `event_output.go`.
- `frontend/src/main.tsx` (`isErd`), `pages/erd/hooks/useErdEvents.ts`, `useFkPicker.ts`, `stores/erdStore.ts`, `utils/erdLayout.ts`; `pages/sql/SqlWorkspace.tsx`, `components/layouts/MainLayout.tsx` (nghe `db:open-table`, `db:schema-changed`, `db:connection-changed`); `stores/sqlHintStore.ts`; `bindings/events/index.ts` (`setting:*`); `build/Taskfile.yml` (copy 2 DLL).

## Code lệch tài liệu khác / chưa sửa
- `docs/ARCHITECTURE*.md` mục 3.8 (SQL mode frontend) chưa nhắc ERD, Commit, hint store; không sai nên giữ (D4 chỉ 2.11). Có thể bổ sung ở sprint sau.
- Comment `ListDatabasesOutput` ("chỉ postgres") trong `models/db/schema_output.go` đã lỗi thời (thực tế 5 driver). Không sửa (code app).

## Chưa chắc
- "Server mode không mở cửa sổ thật": theo `plan/erd_view.md` dòng 236 và cách script e2e/chụp ảnh mở trang thứ hai; chưa đọc mã Wails server mode.
- Bản dịch 6 ngôn ngữ chưa người bản ngữ duyệt. Tên "Thêm một lệnh mới" là tiêu đề mục trong `rust/README.md` (tiếng Việt), giữ nguyên trong mọi bản.
