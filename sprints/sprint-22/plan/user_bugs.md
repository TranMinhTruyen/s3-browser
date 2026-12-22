# Plan SP-22/user_bugs (R3)

- Câu trả lời liên quan: Q3=A, Q4=A, Q16=A (huỷ PostgreSQL không được thì lệnh kế báo lỗi, giữ kết nối)
- Hợp đồng dùng chung cần đọc thêm: không có

## Thứ tự chạy
- Tuần tự: N1 (rust-native → rust-tester) → B1 (go-backend → sinh bindings → go-tester) → F1 → F2 → react-tester. F1 cần binding của B1; B1 chạy sau N1 vì test Go dùng DLL vừa build.

## Hiện trạng và bảng tác động
Căn cứ: `investigation.md` §3; `investigation/bs-2.md` mục 2.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `CancelTarget::send`, `PgInterrupt`, `CancelGate` | `rust/src/drivers/postgres/mod.rs:312-494` | thêm cờ và gửi lại | high | RG-N1-01 | `postgres.rs`, `postgres_cancel_race.rs`, `unit/drivers/postgres/mod.rs` |
| `Held::abandon`, `PgActor::ready`, `execute`, `commit_planned` | `rust/src/drivers/postgres/actor.rs:305-335,367-373,458-487,589-731` | hành vi nhánh huỷ | high | RG-N1-01, RG-N1-03 | như trên, `postgres_commit.rs` |
| `Driver::ready`, `run` | `rust/src/drivers/actor.rs:97-101,241-249` | chữ ký, nhánh lỗi | medium | RG-N1-02 | mọi driver; `unit/drivers/actor.rs` |
| `Cmd::reject_cancelled` | `rust/src/drivers/mod.rs:119-135` | tách hàm `reject` | low | RG-N1-02 | `unit/drivers/mod.rs` |
| `DbProfileConfig` | `models/db/db_profile_input.go` | thêm field | low | RG-B1-01 | bs-2 mục 2 |
| `validateConfig`, `create`, `update`, `connectInput`, `savePassword` | `internal/modules/db/submodule_profile_mng.go` | hành vi (cờ mới) | medium | RG-B1-01, RG-B1-02 | bs-2 mục 2 |
| `connect` | `internal/modules/db/submodule_conn_mng.go:220-253` | hành vi nhánh lỗi | medium | RG-B1-03 | bs-2 mục 2 |
| `connectProfile` | `pages/sql/utils/connectProfile.ts:14` | hành vi | medium | RG-F1-01 | §3 |
| `connectDbProfile` | `pages/sql/stores/dbProfileStore.ts:200-207` | nhánh lỗi | low | RG-F1-01 | bs-2 mục 2 |
| `addTab` (S3) | `pages/s3/stores/tabListStore.ts:114-127` | chặn ở 100 | low | RG-F2-01 | §3 |
| `formatFileSize` | `common/utils/stringUtils.ts:91-96` | hành vi sát ngưỡng | low | RG-F2-02 | §3 (7 nơi dùng) |
| `loadDatabases`, `loadSchemaNames` | `pages/erd/stores/erdStore.ts:263-290` | hiện toast | medium | RG-F2-03 | §3 |
| `isSecureIssuerUrl` | `pages/s3/modals/connect/connectSchema.ts:24-35` | siết validate | low | RG-F2-04 | §3 |

## Quyết định kỹ thuật
- Cờ `noPassword` nằm trong cấu hình JSON của profile, không cần migration. Nó chỉ do backend ghi; giá trị FE gửi lên bị bỏ qua.
- Mọi driver mạng trả cùng DBE016 khi sai mật khẩu và khi server tắt, nên không phân biệt hai trường hợp: kết nối thẳng thất bại thì xoá cờ, lần sau hỏi lại. Server tắt tạm thời thì người dùng chỉ phải bấm Connect thêm một lần với ô trống.
- ERD: danh sách schema lỗi riêng trong khi danh sách database tải được thì không có toast; ô chọn vẫn hiện schema hiện tại và lượt nạp sơ đồ tự báo lỗi. Chấp nhận vì hai lượt dùng cùng kết nối nên hầu như cùng lỗi.
- Mất yêu cầu huỷ PostgreSQL: `send` phải mở connection mới, lỗi nối hoặc quá 5 giây thì bị bỏ im lặng, nên lệnh kế xếp hàng sau câu cũ tới khi câu đó chạy hết — căn cứ: `postgres/mod.rs:332-357`. Phát hiện bằng **kết quả**, không bằng việc gửi: sau một lần huỷ, gửi câu rỗng trên chính connection đó; có phản hồi nghĩa là connection đã rảnh. Cách này đúng cả khi yêu cầu tới proxy rồi bị bỏ, và cả khi server nhận yêu cầu lúc không có câu nào chạy (khả năng huỷ rơi giữa Parse và Execute: chưa kiểm, không có bằng chứng).
- Gửi lại an toàn: chỉ gửi khi câu rỗng chưa có phản hồi, và lệnh kế chỉ chạy sau khi câu rỗng xong **và** `CancelGate` đã chờ hết các yêu cầu đã gửi. Yêu cầu muộn vì vậy chỉ trúng câu cũ hoặc câu rỗng. Rủi ro còn lại như hiện nay: yêu cầu quá 5 giây bị bỏ socket mà vẫn tới server sau đó.
- Không tự thay connection như SQL Server: PostgreSQL không dừng câu khi client đóng TCP (chỉ nhận ra khi ghi ra socket), và lý do huỷ thất bại chính là không mở được connection mới.
- Lệnh không đi sau một lần huỷ thì không gửi câu rỗng: không thêm lượt đi về nào ở luồng thường.
- MySQL/MariaDB: `kill_query` (`mysql/mod.rs:246-259`) cũng bỏ qua im lặng lỗi nối và quá 5 giây, nhưng có chặn dưới: câu không dừng trong 10 giây thì connection bị đánh dấu hỏng và lệnh sau báo lỗi, không treo. Không sửa ở sprint này.
- Profile chưa từng kết nối và không có mật khẩu đã lưu vẫn mở modal (tiêu chí "vẫn hỏi").

## Hợp đồng giữa các lớp
### Rust ↔ Go
Không đổi method, params, mã lỗi. Lệnh kế sau một lần huỷ không thành công trả lỗi cấp request `sqlError` với message: `the previous statement could not be cancelled and is still running on the server; try again or reconnect` (đi đường lỗi `sqlError` sẵn có, không sửa Go).

### Go ↔ Frontend (binding, model, event)
`models/db/db_profile_input.go`, `DbProfileConfig` thêm field cuối:
```go
NoPassword bool `json:"noPassword,omitempty"` // mạng; backend ghi: lần kết nối gần nhất thành công với mật khẩu trống
```
Binding TS: `config.noPassword?: boolean`. Không đổi handler.

### Key i18n mới
| Namespace | Key | en | Placeholder |
|---|---|---|---|
| `tabLayout` (`pages/s3/tabLayout.json`) | `toast.tabLimit` | At most {{max}} tabs can be open. Close a tab to open a new one. | `max` |

## Task native (rust-native)
### N1: Không để mất yêu cầu huỷ PostgreSQL (R3)
- Mục tiêu: huỷ không tới server thì được gửi lại; không được nữa thì lệnh kế báo lỗi thay vì treo.
- File (sửa): `rust/src/drivers/postgres/mod.rs`, `rust/src/drivers/postgres/actor.rs`, `rust/src/drivers/actor.rs`, `rust/src/drivers/mod.rs`
- Bước thực hiện:
  1. `drivers/mod.rs`: thêm `Cmd::reject(self, e: DbError)` với các nhánh của `reject_cancelled`; `reject_cancelled` gọi `self.reject(common::cancelled())`.
  2. `drivers/actor.rs`: `Driver::ready` trả `DbResult<()>` (mặc định `Ok(())`). `run`: `ready` trả lỗi thì `running.done()`, `cmd.reject(e)`, `continue`.
  3. `CancelGate` thêm `unsure: AtomicBool` (có yêu cầu huỷ mà chưa chắc câu cũ đã dừng). Thêm `mark_unsure()`, `take_unsure()` (= `swap(false)`). `PgInterrupt::interrupt` gọi `mark_unsure()` trước `send`; `track` **không** bật cờ (lần gửi lại trong `ensure_idle` cũng đi qua `send`, bật ở `track` sẽ thêm một câu rỗng thừa sau mỗi lần phục hồi). Tách phần spawn của `PgInterrupt::interrupt` thành `CancelGate::send(&self, target: &CancelTarget, handle: &Handle)` để dùng lại ở bước 4.
  4. `Session::ensure_idle(&self, cancel) -> DbResult<()>` (đặt trong `postgres/actor.rs`), toàn bộ nằm trong `select!` `biased` với `cancel.cancelled()`:
     - `gate.settle()`; rồi `unsure.swap(false)`: đang `false` thì trả `Ok`.
     - Tạo một future `client.simple_query("")`, giữ và poll lại đúng future đó suốt vòng lặp.
     - Lặp: chờ câu rỗng tối đa `IDLE_WAIT` = 1 giây. Có phản hồi (kể cả lỗi của server như `57014`) → `gate.settle()` rồi trả `Ok`. Chưa có và đã quá `RECOVER_TIMEOUT` = 10 giây từ lúc bắt đầu → bật lại cờ, trả lỗi `SQL_ERROR` với message ở hợp đồng. Chưa có và còn hạn → `gate.send(...)`, `gate.settle()`, lặp tiếp.
     - Lệnh đang chờ bị huỷ → bật lại cờ, trả `Ok` (lệnh tự trả `cancelled` như hiện nay). Yêu cầu huỷ đang bay vẫn nằm trong `gate`.
     - `client.is_closed()` → trả `Ok`, để lệnh báo lỗi mất connection như cũ.
     Cờ bị tắt **trước** khi gửi câu rỗng để một lần huỷ tới trong lúc chờ bật lại nó mà không bị ghi đè.
  5. `PgActor::ready` gọi `ensure_idle`.
  6. `Held` giữ thêm `gate: Arc<CancelGate>`. `abandon`, nhánh `cancel_safe`: sau `target.send().await` chờ đọc bỏ tối đa `CANCEL_DRAIN` = 2 giây, chưa hết thì `gate.mark_unsure()` và trả về; `ensure_idle` của lệnh kế lo phần còn lại. Nhánh không huỷ được giữ `DRAIN_TIMEOUT` 30 giây và không bật cờ.
  7. `execute`: sau `held.abandon().await` của câu không phải câu cuối thì gọi `ensure_idle`; lỗi thì thêm `statement_error` cho câu đó và dừng script.
  8. `commit_planned`, nhánh `CANCELLED`: bọc `tx.rollback()` trong `timeout` 2 giây. Câu cũ chưa dừng thì `ROLLBACK` vẫn nằm trong hàng đợi của connection, actor trả `cancelled` ngay và lệnh kế đi qua `ensure_idle`.
  9. Sửa doc comment của `CancelGate`, `ready`, `send` và phần "Huỷ" ở đầu `postgres/actor.rs` theo hành vi mới.
- Hiệu năng: huỷ thành công thì lệnh kế chỉ thêm một lượt đi về; không có huỷ thì không thêm gì.
- Hành vi cũ phải giữ: RG-N1-01, RG-N1-02, RG-N1-03.
- Không được làm: gửi lại câu SQL của người dùng; huỷ câu không huỷ được khi bỏ cursor trong transaction; sửa driver khác ngoài chữ ký `ready`; thêm crate.
- Tiêu chí xong: mọi case N1 ở mục Test đạt; `cancelled` vẫn trả ngay cho lệnh bị huỷ.

## Task backend (go-backend)
### B1: Nhớ server không cần mật khẩu (R3)
- Mục tiêu: backend ghi và xoá cờ `noPassword` đúng lúc.
- File: `models/db/db_profile_input.go` (sửa), `internal/modules/db/submodule_profile_mng.go` (sửa), `internal/modules/db/submodule_conn_mng.go` (sửa)
- Bước thực hiện:
  1. Thêm field theo hợp đồng. `validateConfig`: nhánh provider mạng **không** chép `NoPassword` từ input (luôn `false`); nhánh sqlite cũng vậy.
  2. Thêm method `setNoPassword(stored sqlc.DbProfile, value bool) (sqlc.DbProfile, error)`: giải mã cấu hình, trả `stored` ngay khi giá trị không đổi, ngược lại ghi bằng `UpdateDbProfileById` với `m.app.Context()` (không nhận ctx của lời gọi), mọi cột khác giữ nguyên (cùng cách `savePassword`), và trả row vừa ghi. Bất biến "ctx huỷ không đổi dữ liệu" do nơi gọi giữ: kiểm `isCallCanceled`/`ctx.Err()` trước khi gọi.
  3. `connectInput`, provider khác sqlite, sau khi mở kết nối thành công: `noPassword := p.Password == ""`, với `p.Password` là mật khẩu thực tế đã dùng. Profile mới: sau `create` thì gọi `setNoPassword`. Profile đã lưu: gọi `setNoPassword` sau `savePassword`. Lỗi ghi cờ chỉ log `Warn`, không làm hỏng kết nối. Output trả về dựng từ row `setNoPassword` trả (mang giá trị cờ mới).
  4. `update` (sửa profile): giữ cờ đang lưu khi provider, host, port, username không đổi và không có mật khẩu mới; ngược lại `false`.
  5. `connect(profileId)`: khi `open` lỗi, profile đang có cờ và `ctx.Err() == nil` thì `setNoPassword(false)` bằng context của app, rồi trả lỗi như cũ.
  6. `TestDbConnection` không ghi cờ.
- Hành vi cũ phải giữ: RG-B1-01, RG-B1-02, RG-B1-03; mã DBE016, DBE012 và `SavePassword` như cũ.
- Không được làm: log mật khẩu; đổi câu SQL hay sqlc.
- Tiêu chí xong: Redis không mật khẩu: nhập tay kết nối thành công → `SelectAllDbProfile` có `"noPassword":true`; đặt mật khẩu cho server rồi `ConnectDb` → DBE016 và cờ mất.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)
### F1: Kết nối thẳng khi server không cần mật khẩu (R3)
- Mục tiêu: không mở modal ở lần kết nối sau.
- File (sửa): `frontend/src/pages/sql/utils/connectProfile.ts`, `frontend/src/pages/sql/stores/dbProfileStore.ts`
- Bước thực hiện:
  1. `connectProfile`: điều kiện mở modal thành `provider !== 'sqlite' && !profile.hasSecret && !profile.config.noPassword`.
  2. `connectDbProfile`: khi `ConnectDb` trả `null` và profile đang có `config.noPassword`, đặt `config.noPassword = false` trong store. Toast lỗi do `callIPC` hiện như cũ.
- Hành vi cũ phải giữ: RG-F1-01.
- Tiêu chí xong: kết nối, ngắt, kết nối lại Redis không mật khẩu → lần hai không có modal; server từ chối → toast DBE016, bấm lại thì modal mở.

### F2: Bốn lỗi nhỏ ở S3 và ERD (R3)
- Mục tiêu: sửa giới hạn tab, dung lượng, toast đôi, issuer URL.
- File (sửa): `frontend/src/pages/s3/stores/tabListStore.ts`, `frontend/src/common/utils/stringUtils.ts`, `frontend/src/pages/erd/stores/erdStore.ts`, `frontend/src/pages/erd/components/ErdPickers.tsx`, `frontend/src/pages/s3/modals/connect/connectSchema.ts`, `frontend/src/locales/<7 ngôn ngữ>/pages/s3/tabLayout.json`
- Bước thực hiện:
  1. `tabListStore.ts`: `export const MAX_S3_TABS = 100` (chú thích: khớp `maxTabs` ở `submodule_tab_mng.go`). `addTab`: đủ 100 thì `toast.warning(i18n.t('tabLayout:toast.tabLimit', { max: MAX_S3_TABS }))` và trả về, không đổi state.
  2. `formatFileSize`: chọn đơn vị sau khi làm tròn. Với mỗi bậc KiB, MiB: nếu `Number((size / đơn vị).toFixed(2)) < 1024` thì dùng bậc đó, ngược lại lên bậc kế. Byte giữ nguyên dạng; GiB là bậc cuối.
  3. `erdStore.loadSchemaNames(id, showMessage = true)`: `fetchSchemaNames` nhận `showMessage && tab.status !== 'loading'`. `ErdPickers` effect thứ hai gọi `loadSchemaNames(tabId, !(isMultiDatabase && isProfileConnected))`: khi `loadDatabases` cũng chạy thì chỉ nó báo lỗi kết nối. `ErdToolbar` không đổi vì `load` đã đặt `loading` trước khi `loadSchemaNames` chạy.
  4. `isSecureIssuerUrl`: đưa phép kiểm `\` trong phần authority lên trước nhánh `https:`, áp dụng cho cả hai giao thức.
- Hành vi cũ phải giữ: RG-F2-01 tới RG-F2-04.
- Tiêu chí xong: tab thứ 101 → một toast, số tab vẫn 100; `1024*1024-1` → `1.00 MiB`; quay lại tab ERD lỗi khi tab chưa biết mất kết nối → đúng một toast (unit test); đã nhận sự kiện ngắt → không quá một toast (VF-UBG-04); `https://host\path` → form báo lỗi ngay.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N1 | rust-tester | `rust/tests/postgres_cancel_lost.rs` (tạo), qua proxy TCP trong test: connection đầu chuyển tiếp, các connection sau theo chế độ đặt sẵn | (a) connection huỷ đầu tiên bị đóng ngay, lần sau chuyển tiếp: huỷ `pg_sleep(60)` → `cancelled`, `select 1` đúng và xong trước 30 giây; (b) connection huỷ đầu tiên bị giữ im (quá 5 giây), lần sau chuyển tiếp → như (a) |
| N1 | rust-tester | như trên | (c) mọi connection huỷ bị đóng: lệnh kế trả `sqlError` đúng message trước khi câu cũ xong; mở lại proxy → lệnh sau chạy được, bảng `temp` và `SET` của phiên còn |
| N1 | rust-tester | như trên | (d) đang chờ như (c) mà huỷ lệnh kế → `cancelled` ngay; mở lại proxy → lệnh sau chạy được |
| N1 | rust-tester | như trên | (e) bỏ cursor chậm, yêu cầu huỷ đầu bị mất → lệnh kế đúng; (f) script có câu chậm bị cắt trang rồi `select 3` → có kết quả của câu cuối |
| N1 | rust-tester | như trên | (g) Commit bị chặn bởi khoá dòng của connection khác, huỷ khi yêu cầu huỷ bị mất → `cancelled`; mở lại proxy, nhả khoá → dữ liệu không đổi, lệnh kế chạy được |
| N1 | rust-tester | như trên | (h) sau mỗi lần phục hồi, 20 câu `pg_sleep(0.05)` liên tiếp → không câu nào bị huỷ nhầm |
| N1 | rust-tester | `unit/drivers/actor.rs`, `unit/drivers/mod.rs` | `ready` trả lỗi → lệnh nhận đúng lỗi, `running` được gỡ, lệnh sau vẫn chạy; `reject` trả lỗi cho từng loại `Cmd` |
| B1 | go-tester | `connectInput` | mật khẩu trống thành công → cờ `true`; có mật khẩu → `false`; mở lỗi → không tạo profile |
| B1 | go-tester | `connect` | có cờ, mở lỗi → DBE016, cờ xoá; có cờ, ctx huỷ → cờ giữ |
| B1 | go-tester | `update` | đổi tên → cờ giữ; đổi host, port, username, hoặc nhập mật khẩu → cờ mất; input gửi `noPassword:true` → bị bỏ qua |
| F1 | react-tester | `connectProfile`, `connectDbProfile` | có cờ → không mở modal; lỗi → cờ local `false` |
| F2 | react-tester | `tabListStore.addTab` | tab 100 được, tab 101 bị chặn |
| F2 | react-tester | `formatFileSize` | `1024*1024-1` → `1.00 MiB`; `1024**3-1` → `1.00 GiB`; `1024*1023` → `1023.00 KiB`; `1023` → như cũ |
| F2 | react-tester | `ErdPickers`, `erdStore.loadSchemaNames` | cả hai lượt tải lỗi → 1 toast; profile không có trong danh sách đã kết nối, chỉ tải schema chạy và lỗi → 1 toast |
| F2 | react-tester | `isSecureIssuerUrl` | `https://a\b`, `https:\\a` → `false`; `https://a/b?c=\` → như cũ |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N1-01 | rust-tester | `postgres.rs`, `postgres_cancel_race.rs` | Docker, `S3B_REQUIRE_DB=1` | huỷ, huỷ lặp, huỷ trong transaction, bỏ cursor | đạt nguyên trạng; không huỷ nhầm câu sau |
| RG-N1-02 | rust-tester | vòng `run` qua driver khác | SQLite, MySQL, SQL Server, MongoDB, Redis | chạy bộ test sẵn có | đạt nguyên trạng |
| RG-N1-03 | rust-tester | `postgres_commit.rs` | Docker | commit, lỗi giữa chừng, huỷ | rollback và kết quả như cũ |
| RG-B1-01 | go-tester | `module.CreateDbProfile`, `UpdateDbProfileById` | DB app tạm | tạo, sửa từng provider | cấu hình lưu đúng, không có `noPassword`; SQLite không có field mạng |
| RG-B1-02 | go-tester | `module.ConnectDbWithInput` | SQLite file tạm; Redis Docker | `savePassword` bật, tắt | secret lưu, không lưu như cũ |
| RG-B1-03 | go-tester | `module.ConnectDb` | profile có secret, cổng đóng | kết nối | DBE016 với `database`, `host`, `port`; profile không đổi |
| RG-F1-01 | react-tester | `connectProfile` | `hasSecret` đúng/sai, sqlite | gọi | mở modal chỉ khi mạng và không có secret, không có cờ |
| RG-F2-01 | react-tester | `TabStrip` + `tabListStore` | 1 tab | thêm, đóng, sắp xếp | như cũ |
| RG-F2-02 | react-tester | `formatFileSize` | giá trị test sẵn có | gọi | như cũ |
| RG-F2-03 | react-tester | `erdStore` | load thành công và lỗi lần đầu | mở tab mới | trạng thái và toast như test sẵn có |
| RG-F2-04 | react-tester | `connectSchema` | URL hợp lệ https, http localhost | validate | như cũ |

- Test cũ phải pass nguyên trạng: toàn bộ `rust/tests/*.rs`, `test/pages/s3/stores/tabListStore.test.ts`, `test/common/utils/stringUtils.test.ts`, `test/pages/erd/**`, `connectSchema.test.ts`, `test/pages/sql/utils/connectProfile.test.ts`, trừ case dưới.
- Test cũ được phép sửa theo plan: driver giả trong `rust/tests/unit/drivers/actor.rs` và test gọi `ready` (chỉ kiểu trả về), test dựng `Held` hay `CancelGate` trực tiếp (chỉ field mới); case trong `stringUtils.test.ts` hoặc `connectSchema.test.ts:670-682` đang khoá đúng giá trị lỗi (`1024.00 KiB`, https có `\` hợp lệ): cũ → mới (R3); `test/pages/erd/components/ErdPickers.test.tsx` case "loads the databases of a connected multi-database profile, and the schemas when unknown": **react-tester** đổi đúng dòng assert `loadSchemaNames` từ `(erdTabId())` thành `(erdTabId(), false)` (theo F2 bước 3), trước khi giao react-frontend; react-frontend không sửa test.
- Lệnh test Go của `internal/modules/db` (go-tester, go-backend, verifier): `go test -tags portable ./internal/modules/db/...`, không `-race` (theo `memory/pitfalls.md` mục `[test]` về `-tags portable`).

## Checklist verifier
- [ ] `cargo test --workspace` với Docker `db`, `mssql`, `S3B_REQUIRE_DB=1`; `postgres_cancel_lost` và `postgres_cancel_race` chạy 10 lần đều đạt.
- [ ] package Go: `internal/modules/db`, chạy kèm `-tags portable` (không `-race`); binding `DbProfileConfig` có `noPassword`.
- [ ] coverage include: các file FE ở F1, F2.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-UBG-01 | R3 | Bấm thêm tab S3 tới 100, bấm thêm lần nữa → toast giới hạn, vẫn 100 tab | auto-ui | không cần |
| VF-UBG-02 | R3 | MongoDB không mật khẩu: kết nối qua modal với ô trống, ngắt, kết nối lại → nối thẳng, không modal | auto-ui | `db` |
| VF-UBG-03 | R3 | PostgreSQL không lưu mật khẩu: kết nối lại → modal vẫn hỏi | auto-ui | `db` |
| VF-UBG-04 | R3 | ERD PostgreSQL 2 tab: ngắt kết nối ở cửa sổ chính, chuyển tab rồi quay lại → không quá một toast lỗi; 0 toast kèm dòng "The connection is closed..." là đạt. Đường toast kép (tab chưa biết mất kết nối) không tái hiện được qua UI, do case F2 `ErdPickers`/`erdStore.loadSchemaNames` ở mục Test phủ | auto-ui | `db` |
| VF-UBG-05 | R3 | Form OIDC nhập issuer có `\` → lỗi ngay dưới ô, nút Connect không gửi | auto-ui | không cần |
| VF-UBG-06 | R3 | PostgreSQL: chạy `select pg_sleep(60)`, bấm Cancel, chạy ngay `select 1` → kết quả hiện trong vài giây, không toast lỗi; lặp 5 lần | auto-ui | `db` |

Server `db` nào bắt buộc mật khẩu thì e2e-writer dùng server không bắt buộc trong `test-env/docker-compose.yml`; không có thì dựng một container Redis không mật khẩu tạm và tự dừng sau khi chạy.

## Checklist review
- [ ] PostgreSQL: không đường nào gửi lệnh mới khi còn yêu cầu huỷ đang bay; cờ `unsure` không bị mất khi lệnh đang chờ bị huỷ; mọi vòng chờ có giới hạn.
- [ ] bất biến: cờ chỉ được đặt `true` sau một kết nối thành công với mật khẩu trống; không log mật khẩu; ctx huỷ không đổi dữ liệu.
- [ ] không được đổi: cách lưu secret, mã lỗi, `TestDbConnection`.

## Tiêu chí xong của branch
- [ ] Năm lỗi ở R3 không tái hiện được; yêu cầu huỷ PostgreSQL bị mất được gửi lại hoặc báo lỗi, lệnh kế không treo; profile cần mật khẩu vẫn được hỏi.
