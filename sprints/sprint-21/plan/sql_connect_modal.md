# Plan SP-21/sql_connect_modal (R8)

- Hợp đồng dùng: `plan.md` §4.2.5 (method Go, `ConnectDbInput`, nhánh lỗi), §4.4 nhóm R8 (key i18n). Không có message code, event, migration mới.
- Câu trả lời liên quan: Q15=B (có Test connection), Q16=A (profile mạng không lưu mật khẩu → Connect từ danh sách mở modal Connect điền sẵn), Q17=A (Save password không tick sẵn); quyết định R8 ở `plan.md` §3.
- Tách từ `origin/SP-21/release` sau khi PR branch 3 (`mongo_redis_connect`) đã merge: code dựa trên `Provider` 7 giá trị, `validateConfig`/`profileParams` có `mongodb`, `redis`, nhãn `usernameOptional` của branch 3.
- Hiện trạng và nơi gọi: `investigation.md` "Điều tra bổ sung #2" mục 2.1–2.3 (gọi tắt **IB2**); không chép lại ở đây.

## Task native (rust-native)
không có

## Task backend (go-backend)

### B7: Kết nối và thử kết nối bằng thông tin nhập trong modal (R8)
- Mục tiêu: Go nhận thông tin nhập tay (kể cả mật khẩu không lưu), kết nối rồi tạo profile, hoặc kết nối profile đã lưu bằng mật khẩu nhập (Q16), và thử kết nối rồi đóng (Q15).
- File:
  - `models/db/db_profile_input.go` (sửa)
  - `models/alias.go` (sửa)
  - `internal/modules/db/submodule_conn_mng.go` (sửa)
  - `internal/modules/db/submodule_profile_mng.go` (sửa)
  - `internal/modules/db/module.go` (sửa)
  - `internal/handlers/db_handler.go` (sửa)
- Bước thực hiện:
  1. `db_profile_input.go`: thêm struct `ConnectDbInput` đúng như `plan.md` §4.2.5 (field, json tag, doc comment). `alias.go`: thêm `ConnectDbInput = db.ConnectDbInput` kèm comment "ConnectDbInput tái xuất db.ConnectDbInput." đặt cạnh `DbProfileRefInput`.
  2. `submodule_conn_mng.go` → `profileParams` (:121-148): tách phần dựng tham số thành `func (m *submoduleConnMng) configParams(provider string, cfg models.DbProfileConfig) (openParams, error)` gồm nguyên `switch` provider hiện có (sqlite; nhánh mạng với database rỗng → `defaultDatabases`, `sslMode` rỗng → `defaultSslMode`; provider khác → `errUnsupported`), **không** giải mã mật khẩu. `profileParams(profile)` còn lại: `parseConfig` → `configParams(profile.Provider, cfg)` → giải mã `profile.Secret` (khối :140-144 giữ nguyên, chỉ chạy khi provider khác sqlite). Hành vi `profileParams` không đổi (RG-B7-01).
  3. `submodule_conn_mng.go` → `connect` (:224-236): chuyển khối giữ kết nối thành `func (m *submoduleConnMng) attach(profileId string, connId uint64, p openParams)`: khoá `mu`, nếu `m.mains[profileId]` đã có (raced) thì sau khi mở khoá gọi `closeConns(connId)`; không thì ghi `mainConn{connId, params: p}` và `dbs` khi `multiDatabase`. `connect` gọi `m.attach(profileId, connId, p)` ở đúng vị trí cũ. Không đổi gì khác trong `connect`.
  4. `submodule_profile_mng.go`: thêm `func (m *submoduleProfileMng) inputParams(ctx context.Context, in models.ConnectDbInput) (openParams, *sqlc.DbProfile, error)`:
     - `in.Profile.Id == ""`: `cfg, err := validateConfig(in.Profile.Provider, in.Profile.Config)` (lỗi trả nguyên, là `errInvalidConfig`) → `p, err := m.conns.configParams(provider, cfg)` → provider khác sqlite thì `p.Password = in.Profile.Secret` → trả `(p, nil, nil)`.
     - `in.Profile.Id != ""`: `stored, err := m.q.SelectDbProfileById(ctx, in.Profile.Id)` (lỗi bọc `fmt.Errorf("%w: %w", errLoadProfile, err)` với biến mới `errLoadProfile = errors.New("load db profile failed")`) → `p, err := m.conns.profileParams(stored)` → provider khác sqlite và `in.Profile.Secret != ""` thì `p.Password = in.Profile.Secret` (mật khẩu nhập thay mật khẩu đã lưu) → trả `(p, &stored, nil)`. Bỏ qua `Name/Color/Provider/Config` của input.
  5. `submodule_profile_mng.go`: thêm hàm generic `func paramsFail[T any](ctx context.Context, logger *slog.Logger, output models.Output[T], in models.ConnectDbInput, err error) models.Output[T]`: đầu tiên `logCallFailure(ctx, logger, "prepare db connection failed", err, "profileId", in.Profile.Id, "provider", in.Profile.Provider)` (không log `openParams`, không log secret); rồi ánh xạ: `isCallCanceled(ctx)` → `output.ThrowError()` (im lặng); `errors.Is(err, errInvalidConfig)` → `nameMessage(DBE010, in.Profile.Name, err.Error())`; `errors.Is(err, errUnsupported)` → `models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE001, err.Error())`; còn lại (tải hồ sơ, đọc config, giải mã) → `DBE012` cùng dạng.
  6. `submodule_profile_mng.go`: thêm `func (m *submoduleProfileMng) connectInput(ctx context.Context, in models.ConnectDbInput) models.Output[models.DbProfileOutput]`, trình tự:
     1. `ctx, cancel := withCallContext(ctx, m.app.Context(), metaTimeout)`; `defer cancel()`.
     2. `p, stored, err := m.inputParams(ctx, in)`; lỗi → `return paramsFail(ctx, m.logger, output, in, err)`.
     3. `stored != nil` và `m.conns.mainOf(stored.ID)` đã kết nối → `return m.saved(output, *stored, stored.Name)` (không mở thêm).
     4. `connId, err := m.conns.open(ctx, p)`; lỗi → `logCallFailure(...)`, `return failCall(ctx, output, err, metaTimeout, map[string]any{"path": p.Path})` (DBE016 cho mạng, lỗi SQLite như `connect`, DBE015 quá hạn, huỷ im lặng). Không ghi DB app.
     5. `isCallCanceled(ctx)` (modal đóng trong lúc mở) → `m.conns.closeConns(connId)`, `return output.ThrowError()`.
     6. Hồ sơ mới (`stored == nil`): `secret := ""`, `in.SavePassword` thì `secret = in.Profile.Secret`; `created := m.create(models.DbProfileInput{Name, Color, Provider, Config của in.Profile, Secret: secret})`; `!created.Result` → `m.conns.closeConns(connId)`, `return created` (DBE010 sẵn có). Thành công → `m.conns.attach(created.Body.Id, connId, p)`, `return created`.
     7. Hồ sơ có sẵn: `in.SavePassword && in.Profile.Secret != "" && stored.Provider != providerSqlite` → `sealed, err := m.seal(in.Profile.Secret)` rồi `row, err := m.q.UpdateDbProfileById(m.app.Context(), sqlc.UpdateDbProfileByIdParams{ID, Name, Color, Provider, Config: stored.Config, Secret: sealed})` (mọi field khác lấy từ `stored`); lỗi (seal hoặc update) → `closeConns(connId)`, `ThrowError(nameMessage(DBE010, stored.Name, err.Error()))`; thành công → `stored = &row`. Sau đó `m.conns.attach(stored.ID, connId, p)`, `return m.saved(output, *stored, stored.Name)`.
  7. `submodule_profile_mng.go`: thêm `func (m *submoduleProfileMng) testInput(ctx context.Context, in models.ConnectDbInput) models.Output[bool]`: bước 6.1, 6.2, 6.4 như `connectInput` (không kiểm "đã kết nối": luôn mở kết nối thử riêng); mở được → `m.conns.closeConns(connId)`, `Body = true`. Không ghi DB app, không đụng `mains`, bỏ qua `SavePassword`.
  8. `module.go`: thêm sau `ConnectDb` hai method public có doc comment: `ConnectDbWithInput(ctx, input models.ConnectDbInput) models.Output[models.DbProfileOutput]` → `m.profileMng.connectInput(ctx, input)`; `TestDbConnection(ctx, input models.ConnectDbInput) models.Output[bool]` → `m.profileMng.testInput(ctx, input)`.
  9. `db_handler.go`: thêm sau `ConnectDb` hai handler mỏng cùng chữ ký `plan.md` §4.2.5.
  10. Sinh lại bindings (`plan.md` §6); kiểm `ConnectDbWithInput`, `TestDbConnection` trong `frontend/bindings/S3Browser/internal/handlers/dbhandler.ts` và class `ConnectDbInput` trong `@wails/S3Browser/models`.
- Dùng lại: `validateConfig`, `create`, `seal`, `saved`, `nameMessage` (submodule_profile_mng.go:96,187,130,213,125); `open`, `closeConns`, `mainOf`, `failCall`, `withCallContext`, `isCallCanceled`, `logCallFailure` (submodule_conn_mng.go, submodule_native_mng.go); mẫu S3 `connectAction` (IB2 2.1).
- Hiệu năng: không chạm đường nóng; một lần `open` (timeout `metaTimeout` 30 s), mở xong mới ghi DB app.
- Hành vi cũ phải giữ: `ConnectDb`/`connect` theo profile id (RG-B7-01, RG-B7-02); `CreateDbProfile`/`UpdateDbProfileById` và quy tắc secret của `prepare` (RG-B7-03).
- Không được làm: không đổi `DbProfileRefInput`, `ConnectDb`, `prepare`, `validateConfig`, `create`, `update`; không thêm message code; không log `openParams`, `in.Profile.Secret`; không đóng kết nối khi đang giữ `mu`; không thêm event (`EventConnectSaveProfile` của S3 không dùng: FE cập nhật store từ `Body`).
- Tiêu chí xong: test Go tạm (bảng Case mới, dòng B7) pass; `ConnectDbWithInput` với mật khẩu sai trả DBE016 và `SelectAllDbProfile` không thêm hàng; đúng mật khẩu, `savePassword=false` → hàng mới `secret` NULL, `mains[id].params.Password` = mật khẩu nhập.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)

### F16: Action store và dữ liệu form cho chế độ Connect (R8)
- Mục tiêu: FE gửi `ConnectDbInput` và cập nhật store bằng profile Go trả về.
- File:
  - `frontend/src/pages/sql/stores/dbProfileStore.ts` (sửa)
  - `frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts` (sửa)
- Bước thực hiện:
  1. `dbProfileStore.ts`: import binding `ConnectDbWithInput`, type `ConnectDbInput` (`@wails/S3Browser/models`). Thêm vào `DbProfileAction` (sau `connectDbProfile`, doc comment "Kết nối bằng thông tin nhập trong modal Connect; Go tạo profile mới hoặc dùng profile `input.profile.id`. Trả về false nếu thất bại, bị huỷ hoặc profile đang bận."): `connectWithInput: (input: ConnectDbInput, signal?: AbortSignal) => Promise<boolean>`.
  2. Cài đặt: hàm trong `task`: `const output = await callIPC(ConnectDbWithInput, [input], { signal })` → `signal?.aborted` → `void get().loadDbProfiles()` (huỷ tới sau bước `create` của Go thì profile đã nằm trong DB app) rồi `return false` → `!output` → `false` → `set(state => { state.dbProfiles[output.id] = fromOutput(output, true) }, undefined, \`${SCOPE}/connectWithInput\`)` → `true`. `input.profile.id` khác rỗng → chạy `task` qua `runExclusive(input.profile.id, task)` (chặn trùng với `connectDbProfile`); rỗng → gọi `task()` trực tiếp. `saveDbProfile`, `connectDbProfile` không đổi.
  3. `dbProfileSchema.ts`: `DbProfileForm` thêm `savePassword: boolean`; schema thêm `savePassword: z.boolean()`; `getDefaultDbProfileForm` và `toFormValues` đặt `savePassword: false` (Q17). `toDbProfileInput` không đổi (không gửi `savePassword`).
  4. Thêm `export const toConnectDbInput = (values: DbProfileForm, id?: string): ConnectDbInput => ({ profile: toDbProfileInput(values, id), savePassword: values.provider !== 'sqlite' && values.savePassword })`, doc comment một dòng.
- Dùng lại: `runExclusive`, `fromOutput`, `loadDbProfiles` (dbProfileStore.ts:102,89,130); `toDbProfileInput` (dbProfileSchema.ts:115).
- Hiệu năng: không chạm đường nóng.
- Hành vi cũ phải giữ: RG-F16-01, RG-F16-02.
- Không được làm: không đổi chữ ký `saveDbProfile`, `connectDbProfile`; không thêm state mới vào store.
- Tiêu chí xong: test store: `connectWithInput` id rỗng → store có profile mới `isConnected: true`; id có + đang `busy` → `false`, không gọi IPC; IPC trả `null` → store không đổi; signal huỷ → gọi `GetAllDbProfile`, trả `false`.

### F17: `DbProfileModal` chế độ Connect (R8)
- Mục tiêu: modal kết nối có Save password, Test connection, Connect cho thông tin mới (R8) và cho profile đã lưu thiếu mật khẩu (Q16).
- File:
  - `frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx` (sửa)
  - `frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/pages/sql/modals/dbProfileModal.json` (sửa)
- Bước thực hiện:
  1. Props: `DbProfileModalProps` thêm `mode?: 'profile' | 'connect'` (mặc định `'profile'`, doc: "`connect`: kết nối ngay; có `profile` thì chỉ nhập mật khẩu cho profile đã lưu"). Sửa doc comment của modal cho 4 trường hợp: tạo, sửa, connect mới, connect profile đã lưu.
  2. Biến: `const isConnect = mode === 'connect'`; `const configLocked = isConnect && !!profile`; `const connectWithInput = useDbProfileStore(s => s.connectWithInput)`; `const getSignal = useUnmountSignal()` (`@/common/hooks/useUnmountSignal`). `showKeepPassword` thêm điều kiện `!isConnect`.
  3. `onSubmitConnect(values)` (useCallback): `if (!(await connectWithInput(toConnectDbInput(values, profile?.id), getSignal()))) return;` → `toast.success(t('sqlNavbar:toast.connected', { name: values.name.trim() }))` → `mantine.handler.hide()`. Lỗi: callIPC đã hiện message (DBE010/DBE016...), modal giữ mở.
  4. `onSubmitTestConnection(values)` (useCallback): `const signal = getSignal(); const ok = await callIPC(TestDbConnection, [toConnectDbInput(values, profile?.id)], { signal }); if (!ok || signal?.aborted) return; toast.success(t('toast.testSucceeded'));` Modal giữ mở.
  5. `onClickTestConnection = useCallback(() => form.onSubmit(onSubmitTestConnection)(), [form, onSubmitTestConnection])` (chạy cùng validate với Connect, như `submitAs` của S3 ConnectModal.tsx:244-250).
  6. `<form onSubmit={form.onSubmit(isConnect ? onSubmitConnect : onSubmitProfile)}>`. Tiêu đề: `isConnect` → `title.connect`, còn lại giữ `title.edit`/`title.create`.
  7. `configLocked` thêm vào `disabled` của: ô loại DB (`locked || configLocked`), Name, Color, Host, Port, Database, Username, SSL mode, CA file và `ActionIcon` chọn CA. Ô Password luôn bật. Nhánh SQLite không đổi (`DbProfiles` không mở chế độ connect-profile cho SQLite, F18).
  8. Ngay sau ô Password (trong nhánh provider mạng, trước SSL mode): `{isConnect && <CheckBoxInput label={t('form.label.savePassword')} key={form.key('savePassword')} {...form.getInputProps('savePassword', { type: 'checkbox' })} />}` (`@/components/inputs/CheckBoxInput`). SQLite không có ô này.
  9. Footer: nút Cancel giữ nguyên bên trái. Bên phải: `isConnect` → `<Group gap="xs" wrap="nowrap" miw="0">` gồm `<Button type="button" loading={form.submitting} onClick={onClickTestConnection}>{t('form.button.testConnection')}</Button>` rồi `<Button type="submit" loading={form.submitting}>{t('common:button.connect')}</Button>`; không connect → nút Create/Save cũ.
  10. i18n 7 ngôn ngữ theo `plan.md` §4.4 nhóm R8 (namespace `dbProfileModal`).
- Dùng lại: `CheckBoxInput`, `Button`, `useUnmountSignal`, `toConnectDbInput` (F16), toast `sqlNavbar:toast.connected` (sqlNavbar.json, dùng ở DbProfiles.tsx:93), key `common:button.connect`.
- Hiệu năng: không chạm đường nóng (modal không lazy, không thêm chunk).
- UI 3 cỡ: checkbox nhãn ngắn, xuống dòng khi hẹp (không ép rộng); 3 nút footer dùng wrapper `Button` tự co và ellipsis, group phải `wrap="nowrap"` + `miw="0"` để không tràn ngang modal `size="lg"` ở large; mọi khoảng cách dùng token/rem như phần còn lại của modal.
- Hành vi cũ phải giữ: RG-F17-01 (tạo), RG-F17-02 (sửa, keep-password, lock khi đang kết nối).
- Không được làm: không đổi layout/nhãn của chế độ tạo/sửa (không có Save password, không có Test connection ở đó); không đổi phần branch 3 thêm (nhãn `usernameOptional`, mô tả database Mongo/Redis); không dùng lại `ConnectModal` S3; không lazy hoá modal.
- Phụ thuộc: F16.
- Tiêu chí xong: mở `DbProfileModal.show({ mode: 'connect' })` → tiêu đề "Connect to database", Save password bỏ tick, nút Test connection + Connect; chọn SQLite → không có Save password; Connect thành công → toast "Connected to <name>", modal đóng; Test connection thành công → toast "Connection test succeeded.", modal mở; `show({ mode: 'connect', profile })` → mọi ô trừ Password/Save password bị khoá.

### F18: Nút Connect trên thanh SQL và Connect profile thiếu mật khẩu từ danh sách (R8, Q16)
- Mục tiêu: nút PlugZap mở modal Connect; Connect từ danh sách profile mạng không có mật khẩu đã lưu mở modal điền sẵn.
- File:
  - `frontend/src/pages/sql/navbar/SqlHeaderButtonGroup.tsx` (sửa)
  - `frontend/src/pages/sql/navbar/DbProfiles.tsx` (sửa)
- Bước thực hiện:
  1. `SqlHeaderButtonGroup.tsx`: thêm `onClickConnect = useCallback(() => { void DbProfileModal.show({ mode: 'connect' }); }, [])`; nút PlugZap (:26) `onClick={onClickConnect}`. Nút Import (:34) giữ `notifyNoBackend`. Sửa doc comment (:10): chỉ còn nhập profile chờ backend.
  2. `DbProfiles.tsx` → `onClickConnect` (:89-96): giữ dòng guard :92; ngay sau đó thêm `if (profile.provider !== 'sqlite' && !profile.hasSecret) { void DbProfileModal.show({ profile, mode: 'connect' }); return; }` (modal tự toast khi kết nối xong); còn lại giữ dòng :93. Deps không đổi. Áp cho mọi đường gọi `onClickConnect` (double click, menu Connect, nút trên item); `SqlTabDetail.tsx:140`, `useSqlRunner.ts:82` không đổi (Q16 chỉ nói danh sách).
- Dùng lại: `DbProfileModal` (đã import ở DbProfiles.tsx, dùng tại :121).
- Hiệu năng: không chạm đường nóng.
- Hành vi cũ phải giữ: RG-F18-01, RG-F18-02, RG-F18-03.
- Không được làm: không đổi `sqlToast.ts`, `DbProfileItem.tsx`, `SqlTabDetail.tsx`, `useSqlRunner.ts`, menu Export/nút Import.
- Phụ thuộc: F17.
- Tiêu chí xong: bấm PlugZap → `DbProfileModal.show` nhận `{ mode: 'connect' }`, không toast no-backend; double click profile PG `hasSecret: false` → `show({ profile, mode: 'connect' })`, không gọi `ConnectDb`; PG `hasSecret: true` hoặc SQLite → `ConnectDb` như cũ.

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| B7 | go-tester | `submodule_profile_mng_regression_test.go`, `submodule_conn_mng_regression_test.go` (tạm, xoá sau khi chạy); DB app SQLite file tạm đã migrate, native thay thế ghi lại lời gọi `open`/`close` và trả `connId` hoặc lỗi `openFailed` | `connectInput` mới: postgres `savePassword=false` → hàng mới `secret` NULL, `Body.HasSecret=false`, `mains[id].params.Password`=nhập, `dbs` có database đăng nhập; `savePassword=true` → `HasSecret=true`, giải mã ra mật khẩu nhập; host rỗng → DBE010 `{name}`, không gọi `open`; `openFailed` → DBE016 `{database,host,port}`, không thêm hàng; ctx huỷ sau `open` → `close(connId)`, `Result=false`, không message, không thêm hàng; `create` lỗi (DB app đã đóng) → `close(connId)`, DBE010; sqlite mới → không secret dù `savePassword=true`. `connectInput` có id: profile PG không secret + mật khẩu nhập, `savePassword=false` → hàng không đổi, `params.Password`=nhập; `savePassword=true` → hàng có secret, `Name/Config` không đổi; đã kết nối → không gọi `open`, `Body` = profile; id không tồn tại → DBE012; `Secret` rỗng với profile có secret → dùng secret đã lưu. `testInput`: thành công → `open` rồi `close` cùng `connId`, `Body=true`, `mains` không đổi, không thêm hàng; `openFailed` → DBE016; profile có id → dùng config đã lưu + mật khẩu nhập |
| F16 | react-tester | `test/pages/sql/stores/dbProfileStore.test.ts`, `test/pages/sql/modals/dbProfile/dbProfileSchema.test.ts` | `connectWithInput`: id rỗng thành công/`null`; id có thành công (đặt `hasSecret` theo body), đang busy, `busy` được xoá sau khi xong; signal huỷ → `loadDbProfiles`; `toConnectDbInput` PG `savePassword` true/false, sqlite `savePassword=true` → `false`, kèm `id`; form mặc định `savePassword: false` |
| F17 | react-tester | `test/pages/sql/modals/dbProfile/DbProfileModal.test.tsx` | chế độ connect mới: tiêu đề, checkbox bỏ tick, có/không có checkbox theo provider, nút Test connection + Connect; Connect thành công → `ConnectDbWithInput` nhận `{profile, savePassword}`, toast, đóng; thất bại → modal mở; tên trùng → V000013, không gọi IPC; Test connection thành công/thất bại/huỷ khi đóng modal (không toast); connect profile đã lưu: ô bị khoá, chỉ Password + Save password bật, gửi `profile.id`; 3 cỡ: footer `wrap="nowrap"` |
| F18 | react-tester | `test/pages/sql/navbar/SqlHeaderButtonGroup.test.tsx`, `test/pages/sql/navbar/DbProfiles.test.tsx` | PlugZap → `DbProfileModal.show({ mode: 'connect' })`; Import vẫn toast no-backend; Connect (double click, menu) profile PG/MySQL `hasSecret: false` → `show({ profile, mode: 'connect' })`, không `ConnectDb`, không toast; profile đang kết nối/busy → không mở modal |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-B7-01 | go-tester | `profileParams`/`configParams`/`attach` qua `Module.ConnectDb` | profile postgres database rỗng có secret; profile mysql không secret; profile sqlite; native thay thế trả `connId` | `ConnectDb({profileId})`; gọi lần 2; chạy 2 `connect` song song cùng id | `open` nhận `database:"postgres"`, `password` giải mã, sqlite không `password`; `Body=true`, `mains[id]` có `dbs`; lần 2 không gọi `open`; song song: một `mains`, kết nối thừa bị `close` |
| RG-B7-02 | go-tester | nhánh lỗi `connect` qua `Module.ConnectDb` | id không tồn tại; native trả `openFailed`; ctx huỷ | `ConnectDb` | DBE012; DBE016 `{database,host,port}`; `Result=false` không message |
| RG-B7-03 | go-tester | `create`/`update`/`prepare` qua `CreateDbProfile`, `UpdateDbProfileById` | DB app tạm | tạo PG có secret; sửa với `secret` rỗng cùng provider; sửa đổi provider | `hasSecret` true; secret cũ giữ; secret cũ xoá; host rỗng → DBE010 |
| RG-F16-01 | react-tester | `saveDbProfile`, `connectDbProfile` | mock như `dbProfileStore.test.ts` | các case sẵn có :201-259, :290-405 | pass nguyên trạng |
| RG-F16-02 | react-tester | `toDbProfileInput` | form PG, sqlite | gọi như test sẵn có | không có field `savePassword`; `secret` = mật khẩu; sqlite không `secret` |
| RG-F17-01 | react-tester | `DbProfileModal.show()` (tạo) qua `SqlHeaderButtonGroup` nút Create | — | mở, điền PG, Create | tiêu đề Create, không checkbox Save password, không nút Test connection, footer Cancel/Create; `CreateDbProfile` gọi, toast created |
| RG-F17-02 | react-tester | `DbProfileModal.show({ profile })` (sửa) qua `DbProfiles` menu Edit | PG `hasSecret: true`; profile đang kết nối | sửa, lưu mật khẩu trống | mô tả keep-password; `ConfirmModal` C000001; `UpdateDbProfileById` với `secret: ''`; đang kết nối thì loại DB bị khoá |
| RG-F18-01 | react-tester | `SqlHeaderButtonGroup` | như test sẵn có | Create, Import, Refresh, thứ tự 4 nút | Create → `show()` không tham số; Import → toast no-backend; Refresh → `loadDbProfiles`; aria-label 4 nút đúng thứ tự |
| RG-F18-02 | react-tester | `DbProfiles.onClickConnect` qua double click, menu Connect | PG `hasSecret: true`; SQLite; profile đã kết nối; profile busy | Connect | `ConnectDb [{profileId}]`, `isConnected` true, toast "Connected to <name>"; đã kết nối/busy → không gọi gì |
| RG-F18-03 | react-tester | `connectDbProfile` qua `SqlTabDetail`, `useSqlRunner` | như test sẵn có | chọn profile/chạy query chưa kết nối | vẫn gọi `ConnectDb` (không mở modal) |

- Test cũ phải pass nguyên trạng: `test/pages/sql/stores/dbProfileStore.test.ts`, `test/pages/sql/modals/dbProfile/dbProfileSchema.test.ts`, `test/pages/sql/navbar/DbProfileItem.test.tsx`, `test/pages/sql/navbar/DbProfilesTree.test.tsx`, `test/pages/sql/utils/sqlToast.test.tsx`, `test/pages/sql/components/SqlTabDetail*.test.tsx`, `test/pages/sql/hooks/useSqlRunner.test.tsx`, `test/pages/s3/modals/connect/ConnectModal*.test.tsx`; `DbProfileModal.test.tsx` mọi case tạo/sửa.
- Test cũ được phép sửa theo plan:
  - `test/pages/sql/navbar/SqlHeaderButtonGroup.test.tsx:40-48` (`it.each(['Connect','Import database profile'])`): tách; case Connect cũ "toast no-backend, không `DbProfileModal.show`" → mới "`DbProfileModal.show({ mode: 'connect' })`, không toast" (R8); case Import giữ assert cũ.
  - `test/pages/sql/navbar/DbProfiles*.test.tsx`: case Connect profile mạng qua danh sách (`DbProfiles.test.tsx:155-163`, `:372-379` và case khác cùng dạng) mà fixture không có mật khẩu đã lưu: chỉ đặt `hasSecret: true` cho profile trong phần chuẩn bị, assert giữ nguyên (Q16). Fixture `pgProfile` có `hasSecret` mặc định nào: chưa xác minh.
  - `DbProfileModal.test.tsx`, `dbProfileSchema.test.ts`: case so sánh nguyên object `DbProfileForm` (mặc định/`toFormValues`) → thêm `savePassword: false`.

## Checklist verifier
- [ ] coverage include: `frontend/src/pages/sql/stores/dbProfileStore.ts`, `frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts`, `frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx`, `frontend/src/pages/sql/navbar/SqlHeaderButtonGroup.tsx`, `frontend/src/pages/sql/navbar/DbProfiles.tsx`.
- [ ] Binding: thêm `ConnectDbWithInput`, `TestDbConnection` (dbhandler.ts) và `ConnectDbInput` (models); binding cũ không đổi chữ ký (`ConnectDb` vẫn nhận `DbProfileRefInput`).
- [ ] Go: `go build ./...`, `go vet ./...`, golangci-lint; go-tester chạy `go test -count=1 -race -cover ./internal/modules/db/...` (B7 + RG-B7-01..03); không còn `*_test.go` tạm.
- [ ] Rust: không đổi, không chạy `cargo test`.
- [ ] Không có message code mới; 4 key i18n R8 đủ 7 ngôn ngữ.

## Verify Playwright
- Kịch bản: [verify/sql_connect_modal/scenario.md](../verify/sql_connect_modal/scenario.md), spec `verify/sql_connect_modal/verify.spec.mts`; case: VF-SCM-01..08 (auto-ui; VF-SCM-08 khung thấp 1280x500), VF-SCM-M1..M2 (manual); Docker profile: `db` (postgres, cho VF-SCM-02..04).

## Checklist review
- [ ] bất biến: mọi nhánh lỗi sau khi `open` thành công (huỷ, `create` lỗi, cập nhật secret lỗi) đều `closeConns(connId)`, không rò kết nối; `closeConns` gọi ngoài `mu`; `attach` là chỗ duy nhất ghi `mains` cho cả `connect` và `connectInput`.
- [ ] bất biến: không log `openParams`, `Secret`, `Password`; secret chỉ ghi DB app qua `seal` khi `SavePassword` (Q17) và provider mạng; `testInput` không ghi DB app, không đụng `mains`.
- [ ] bất biến: `connectInput` với id bỏ qua config/name/provider của input; chỉ cập nhật cột secret của hồ sơ.
- [ ] FE: `connectWithInput` chạy qua `runExclusive` khi có id; signal huỷ → không `set`, chỉ `loadDbProfiles`; Test connection kiểm `signal?.aborted` trước toast; mọi hàm mới trong component bọc `useCallback`.
- [ ] hành vi cũ phải đọc lại: RG-B7-01..03, RG-F16-01..02, RG-F17-01..02, RG-F18-01..03.
- [ ] rủi ro: race `connect` và `connectInput` cùng id (đã xử lý trong `attach`); chế độ tạo/sửa của modal không đổi nhãn/nút.
- [ ] không được đổi: `DbProfileRefInput`, `ConnectDb`, `prepare`, `validateConfig`, `submodule_query_mng.go`, `pages/s3/**`, `sqlToast.ts`, `DbProfileItem.tsx`, `SqlTabDetail.tsx`, `useSqlRunner.ts`, `internal/pkg/db/**`.

## Tiêu chí xong của branch
- [ ] Chế độ SQL: bấm Connect (PlugZap) → modal "Connect to database"; nhập PostgreSQL (Docker test-env) sai mật khẩu → lỗi DBE016, modal mở, danh sách không thêm profile; đúng mật khẩu, không tick Save password → toast "Connected to <name>", profile mới đang kết nối, không lưu mật khẩu.
- [ ] Test connection đúng → toast "Connection test succeeded.", không thêm profile; sai → lỗi DBE016.
- [ ] Double click profile vừa tạo (sau Disconnect) → modal Connect điền sẵn, chỉ nhập mật khẩu; tick Save password → kết nối, lần sau Connect từ danh sách kết nối thẳng không mở modal.
- [ ] SQLite: Connect bằng file từ modal, không có Save password; profile SQLite trong danh sách Connect thẳng như cũ.
- [ ] Nút Create/Edit profile hoạt động như trước (không có Save password, không có Test connection).
