# go-backend — SP-21/erd_view — B9 — vòng 1 — 2026-12-15
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có (plan khớp code; `application.Void` có trong Wails v3.1.0 `pkg/application/events.go:309`, dùng được).
- Ghi chú cho planner (plan chưa nhắc):
  - `closeAll` (tắt app) KHÔNG phát `db:connection-changed`: cửa sổ đang đóng, tránh phát N event lúc shutdown.
  - `removeProfile` có hai nơi gọi: `disconnect` và `submoduleProfileMng.delete` (xoá hồ sơ); cả hai cùng phát một event (database rỗng, `connected=false`) khi hồ sơ có trong `mains`. Hồ sơ chưa kết nối thì không phát.
  - `attach` có 3 nơi gọi (connect, và hai nhánh connect-với-input trong `submodule_profile_mng.go:393,406`); cả ba đi qua `attach` nên đều phát, `raced` không phát.
  - `closeDatabase` phát cả khi đóng database đăng nhập (không có kết nối riêng), vì database đó có trong `dbs`.
  - `openDatabase` phát khi `keep`, kể cả database đăng nhập (dùng lại kết nối chính).
- Cho go-tester: xem "Điểm cần test".
## Kết quả
- Chưa sinh bindings theo yêu cầu (làm một lần sau B10). Không sửa `frontend/bindings/**`.
- File sửa: `models/db/query_input.go` (`CreateForeignKeyInput`), `models/db/schema_output.go` (`CreateForeignKeyOutput`), `models/alias.go`, `internal/modules/db/{module,events,submodule_conn_mng}.go`, `internal/handlers/db_handler.go`, `frontend/src/locales/<7>/messages/ipcMessage.json` (DBS002).
- File tạo: `models/db/event_output.go` (`DbConnectionChanged`, `DbSchemaChanged`, `DbOpenTable`), `internal/modules/setting/events.go`.
- API cho frontend:
  - `DbHandler.CreateForeignKey(ctx, CreateForeignKeyInput) Output[CreateForeignKeyOutput{sql}]`; chạy thật thành công thêm message `DBS002` (param `name`), `dryRun` không có message. Lỗi: `dbConnFail` (DBE014/DBE017), `failCall` (như schemaMetadata, param `name` = tên FK, timeout `queryTimeout`).
  - Event Go phát: `db:connection-changed` `{profileId, database, connected}`.
  - Event FE phát (Go chỉ khai báo kiểu): `db:schema-changed` `{profileId, database}`, `db:open-table` `{profileId, database, schema, table}`, `setting:applied` (`AppSettings`), `setting:sync-requested` (`application.Void`).
- Function đã sửa (cho go-tester): `submoduleConnMng.attach`, `removeProfile`, `openDatabase`, `closeDatabase` (thêm `emitConn`, kết quả trả về không đổi); mới `createForeignKey`, `emitConn`, `mainDatabase`; `Module.CreateForeignKey`, `DbHandler.CreateForeignKey`.
- s3b-check verify --only go --skip-tests: ĐẠT (vet, build, golangci-lint, alias, message 7 ngôn ngữ, i18n).
## Điểm cần test (go-tester, sau B10)
- `createForeignKey`: dryRun không có DBS002, chạy thật có DBS002 `name`; chưa kết nối -> DBE014; database chưa mở -> DBE017; lỗi native -> failCall.
- Event: `attach` phát một lần (server: database đăng nhập; SQLite: rỗng), `raced` không phát; `openDatabase` phát khi keep, không phát khi đã mở/closed/không giữ; `closeDatabase` phát khi database đang mở, không phát khi chưa mở hoặc hồ sơ chưa kết nối/SQLite; `removeProfile`/`disconnect` phát đúng một event (database rỗng, false), không phát khi chưa kết nối; `closeAll` không phát.
- RG-B9-01: connect (gồm hai lần), disconnect, openDatabase, closeDatabase, DeleteDbProfile: Output như cũ, không khoá chết (emit chạy sau `Unlock`).
## Tiến độ
- B9 xong: model, alias, message DBS002 (7 locale), events (db + setting), `createForeignKey` + `emitConn`, handler/module. verify go ĐẠT.
<!-- end -->
