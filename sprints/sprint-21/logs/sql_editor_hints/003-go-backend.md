# go-backend — SP-21/sql_editor_hints — B6 — vòng 1 — 2026-12-14
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có.
- Cho go-tester: kiểm `submoduleConnMng.schemaMetadata` với native giả (Body JSON bằng đúng bytes native; DBE014, DBE017, DBE015; Redis `Database` rỗng không DBE017; `Schema` rỗng gửi `"schema":null`).
- Lưu ý: `tsc --noEmit` hiện báo lỗi có sẵn ở `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx(86,46)` (hai bản `@codemirror/view` trùng trong node_modules); không liên quan B6, thuộc F11/F12.
## Kết quả
- Task: B6 xong. Không có message code mới. sqlc: không cần.
- File sửa: `models/db/schema_output.go`, `models/db/query_input.go`, `models/alias.go`, `internal/modules/db/submodule_conn_mng.go`, `internal/modules/db/module.go`, `internal/handlers/db_handler.go`. Tạo: `models/db/schema_output_json.go`.
- Function đã sửa/mới: `submoduleConnMng.schemaMetadata` (mới; `dbConnOf` -> `withCallContext(metaTimeout)` -> `callNativeRaw("schemaMetadata", schemaMetadataParams{connId, *schema})` -> `Body = SchemaMetadataOutput{}.WithRaw(raw)`; lỗi qua `logCallFailure` + `failCall`), `Module.GetSchemaMetadata`, `DbHandler.GetSchemaMetadata`, `SchemaMetadataOutput.WithRaw/MarshalJSON`.
- API cho frontend: `GetSchemaMetadata(input: SchemaMetadataInput)` trong `@wails/S3Browser/internal/handlers/dbhandler`; input `{profileId, database?, schema?}` (`schema` rỗng = cả database; Redis không gửi `database`); output `Output<SchemaMetadataOutput>` = `{schemas:[{name,tables:[{name,view,columns:[{name,type,notNull,pk}],foreignKeys:[{name,columns,refSchema,refTable,refColumns}]}]}],commands:[{name,syntax,summary,group}]|null}`. Lỗi: DBE014 (chưa kết nối), DBE017 (database chưa mở), DBE015 (quá hạn), mã Rust khác qua `failCall`. Không có event mới. Model TS: `SchemaMetadataInput`, `SchemaMetadataOutput`, `MetaSchema`, `MetaTable`, `MetaColumn`, `MetaForeignKey`, `RedisCommandDoc` trong `@wails/S3Browser/models`.
## Wails bindings
- Lệnh sinh: `go tool wails3 generate bindings -f "-tags=wailsgen" -clean=true -ts`: THÀNH CÔNG (588 packages, 6 services, 76 methods, 201 models)
- tsc --noEmit: FAIL do lỗi có sẵn ở SqlEditor.tsx:86 (trùng `@codemirror/view`), không do bindings
- Bindings cũ: KHÔNG

### Binding thay đổi
| File | Loại | Hàm / model thay đổi |
|---|---|---|
| `frontend/bindings/S3Browser/internal/handlers/dbhandler.ts` | sửa | thêm `GetSchemaMetadata` |
| `frontend/bindings/S3Browser/models/db/models.ts`, `models/db/index.ts` | sửa | thêm 7 kiểu `SchemaMetadata*`, `Meta*`, `RedisCommandDoc` |
| `frontend/bindings/S3Browser/models/models.ts`, `models/index.ts` | sửa | alias các kiểu trên |

### Chỗ frontend cần sửa
- Không có chỗ cũ bị vỡ; F11/F12 dùng `GetSchemaMetadata` (react-frontend).
## Kiểm tra
- `s3b-check verify --only go --skip-tests`: ĐẠT (go vet, go build, golangci-lint, alias.go, không có `*_test.go`). Lần đầu lll 2 dòng, đã sửa.
- Log đã đọc: `001-rust-native.md`
<!-- end -->
