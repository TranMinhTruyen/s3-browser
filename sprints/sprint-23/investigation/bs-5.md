# Điều tra bổ sung #5 — menu mở ERD Rust (6 điểm của `logs/erd_gpui_trial/19-planner.md`) — 2026-12-29

`graphify update .` thành công (155/4335 file trích lại). Không build, không test.

## C1. Lấy JSON thô của `SchemaMetadataOutput`
| Dữ kiện | Vị trí |
|---|---|
| `raw json.RawMessage` không xuất; chỉ có `WithRaw(raw)`, **không có getter** | `models/db/schema_output.go:116-127` |
| `MarshalJSON` trả `raw` nếu khác nil, nên lấy JSON thô bằng `json.Marshal(out.Body)` (`Marshal` kiểm và nén lại, tức có một bản sao) | `models/db/schema_output_json.go:11-16` (tag `!wailsgen`) |
| Khi có `raw`, field `Schemas` **rỗng** (không decode): không đếm table ở Go bằng field này | `internal/modules/db/submodule_conn_mng.go:650` |
| `schemaMetadata(ctx, models.SchemaMetadataInput) models.Output[models.SchemaMetadataOutput]`: chưa kết nối/đóng DB → DBE014/DBE017; quá `metaTimeout` → DBE015 | `submodule_conn_mng.go:627-652`, `:544-574` |
| Input `{ProfileId, Database, Schema}`; `Database` rỗng = DB đăng nhập (SQLite bỏ qua), `Schema` rỗng = mọi schema. `ErdRequest`/`OpenErdInput` đã có đủ các field này | `models/db/query_input.go:13-18`, `models/db/erd_input.go:4-16` |
| Shape JSON: `schemas[].{name,tables[]}`; table `{name,view,columns,foreignKeys}`; column `{name,type,notNull,pk}` (`pk` số); fk `{name,columns,refSchema,refTable,refColumns}`; không field nào vắng | `rust/src/protocol/mod.rs:349-387` |
| Schema không có table/view nào thì **vắng** khỏi `schemas` | `protocol/mod.rs:382` |
| SQLite: tên fk `fk_<table>_<id>`, `refSchema` = `main`, `refColumns` có thể ít hơn `columns` | `rust/src/drivers/sqlite/schema.rs:226-241` |

## C2. Test chịu ảnh hưởng và key `viewErd`
| File (`frontend/src/test/pages/sql/navbar/`) | Dữ kiện |
|---|---|
| `DbProfilesErd.test.tsx` | mock factory `dbhandler` `:36-47` (binding mới phải thêm vào); `callIPC` mặc định `true` `:104`, nên lời gọi hỏi "có exe" sẽ nhận `true`; so **đúng cả danh sách menu** `:113,136,174,237`, sẽ fail nếu mục mới hiện. `:256-302` là danh sách không có View ERD |
| `DbProfilesFilter.test.tsx` | mock `:46`; `:193-194` menu node database (postgres) không đổi; `:197-198` `findByRole` name `'View ERD'` khớp đúng chuỗi, không đụng nhãn có hậu tố |
| `DbProfiles.test.tsx` (mock `:53`), `DbProfilesTree.test.tsx` (mock `:47`) | `openMenu` mở menu trên card profile (`:92`, `:290`), `dbRow` `:1151` là node database postgres `:1141`: theo code, mục ERD không hiện; factory thiếu export chỉ lỗi khi export được truy cập |

- `viewErd` ở dòng 11 của `frontend/src/locales/{en,de,ja,ru,vi,zh-CN,zh-TW}/pages/sql/sqlNavbar.json`. Test dùng chuỗi tiếng Anh, không dùng key; không spec `frontend/e2e` nào nhắc `viewErd`.
- Điểm sửa FE: `frontend/src/pages/sql/navbar/DbProfiles.tsx:3` (import), `:224-233` (`menuErd`, `onClickMenuViewErd`, `dark` từ `scheme` `:94`), `:413-417` (mục menu).

## C3. Tên, thư mục exe và mẫu task build
| Dữ kiện | Vị trí |
|---|---|
| `APP_NAME` `S3Browser`, `BIN_DIR` `build/bin` | `Taskfile.yml:4-5` |
| Dev chạy `wails3 build DEV=true` rồi `wails3 task run` → `build/bin/S3Browser.exe` | `build/config.yml:38-44`, `build/windows/Taskfile.yml:217-219` |
| Build thường: `<OUT_DIR hoặc BIN_DIR>/S3Browser.exe`; portable: `build/bin/S3Browser-portable`; debug: `S3Browser-dev.exe` | `build/windows/Taskfile.yml:83`, `:56`, `:108` |
| NSIS chỉ đóng gói exe app + 2 DLL | `build/windows/Taskfile.yml:169-184`, `build/windows/nsis/project.nsi:127-128` |
| Mẫu khai báo `tools:s3b-check` (`dir`, `sources`, `generates`, `precondition cargo`, `cargo build --release`) | `Taskfile.yml:56-70` |
| Mẫu task chép sang thư mục exe app (báo lỗi nếu file đang bị giữ) | `build/Taskfile.yml:191-204` |
| Bản thử là workspace riêng; exe `tools/erd-gpui-trial/target/release/erd-gpui-trial.exe` (đã có); cả thư mục chưa được git theo dõi; `.gitignore` bỏ `/target/`, `/out/` | `tools/erd-gpui-trial/Cargo.toml` |
| App tìm DLL cạnh exe bằng `os.Executable` | `internal/modules/db/native_windows.go:40-49` |
| `exec.Command` duy nhất hiện có; chưa nơi nào đặt `SysProcAttr`. Code syscall Windows phải ở file tag windows (CI ubuntu chạy `GOOS=windows`; mẫu cặp `native_windows.go`/`native_other.go`) | `internal/modules/bucket/submodule_download_history_mng.go:187-191` |

Chưa có task nào đưa exe thử vào `build/bin`: dev và bản build đều không tự thấy nó.

## C4. Test Go sẵn có
| Dữ kiện | Vị trí |
|---|---|
| `submodule_erd_mng.go`, `OpenErd`: **không có test**; `open` gọi thẳng `m.app.Window.NewWithOptions`, chưa fake | `submodule_erd_mng.go:18-96` |
| Fake native: `newTableHarness(t, driver)`: SQLite tạm + migration, `queryFake`, gán `mod.nativeMng.load`, gán sẵn `connMng.mains["p1"]`; không cần keyring/tag portable | `submodule_conn_mng_test.go:117-144` |
| Test `schemaMetadata` sẵn có | `submodule_conn_mng_test.go:181-205` |
| Test handler gần nhất | `internal/handlers/db_handler_test.go:19,65,76` |
| Nơi thêm method: `Module` `:160-171`, `NewModule` `:174-194`, `OpenErd` `:372-375`; handler `:128-152`; đóng app `dbModule.Close` | `internal/modules/db/module.go`, `internal/handlers/db_handler.go`, `internal/app.go:101`, `main.go:128,158` |
| **CI không chạy `go test`** (kể cả trên Windows): job Go chỉ lint, vet, build trên `ubuntu-latest` | `.github/workflows/quality.yml:26-55` |
| Mã lỗi cao nhất `DBE033`; `DBE034` còn trống | `internal/modules/db/module.go:114-115` |

## C5. Cỡ giao diện (chỉ khi Q24 = B)
- FE đọc từ `useSettingStore` (`draft.size`: small/medium/large = 14/16/18 px): `common/stores/settingStore.ts:80`, `common/hooks/useUiScale.ts:10`, `common/cnst/settingConst.ts:49-53` (dưới `frontend/src/`).
- Nguồn lưu duy nhất là `settings.json` phía Go: `common/utils/settingUtils.ts:46`, `models/setting/setting_output.go:8`.
- Bản thử đã nhận `--theme light|dark`, `--size small|medium|large` cùng giá trị (`tools/erd-gpui-trial/src/cli.rs:52-108`).

## C6. SQLite: hàng có "View ERD"
- **Đã xác minh:** node schema `main`. `dbTreeStore.ts:153` dựng cây không `flat` → `dbObjectSource.ts:95` `kind: 'schema'` → `DbProfiles.tsx:224-227`; test `DbProfilesErd.test.tsx:156-182` (`database` rỗng, `schema` `main`).

## Thêm cho task Rust đọc stdin
| Dữ kiện | Vị trí (`tools/erd-gpui-trial/src/`) |
|---|---|
| Schema hiện chỉ đến từ `generate(tables, seed)`; `--tables 0` và cờ lạ bị từ chối (exit 2); không có `windows_subsystem` (app console) | `main.rs:61`, `cli.rs:66-108` |
| Model `Schema{tables, foreign_keys}` không có field schema, chưa derive `Deserialize` (crate đã có `serde`, `serde_json`); FK có `on_delete/on_update` mà metadata không có | `schema/mod.rs:7-44` |
| FK trỏ bảng không có trong schema: không có cạnh nhưng vẫn liệt kê ở sidebar, bấm không làm gì; `refColumns` ngắn hơn thì bị cắt theo `zip` | `erd/graph.rs:41,62`, `erd/search.rs:37-55`, `erd/screen.rs:474` |
| Quy tắc bản React: lọc theo tên schema, bỏ view, `pk > 0`, ghost table, cắt theo `refColumns.length` | `frontend/src/pages/erd/utils/erdGraph.ts:36-122` |
| Hành vi `Screen` với 0 bảng: chưa xác minh (chạy thử với input rỗng) | `erd/screen.rs:99-112` |

## Dòng điều tra cũ đã sai
- `investigation/R1.md:16` ("không sửa file app"): bị thay bởi Q19/Q20.
- `investigation/bs-1.md:37`: "SQLite ... chưa xác minh" → xem C6; số dòng `DbProfiles.tsx:192-203,397-399` → `:224-233`, `:413-417`.
