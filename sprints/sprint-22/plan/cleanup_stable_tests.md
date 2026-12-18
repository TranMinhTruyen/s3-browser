# Plan SP-22/cleanup_stable_tests (R5, R6)

- Câu trả lời liên quan: Q3=A
- Hợp đồng dùng chung cần đọc thêm: không có

## Thứ tự chạy
- Nhóm 1 (song song): N1 → N2 → N3 (rust-native → rust-tester) ‖ F2 (react-tester) — không đụng nhau vì N1, N2, N3 chỉ ở `rust/**`, F2 chỉ ở `frontend/src/test/**`.
- Nhóm 2 (tuần tự): B1 → F1 → react-tester chạy lại toàn bộ test FE.

## Hiện trạng và bảng tác động
Căn cứ: `investigation.md` §5, §6; `investigation/bs-4.md` mục 8; `investigation/bs-5.md` mục 10.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `bench_db` (đường dẫn file tạm) | `rust/examples/db_bench/main.rs:391-409` | chỉ nội bộ | low | RG-N1-01 | bs-5 mục 10 |
| `libsqlite3-sys` | `rust/Cargo.toml` | cấu hình | low | RG-N1-02 | §6 |
| Test `cancel_while_peeking_the_next_row_is_cancelled_not_deferred` | `rust/tests/mysql.rs:520-552` | chỉ test | low | không cần: không chạm code app | bs-5 mục 10 |
| Test `abandoning_a_big_cursor_makes_the_next_command_fast` | `rust/tests/mssql.rs:617-631` | chỉ test | low | như trên | bs-5 mục 10 |
| Test có ngưỡng thời gian cứng trong `postgres.rs` (huỷ câu, bỏ cursor, mở connection) | `rust/tests/postgres.rs` | chỉ test | low | như trên | `logs/checkpoint.md` (2/40 lần fail khi máy bận) |
| File bị xoá (`App.css`, `build-dev.ps1`, `winres/`, `.hintrc`) | §6 | xoá | low | RG-F1-01 | §6 |

## Quyết định kỹ thuật
- `bench_db_*`: nguyên nhân là hai test cùng tiến trình dùng chung file `s3b_db_bench_{pid}.db`, test này xoá file của test kia. Sửa bằng tên file riêng cho mỗi lần gọi — căn cứ: `main.rs:404-409`, `:1130`, `:1156-1160`.
- `mysql.rs`: test cần phân biệt "huỷ ngay" với "chờ hết `sleep`". Kéo xa hai mốc (`sleep` 30 giây, giới hạn 15 giây) để máy chậm không làm lẫn hai trường hợp.
- `mssql.rs`: giới hạn tuyệt đối 1 giây thay bằng giới hạn tính theo số đo lấy ngay trong test, trên cùng máy và cùng tải.
- `postgres.rs`: cùng nguyên nhân với `mysql.rs`, ngưỡng cứng 1,5–10 giây quá gần thời gian mở connection khi máy bận. Người dùng chốt sửa trong branch này (2026-12-17).
- Test FE: nguyên nhân là `userEvent.type` gõ từng ký tự, mỗi ký tự render lại cả form, nên test dài vượt 5 giây khi máy tải; riêng `WarningIcon` chờ tooltip bằng một `act` rỗng. Không tăng `testTimeout`, không tăng `asyncUtilTimeout`.
- Cách tạo tải khi kiểm: chạy số tiến trình chiếm CPU bằng số nhân logic của máy (PowerShell `while($true){}`), tự dừng đúng các tiến trình đó theo process id sau khi đo.
- Handler Go có trong binding mà FE không gọi: **không xoá** trong sprint này, chỉ ghi danh sách vào log — căn cứ: đổi binding là đổi hợp đồng, R6 ghi "không đổi hành vi app".

## Hợp đồng giữa các lớp
Không đổi hợp đồng nào.

## Task native (rust-native)
### N1: Sửa nguyên nhân chập chờn của `db_bench` và ghim `libsqlite3-sys` (R5, R6)
- Mục tiêu: `bench_db` không dùng chung file giữa hai lần gọi; phiên bản `libsqlite3-sys` cụ thể.
- File: `rust/examples/db_bench/main.rs` (sửa), `rust/Cargo.toml` (sửa), `rust/Cargo.lock` (sửa, do cargo ghi)
- Bước thực hiện:
  1. `main.rs`: thêm hàm `fn temp_db_path() -> PathBuf` trả `temp_dir()/s3b_db_bench_{pid}_{n}.db`, `n` lấy từ `static NEXT: AtomicU64` (`fetch_add(1, Relaxed)`).
  2. `bench_db` nhánh `Kind::Sqlite`: danh sách số dòng rỗng thì trả `Vec` rỗng **trước** khi tạo file; ngược lại dùng `temp_db_path()`.
  3. Test `bench_db_sqlite_measures_every_row_count`: thay assert `!tmp.exists()` trên đường dẫn cố định bằng: sau khi `bench_db` trả về, không còn file nào trong `temp_dir()` có tiền tố `s3b_db_bench_{pid}_` mà lần gọi này tạo. Để biết lần gọi nào, cho `bench_db` gọi hàm con nhận đường dẫn: `fn bench_sqlite_at(path: PathBuf, args: &Args, env: &HashMap<String, String>) -> Vec<Entry>`; test gọi hàm con với đường dẫn của mình rồi assert `!path.exists()`.
  4. `Cargo.toml`: `libsqlite3-sys = "0.40"`; chạy `cargo check`, `Cargo.lock` phải giữ đúng phiên bản `libsqlite3-sys` đang có.
- Hành vi cũ phải giữ: RG-N1-01, RG-N1-02.
- Không được làm: đổi cách đo hay bảng Excel của bench.
- Tiêu chí xong: `cargo test --example db_bench` chạy 10 lần liên tiếp dưới tải đều đạt; `git diff rust/Cargo.lock` không đổi phiên bản crate nào.

### N2: Sửa hai test DB phụ thuộc thời gian (R5, người làm: rust-tester)
- Mục tiêu: hai test ở bảng tác động không còn phụ thuộc tốc độ máy.
- File: `rust/tests/mysql.rs` (sửa), `rust/tests/mssql.rs` (sửa)
- Bước thực hiện:
  1. `mysql.rs`: `sleep(3)` → `sleep(30)`; giới hạn `< 2 s` → `< 15 s`; sửa comment cho khớp số mới.
  2. `mssql.rs`: trước khi đo, trong cùng test lấy `t_conn` (thời gian `s.conn()` tạo connection thứ hai) và `t_full` (thời gian đọc hết `series_ms(100_000)` trên connection thứ hai bằng `exec_page` + `fetch` tới `done`). Đo lệnh sau khi bỏ cursor như cũ, assert `elapsed < max(1 s, 4 × (t_conn + t_full))`. Doc comment ghi lý do.
- Không được làm: đổi code driver; đổi ngưỡng của test khác trong hai file này.
- Tiêu chí xong: mỗi test chạy 10 lần liên tiếp dưới tải đều đạt với `S3B_REQUIRE_DB=1` (Docker profile `db`, `mssql`).

### N3: Sửa test PostgreSQL phụ thuộc thời gian (R5, người làm: rust-tester)
- Mục tiêu: test trong `postgres.rs` không fail vì máy bận nhưng vẫn bắt được lỗi nó canh.
- File: `rust/tests/postgres.rs` (sửa)
- Bước thực hiện:
  1. Liệt kê mọi assert so thời gian trôi qua với một hằng số, kèm điều nó canh và thời gian của trường hợp lỗi (ví dụ câu `pg_sleep(30)` chạy hết).
  2. Với từng assert, chọn cách theo điều kiện: câu chậm do test tự đặt thời gian → kéo xa hai mốc như `mysql.rs` ở N2; thời gian phụ thuộc máy (mở connection, đọc dòng) → so với số đo lấy ngay trong test như `mssql.rs` ở N2.
  3. Thông báo của assert in thời gian đo được. Doc comment ghi hai mốc và lý do.
- Không được làm: đổi code driver; bỏ assert thời gian của lệnh chạy sau khi huỷ (nó canh lỗi mất yêu cầu huỷ); thêm chạy lại khi fail.
- Phụ thuộc: N2.
- Tiêu chí xong: mỗi test đã sửa, và cả binary `postgres`, đạt 10 lần liên tiếp dưới tải với `S3B_REQUIRE_DB=1`; giới hạn mới luôn nhỏ hơn thời gian của trường hợp lỗi. Lần fail có lệnh sau huỷ chờ gần hết `pg_sleep` là lỗi driver (sửa ở branch `user_bugs`): ghi vào log kèm số đo, không nới ngưỡng.

## Task backend (go-backend)
### B1: Dọn code chết, comment sai và file thừa ở Go, Rust, script (R6)
- Mục tiêu: xoá phần không dùng ngoài frontend.
- File: `scripts/build-dev.ps1` (xoá), `scripts/winres/` (xoá), `.hintrc` (xoá), `internal/pkg/db/schemas/000001_init.sql` (sửa comment), `internal/pkg/db/schemas/000003_db_profiles.sql` (sửa comment), file Go/Rust có code chết do công cụ chỉ ra (sửa)
- Bước thực hiện:
  1. Xoá ba mục trên; grep tên của chúng trong repo (trừ `sprints/`, `memory/`) phải ra 0.
  2. Hai file `.sql`: dòng comment đầu ghi `internal/db/schemas/` → `internal/pkg/db/schemas/`. Không sửa câu SQL nào.
  3. Go: chạy `golangci-lint run ./...` và `go run golang.org/x/tools/cmd/deadcode@latest ./...`. Rust: `cargo clippy --workspace --all-targets -- -W dead_code -W unused`, rồi với mỗi `pub fn`/`pub const`/`pub struct` trong `rust/src` và `rust/crates/*/src` grep tên trong `rust/`.
  4. Xoá symbol khi có đủ: công cụ báo không dùng, grep không còn nơi dùng ngoài khai báo, không phải handler Wails, không phải hàm `#[no_mangle]`, không chỉ dùng ở build tag `wailsgen` hay feature `bench-timing`. Symbol chỉ test dùng thì giữ.
  5. Grep `TODO|FIXME|HACK` trong Go, Rust: xoá comment nói về việc đã làm xong. Giữ TODO ở `sqlToast.ts` và comment "Tạm" ở `design.css` (hai branch sau xử lý).
  6. Ghi vào log: danh sách symbol đã xoá, danh sách công cụ báo nhưng giữ lại kèm lý do.
- Không được làm: sửa `internal/pkg/db/sqlc/**`, đổi chữ ký hàm đang dùng, tách file dài.
- Tiêu chí xong: hai lệnh ở bước 3 không còn báo code chết ngoài danh sách giữ lại; `go build ./...` và `cargo build --workspace` đạt.
- Cần sinh lại bindings: không | sqlc: không

## Task frontend (react-frontend)
### F1: Dọn frontend và config (R6)
- Mục tiêu: xoá CSS, key i18n, cấu hình không dùng.
- File: `frontend/src/App.css` (xoá), `frontend/knip.json` (sửa), `biome.json` ở gốc repo (sửa), `frontend/src/locales/<7 ngôn ngữ>/**` (sửa nếu bước 3 tìm thấy key thừa)
- Bước thực hiện:
  1. Xoá `App.css`.
  2. `knip.json`: bỏ `stylelint`, `stylelint-config-standard-scss` khỏi `ignoreDependencies`. `biome.json`: `$schema` trỏ phiên bản 2.6.11.
  3. Viết script tạm trong scratchpad: lấy mọi đường dẫn key đầy đủ ở `locales/en/**/*.json`, tìm trong `frontend/src` (trừ `test/`, `locales/`) theo key đầy đủ và theo từng phần khi gọi với `keyPrefix`. Key không khớp mà thuộc nhóm ghép động thì giữ: `ipcMessage.*`, `validateMessage.*`, `authType.*`, `form.button.*`, `confirmCode.*`, `value.versioning.*`, `status.*` của `settingModal.update`, tên font, tên vùng, tên cỡ và theme. Key còn lại: grep phần cuối của key trong toàn `frontend/src`; 0 kết quả thì xoá ở cả 7 ngôn ngữ.
  4. Chạy `knip`: không báo code chết, không gợi ý cấu hình.
  5. CSS module: với mỗi class trong `*.module.css`, tìm `.<tên>` và `['<tên>']` trong file import; class không dùng thì xoá, trừ `.row*/.index*` của `DataGrid.module.css` (dùng động ở `DataGrid.tsx:333`). Class trong `style.css` không khớp selector thư viện (`sonner`, `mantine`, `cm-`, `react-flow`) và không có trong TSX thì xoá.
- Hành vi cũ phải giữ: RG-F1-01.
- Không được làm: xoá `notifyNoBackend` và `sqlNavbar:toast.noBackend` (branch `sql_profile_transfer`).
- Tiêu chí xong: `knip` sạch; app mở được cả hai chế độ, chữ đủ ở 7 ngôn ngữ.

### F2: Sửa test FE chập chờn (R5, người làm: react-tester)
- Mục tiêu: bốn nhóm test ở R5 và `sqlFormat.test.ts` đạt ổn định khi máy tải.
- File: `frontend/src/test/components/display/WarningIcon.test.tsx`, `frontend/src/test/pages/s3/modals/connect/ConnectModal.auth.test.tsx`, `frontend/src/test/pages/s3/modals/profile/ExportProfileModal.test.tsx`, `frontend/src/test/components/modals/setting/{SettingModal,SettingModalClear,SettingModalSize}.test.tsx`, `frontend/src/test/pages/sql/utils/sqlFormat.test.ts` (sửa)
- Bước thực hiện:
  1. `WarningIcon`: bỏ `act` rỗng, dùng `await screen.findByRole('tooltip')`.
  2. Ba nhóm còn lại: chạy riêng từng file khi máy rảnh với `--reporter=verbose`, liệt kê test trên 1,5 giây.
  3. Với các test đó: điền ô nhập bằng `fireEvent.change` (một lần render) ở bước chuẩn bị; giữ `userEvent.type` khi chính việc gõ là điều được kiểm. Test kiểm nhiều luồng độc lập thì tách thành nhiều `it`, giữ đủ mọi assert.
  4. Chờ sai điều kiện: thay `flush()` đứng trước một assert bằng `waitFor`/`findBy` trên chính kết quả cần thấy; chờ hàng đợi `updaterQueue` bằng `waitFor(() => expect(updaterCalls()).toHaveLength(n))`.
  5. `sqlFormat.test.ts`: test đầu tiên gọi `formatEditorSql` phải chịu chi phí import động `sql-formatter` lần đầu (đo được 7,4 giây dưới tải). Nạp trước module đó trong `beforeAll`; giữ nguyên timeout và mọi assert.
- Không được làm: xoá `it` hay assert, thêm `retry`, tăng timeout ở bất kỳ mức nào.
- Tiêu chí xong: mỗi test ở bốn nhóm ≤ 1,5 giây khi máy rảnh; chạy cả bộ FE 10 lần liên tiếp dưới tải, bốn nhóm này và `sqlFormat.test.ts` không fail lần nào. Số assert (`expect(`) mỗi file không giảm.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| N1 | rust-tester | `bench_sqlite_at`, `temp_db_path` | hai lần gọi `temp_db_path()` → hai đường dẫn khác nhau; danh sách số dòng rỗng → không tạo file |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-N1-01 | rust-tester | `bench_db(Kind::Sqlite)` | `rows=[30,60]` | chạy bench | 2 `Entry`, mỗi cái 2 lần đo, `rows` đúng, file tạm đã xoá |
| RG-N1-02 | rust-tester | driver SQLite | bộ `rust/tests/sqlite_*.rs` | chạy toàn bộ | đạt nguyên trạng |
| RG-F1-01 | react-tester | `MainLayout` | bộ test sẵn có | render S3 và SQL | đạt nguyên trạng |

- Test cũ phải pass nguyên trạng: toàn bộ `frontend/src/test/**` ngoài các file ở F2, toàn bộ `rust/tests/**` ngoài các test ở N2, N3.
- Test cũ được phép sửa theo plan: các file ở F2 (gồm `sqlFormat.test.ts`, chỉ thêm nạp trước trong `beforeAll`), hai test ở N2 và các test có ngưỡng thời gian ở N3, chỉ ngưỡng, cách chờ và cách chuẩn bị; ngữ nghĩa assert giữ nguyên (R5).

## Checklist verifier
- [ ] `cargo test --workspace`, `cargo test --example db_bench`; `mysql`, `mssql`, `postgres` với Docker và `S3B_REQUIRE_DB=1`.
- [ ] Nhật ký 10 lần chạy dưới tải của từng test ở R5 và của binary `postgres` có trong log (số lần đạt, số tiến trình tải).
- [ ] `knip` không có gợi ý cấu hình.
- [ ] `frontend/bindings/**` và `internal/pkg/db/sqlc/**` không đổi.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-CST-01 | R6 | Mở app, chuyển S3 ↔ SQL, mở Settings đổi ngôn ngữ qua 7 ngôn ngữ → không có chữ nào hiện dạng key (`a.b.c`), bố cục như trước | auto-ui | không cần |
| VF-CST-02 | R5 | Chạy lại VF-TDC-06 của sprint-21 10 lần dưới tải → đều đạt. Fail thì tìm nguyên nhân bằng trace: do cách chờ của spec thì sửa spec (chờ kết quả Commit hiện trên UI trước khi đọc lưới), do app thì báo planner | auto-ui | `db` |
| VF-CST-03 | R5 | Chạy lại VF-SEH-05 (Redis) 10 lần dưới tải, sau khi kiểm cổng Redis mở được → đều đạt | auto-ui | `db` |

## Checklist review
- [ ] bất biến: không test nào bị bỏ, bị `skip` hay chỉ tăng timeout; mỗi thay đổi test có lý do nguyên nhân; giới hạn mới ở `postgres.rs` vẫn nhỏ hơn thời gian của trường hợp lỗi.
- [ ] mỗi symbol bị xoá có bằng chứng không còn nơi dùng (log B1, F1).
- [ ] không được đổi: hành vi app, hợp đồng Go ↔ FE, câu SQL trong schema, code driver Rust.

## Tiêu chí xong của branch
- [ ] Mỗi test nêu ở R5 và binary `postgres` đạt 10 lần liên tiếp khi máy tải nặng.
- [ ] `App.css`, `build-dev.ps1`, `winres/`, `.hintrc` không còn; `knip` sạch; `s3b-check verify` đạt toàn bộ.
