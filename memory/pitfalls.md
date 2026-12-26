# S3Browser — Lỗi và bẫy đã gặp

> Chỉ `orchestrator` ghi, ở B5 của mỗi sprint (xem `CLAUDE.md` mục 7). Không tự nạp: đọc khi cần (grep theo tag). Tối đa 150 dòng, vượt thì gộp mục cũ vào "Tóm tắt cũ". Không ghi secret, endpoint thật, đường dẫn máy cá nhân. Khi mâu thuẫn với code hoặc quy ước thì code và quy ước đúng.

<!-- Cộng dồn. Mẫu: - YYYY-MM-DD [sprint-NN] triệu chứng — nguyên nhân — cách xử lý. -->

- 2026-10-27 [frontend] `npx biome` chạy sai tool — resolve nhầm sang package `biome@0.3.3` — luôn gọi `node_modules/.bin/biome(.exe)`.
- 2026-10-27 [bindings] `git status` không thấy thay đổi binding — `frontend/bindings` bị gitignore — so sánh bằng snapshot của skill `wails3-bindings`.
- 2026-10-25 [wails] API Wails v3 khác kiến thức có sẵn của model — v3 đổi nhiều so với v2/alpha — luôn tra https://v3.wails.io/ trước khi dùng.
- 2026-11-02 [minio-go] NewSTSCertificateIdentity panic nil pointer — minio-go ghi vào Transport.TLSClientConfig — newHTTPClient luôn đặt `&tls.Config{}`.
- 2026-11-02 [frontend] Nút thứ hai trong ternary bị disabled/loading — React tái dùng instance Button có useAutoLoading — đặt `key` khác nhau.
- 2026-11-02 [frontend] Lần gọi IPC đã huỷ settle muộn ghi đè state mới — thiếu kiểm abort sau await — `if (signal.aborted) return` sau callIPC.
- 2026-11-02 [test] findBy/waitFor treo khi dùng vi.useFakeTimers — chỉ giả setTimeout/clearTimeout/Date và dùng `await act(async () => {})` + getBy.
- 2026-11-02 [test] Set mức module (vd. `relogging`) phải settle hết promise trong afterEach (runtime đã mock toàn cục trong `setup.ts`).
- 2026-11-02 [test-env] MinIO TLS chờ OpenID — phải chạy Keycloak trước, nếu không thì `docker restart s3b-test-minio-tls`.
- 2026-11-02 [wails] Huỷ dialog chọn file hiện toast lỗi trên Windows — Wails trả lỗi "cancelled by user" (sentinel ở package internal) thay vì path rỗng — kiểm tra bằng `utils.IsDialogCancelled`.
- 2026-11-02 [git] Branch SP-11/auth_minio_oidc_cert có upstream trỏ origin/master — push phải ghi rõ `-u origin <branch>`.
- 2026-11-04 [bindings] Bước 4 phần B skill `wails3-bindings` báo nhầm "bindings cũ" — `find -newer frontend/bindings` so với mtime thư mục, mà mtime không đổi khi sinh lại file bên trong — so với file mới nhất trong thư mục bindings.
- 2026-11-04 [test] Báo cáo coverage `text` của vitest ẩn file đạt 100% — chỉ liệt kê file chưa đủ — thêm `--coverage.reporter=json-summary` để lấy số từng file.
- 2026-11-04 [git] Branch tách bằng `git switch -c ... origin/staging` có upstream trỏ origin/staging — push phải ghi rõ `git push -u origin <branch>`.
- 2026-11-04 [quy trình] Subagent bị harness chặn ghi `report.md` và `MEMORY.md` — session chính ghi từ nội dung orchestrator soạn.
- 2026-11-04 [quy trình] Orchestrator không nhận lời đồng ý push/PR do session chính chuyển lại — B6 chạy qua `claude --agent orchestrator` hoặc gọi thẳng `git-flow` publish.
- 2026-11-04 [git] `gh pr create` có thể lỗi HTTP 502 tạm thời — kiểm `gh pr list --head <branch> --state all` rồi mới tạo lại để tránh trùng.
- 2026-11-04 [vite] Ghi đè file bằng `git show > file` khi dev server đang chạy làm Vite cache module rỗng (lỗi "does not provide an export named ...") — ghi ra file tạm rồi move, hoặc touch lại từng file.
- 2026-11-05 [sprint-13] Policy Public trên MinIO hiện thành custom — MinIO trả policy đã chuẩn hoá (`Principal {"AWS":["*"]}`, mảng) nên DeepEqual sai — so theo ngữ nghĩa (`samePolicy`/`canonicalPolicy`).
- 2026-11-05 [sprint-13] Panic trong goroutine `errgroup` không được Wails `recover`, crash cả app (vd. `json.Unmarshal("null", &m)` rồi gán vào nil map) — code trong `g.Go` phải không thể panic, kiểm `m == nil`.
- 2026-11-05 [sprint-13] Tạo bucket AWS `us-east-1` lỗi khi profile ở region khác — request đi tới endpoint region profile — AWS thật luôn đặt `o.Region`, chỉ gửi `LocationConstraint` khi khác us-east-1.
- 2026-11-05 [sprint-13] `failCall` luôn trả `Result=false` — không dùng cho bước phụ sau khi đã tạo bucket — tự dựng message Warn, trả `Result=true` (`callIPC` vẫn chạy `resolveAction` + `toast.warning`).
- 2026-11-05 [sprint-13] `isCallCanceled` chỉ bắt `context.Canceled`, `DeadlineExceeded` vẫn trả lỗi — thao tác dài (xoá bucket) hết timeout sẽ báo message, không im lặng.
- 2026-11-05 [sprint-13] `batchDeleter` dùng chung cho xoá file/folder và xoá bucket — sửa dễ đổi hành vi cũ — giữ `deleteBatch(keys)` chuyển sang identifier không version rồi gọi `deleteIDs`; test tay xoá file/folder sau khi sửa.
- 2026-11-05 [test] Dropdown `Menu` Mantine trong jsdom bị `display: none` — truy vấn bằng `{ hidden: true }`; đóng modal có transition nên kiểm unmount bằng `waitFor`.
- 2026-11-05 [test] Component thêm prop bắt buộc làm `tsc` lỗi ở test cũ — react-tester cập nhật helper props (agent code không sửa test).
- 2026-11-05 [wails] Docs https://v3.wails.io/ trả 403 cho agent — tránh dùng API Wails mới, ghi "chưa xác minh" trong plan.
- 2026-11-05 [quy trình] Orchestrator chạy làm subagent của session chính được (gọi được agent con), nhận B3 do session chính chuyển; dừng do rate limit thì SendMessage để chạy tiếp.
- 2026-11-09 [docs] Server mode không điều khiển được hộp thoại native, kéo thả, đăng nhập OIDC ngoài, updater (bản portable) — `shots.mjs` tiêm event Wails qua `window._wails.dispatchWailsEvent` để có UI thật với dữ liệu giả.
- 2026-11-09 [quy trình] Commit/PR do người dùng tự đưa vào `SP-NN/release` có thể nằm ngoài phạm vi sprint (sprint-15: bump deps trong PR #12, bỏ macOS/Linux + đổi version ở `cedf08a`) — khi đóng sprint so `origin/staging..origin/SP-NN/release` và ghi vào report.
- 2026-11-09 [sprint-16] Đường dẫn UNC (`\\host`, `\\?\`, `\\.\`, `//host`) bị `os.Stat` có thể làm lộ NTLM qua SMB — chỉ `Stat` đường dẫn tương đối hoặc dạng ổ đĩa `X:`; `isUnsafePath` là allowlist, các dạng mạng/thiết bị bị xoá mà không `Stat`.
- 2026-11-09 [sprint-16] Cờ bỏ qua thiếu cert/key khi import quá rộng (đường dẫn vốn rỗng vẫn qua) — chỉ bỏ qua khi `certFile`/`keyFile` vừa bị xoá trống.
- 2026-11-09 [sprint-16] Ghép AAD bằng nối chuỗi với `|` mơ hồ — dùng `json.Marshal([]string{...})`.
- 2026-11-09 [sprint-16] Đếm độ dài mật khẩu bằng UTF-16 làm FE lệch backend — FE dùng `[...value].length` (code point).
- 2026-11-09 [test] v8 coverage tính sai nhánh if không có else ở cuối khối async/try (HeaderButtonGroup chỉ 87,5%) — tách hàm đồng bộ riêng.
- 2026-11-09 [test] Test Go package `profile` cần `-tags portable` (KeyManager ghi file `key` cạnh exe test) và không dùng được `-race` (không có cgo); `application.New(application.Options{})` chạy được không cần cửa sổ.
- 2026-11-09 [test] Thỉnh thoảng `ENOENT` trong `node_modules` khi tiến trình khác ghi cùng lúc — chạy lại; `WarningIcon.test.tsx` đôi khi fail khi chạy cả bộ, pass khi chạy riêng.
- 2026-11-09 [git] Branch tách từ `origin/SP-NN/release` có upstream trỏ release — push phải `git push -u origin <branch>`; `frontend/bindings` bị gitignore nên đổi branch xong phải sinh lại bindings (branch R1+R2 không có `SetUpdateOptions` của R4 cho tới khi merge).
- 2026-11-09 [quy trình] `git-flow` chế độ `branch` từ chối khi working tree có thay đổi ngoài `??` dưới `sprints/sprint-NN/` (kể cả `requirement.md` đã track bị sửa) — cần người dùng cho ngoại lệ rõ ràng.
- 2026-11-09 [docs] Sửa câu trong user guide bằng cách thay dòng làm sót câu cũ (ru dòng 167 bị lặp) và vế "kể cả khi tồn tại" đặt sai vị trí ở ja/zh — sau khi sửa 7 bản phải đọc lại từng bản; build PDF `bun run build:pdf` luôn sinh lại cả 7.
- 2026-11-09 [docs] Ảnh chụp: image `quay.io/minio/minio` kéo về bị 401 — dùng image local `minio/minio:RELEASE.2025-04-22T22-12-26Z`; `shots.mjs` không chạy riêng từng ảnh, chạy lại cả 7 ngôn ngữ rồi khôi phục các ảnh không đổi để diff gọn.
- 2026-11-09 [wails] `ChooseImportFile` và hộp thoại lưu/mở file native không chụp được ở server mode — `shots.mjs` giả bằng `page.route` theo method id đọc từ bindings lúc chạy.
- 2026-11-10 [frontend] Sửa field của instance `Bucket` trong store zustand+immer không re-render — immer không draft instance class — gán `new Bucket({...old, field})`.
- 2026-11-10 [update] Huỷ ctx trong check update có thể khôi phục kết quả của kênh cũ — chỉ khôi phục khi `m.beta == beta`.
- 2026-11-10 [test] `WarningIcon` vẫn có thể timeout khi chạy cả bộ dù đã dùng MantineProvider `env="test"`; `ConnectModal.auth`, `ExportProfileModal`, `SettingModal` cũng vậy khi máy tải — chạy lại riêng file. Verifier và code-reviewer chạy vitest song song làm test timeout — chạy tuần tự.
- 2026-11-10 [frontend] FE từng chấp nhận `\` trong authority của issuer URL mà backend từ chối — `isSecureIssuerUrl` phải khớp `utils.IsSecureUrl`.
- 2026-11-10 [docs] Chụp lại ảnh bằng `shots.mjs` làm lệch ghi chú vài pixel và ngày tạo bucket ở ảnh không liên quan — chỉ giữ ảnh có thay đổi thật, khôi phục ảnh khác bằng `git show HEAD:<path>` qua scratchpad (không dùng `git checkout`).
- 2026-11-10 [quy trình] Rate limit API làm orchestrator dừng giữa sprint — SendMessage cho nó chạy tiếp sau giờ reset; nó kiểm lại git/PR trước khi làm tiếp.
- 2026-11-16 [sprint-18] Class CSS không đổi được kích thước `CloseButton` Mantine — Mantine ghi `--cb-size`/`--cb-icon-size` inline khi truyền `size`/`iconSize` — bỏ hai prop đó rồi đặt biến trong class `.x.x`.
- 2026-11-16 [sprint-18] Chữ badge lệch 1px ở small/large — rem ra px lẻ, Chromium làm tròn viền và baseline riêng — `will-change: transform` + làm tròn padding (`badge.module.css`); đo bằng Playwright ở root 14/16/18px.
- 2026-11-16 [git] Tên branch mới trùng branch đã merge (`SP-18/review_fixes`) làm `git-flow` dừng — kiểm `git ls-remote --heads origin 'SP-NN/*'` trước khi đặt tên.
- 2026-11-16 [test] `DbProfileModal.test.tsx`, `ConnectModal.auth.test.tsx` cũng timeout khi chạy cả bộ có coverage lúc máy tải — chạy lại riêng file.
- 2026-11-17 [sprint-19] `cargo` không có trong PATH của agent — thêm `export PATH="$HOME/.cargo/bin:$PATH";` đầu mọi lệnh Rust; task build DLL tên `common:build:dll`.
- 2026-11-17 [sprint-19] DLL Rust phụ thuộc VCRUNTIME140 trên máy không cài VC++ — `.cargo/config.toml` `+crt-static`, kiểm import table.
- 2026-11-17 [sprint-19] `s3b_cancel` huỷ nhầm request mới của cùng connection — registry giữ `running` (id đang chạy) dưới lock, chỉ interrupt khi `running == id`.
- 2026-11-17 [sprint-19] Đổi profile của tab sau `CloseDbTab` làm cuộn kết quả cũ gọi `FetchRows` báo DBE004 — `detach()` ở `useSqlRunner` trước khi `setTabProfile`.
- 2026-11-17 [sprint-19] sqlx 0.9 yêu cầu `AssertSqlSafe` cho SQL động — bọc khi chạy SQL người dùng.
- 2026-11-17 [sprint-19] Máy dev đã áp migration 000003 cũ sai schema sau khi sửa migration — xoá bảng `db_profiles` hoặc `goose down` một bậc.
- 2026-11-17 [sprint-19] `copy:dll` lỗi "file in use" khi app dev đang giữ DLL — tắt app trước khi build.
- 2026-11-21 [sprint-19] `close` treo tới khi câu đang chạy xong với SQL Server/MongoDB/Redis (driver `NoInterrupt`) — `close` chỉ gọi `interrupt()` — `Registry::remove_conn(interrupt_first)` phải bật CancelSignal của mọi request của connection (lấy lock `requests` sau khi nhả `conns`).
- 2026-11-21 [sprint-19] Tách câu PG chậm O(n²) trên SQL một dòng dài (780 KB mất 30 s) — `LineIndex` duyệt lại từ đầu dòng mỗi token — dùng con trỏ tăng dần, chỉ tính offset ở token đầu câu và `;`.
- 2026-11-21 [sprint-19] `cargo test` pass dù 400+ test DB tự SKIP (in bằng eprintln, bị cargo giấu) — không có Docker — `S3B_REQUIRE_DB=1` để fail; verifier ghi số SKIP và coi là chưa xác minh.
- 2026-11-21 [sprint-19] SQL Server: `in_tx`/`cancel_safe` quét từ đầu batch dễ sai (BEGIN TRY BEGIN TRAN, SELECT; UPDATE, COMMIT giữa batch) — đọc `@@TRANCOUNT` cùng round trip `@@ROWCOUNT` (`row_count`), `opens_tran`, `has_write_keyword` quét nguyên cả batch.
- 2026-11-21 [sprint-19] Bảng tạm `##` bị xoá khi session tạo ra nó kết thúc — test đọc bảng `##` sau khi connection tạo bị thay sẽ fail — tạo bảng bằng connection `monitor` sống hết test.
- 2026-11-21 [sprint-19] Branch local `SP-19/native_db_drivers` không chứa code R3 có trong release — kiểm `git log origin/SP-19/release` trước khi verify, tách branch sửa từ origin.
- 2026-11-22 [sprint-19] Mantine 9 `Tabs` mặc định `keepMountedMode: 'activity'` huỷ effect panel ẩn, tab Data nạp lại từ trang 1 khi quay lại — đặt `keepMountedMode="display-none"` như `TabStrip`.
- 2026-11-22 [sprint-19] Effect tự mở Accordion chỉ phụ thuộc profile nên chọn tab khác cùng profile không mở lại cây đã đóng — thêm `activeTab` vào deps.
- 2026-11-22 [sprint-19] Race `CloseDbTab` với `tabConnOf` đang mở connection làm rò connection/cursor tab tới Disconnect — `closeTab` không thấy tab chưa vào `m.tabs` — theo dõi từng lần mở (`pendingOpen`), `closeTab` đánh dấu các lần mở đang chạy; không gắn cờ theo tabId vì làm hỏng lần mở mới sau `closeTab`.
- 2026-11-22 [sprint-19] Virtualizer `estimateSize = px * useUiScale()` ra px lẻ ở small/large (24,5/31,5) — làm tròn `Math.round` trong `estimateSize`; các list S3 cũ chưa làm tròn.
- 2026-11-22 [quy trình] Orchestrator báo nhầm reviewer "người dùng đồng ý hoãn C1" và một lần gọi hai agent viết code song song — chỉ báo reviewer thoả thuận người dùng đã xác nhận rõ ràng; luôn chạy agent viết code tuần tự dù việc nhỏ.
- 2026-11-22 [test] Test viết khi không có Docker mang giả định sai (assert số dòng fixture 197 vs 200; thread MariaDB còn sống sau LOAD DATA LOCAL lỗi) — chỉ lộ khi chạy với DB thật — lần đầu có Docker thì chạy `S3B_REQUIRE_DB=1 cargo test` ngay sau khi merge và sửa test, không coi SKIP là PASS.
- 2026-11-22 [qa] `docs/node_modules` không có `exceljs` nên `bun run --cwd docs evidence` không chạy được — cần `bun install --cwd docs` (theo lockfile) trước khi sinh Excel.
- 2026-11-22 [qa] Wails server mode in banner "Browser Environment Detected" (console.warn của @wailsio/runtime system.js) mỗi lần nạp trang trình duyệt, không có cờ tắt trong v3.1.0, app desktop không in — người dùng chốt lọc ở harness Playwright bằng `page.addInitScript` (chỉ nuốt đúng chuỗi banner, đếm `bannerCount`); không đổi code app.
- 2026-11-22 [test] Unit test MySQL cho `shutdown` dựa `Aborted_clients` toàn server nên fail giả nếu hai `cargo test` chạy song song — chạy tuần tự.
- 2026-11-22 [rust] `#[path]` của `mod tests;` tính từ thư mục chứa file nguồn (kể cả `mod.rs`), không phải cwd — file mới thêm `mod tests;` cần đúng số cấp `../` tới `rust/tests/unit/`; `tests/unit/main.rs` sẽ khiến cargo biên dịch thêm một target.
- 2026-11-22 [quy trình] Commit "chore(temp file)" dc5d07e đẩy thẳng vào release đã comment out deny Edit `.claude/**` và `CLAUDE.md` (người dùng sửa lại ở PR #49) — kiểm diff `.claude/**` của mọi commit người dùng đẩy thẳng vào release trước khi promote.
- 2026-11-22 [test-env] Container `s3b-db-test` mount cert từ `test-env/certs` của thư mục chạy `docker compose`; `gen-certs.sh` sinh lại cả CA (đổi cả cert MinIO) — đổi thư mục chạy thì chép cùng bộ cert rồi `up -d` lại, giữ volume.
- 2026-11-23 [frontend] Fetch all ở tab Data của profile PostgreSQL vẫn tải từng trang — mock `getMockRows` bỏ qua cờ `all` — mock phải tôn trọng mọi tham số mới của `fetchTableRows`.
- 2026-11-23 [frontend] Chữ cạnh label Checkbox Mantine `xs` lệch ~1px dù cùng `lh` — dùng checkbox không `label` + `<Text component="label" htmlFor>` cùng kiểu chữ bên cạnh.
- 2026-12-02 [ci] `quality.yml` chạy Ubuntu với `GOOS=windows` nên `go tool golangci-lint`/`go tool wails3` build thành `.exe` Windows, chạy báo "exec format error" — `go tool` dùng GOOS của môi trường — build tool với `GOOS= GOARCH=` vào `$RUNNER_TEMP` rồi chạy với `GOOS=windows` (ea2736d, vào thẳng `SP-20/release`).
- 2026-12-16 [test] [sprint-21] Spec Redis (cổng 10035) fail ở bước kết nối dù container healthy — Docker Desktop hỏng chuyển cổng, host gửi PING bị ECONNRESET — người dùng khởi động lại Docker Desktop, không sửa code.
- 2026-12-16 [frontend] [sprint-21] `await Modal.show()` treo mãi khi modal thành công — `handler.hide()` không resolve promise, chỉ đóng bằng X/Escape mới trả `cancelValue` — gọi `handler.resolve(giá trị)` trước `hide()`.
- 2026-12-16 [docs] [sprint-21] `**…。**` hoặc `**…（…）**` dính chữ CJK không hiện đậm — luật delimiter của CommonMark — đưa dấu câu ra ngoài `**`, kiểm bằng markdown-it.
- 2026-12-14 [ci] [frontend] [sprint-21] CI fail mà máy pass — `bun.lock` bị gitignore nên CI cài bản mới hơn (biome, Mantine Popover 9.9.1 ẩn option trong jsdom) — ghim biome; helper test tắt `hideDetached`.
- 2026-12-09 [frontend] [sql] [sprint-21] Reload trang khi backend còn kết nối DB thì FE không biết `isConnected` — `loadDbProfiles` không lấy trạng thái — spec phải ngắt kết nối trước khi mở page mới.
- 2026-12-24 [frontend] [sprint-22] tabs: kéo tab đang khuất một phần trong dải tràn thì thả/Esc xong vẫn khuất — chọn tab lúc bắt đầu kéo nên lúc thả không đổi tab chọn, không ai cuộn nó vào tầm nhìn — cuộn tab đang chọn vào tầm nhìn cả khi kết thúc/huỷ kéo, kiểm với dải tràn.
- 2026-12-24 [frontend] [sprint-22] tabs: thu lề để tab cuối sát nút cuộn thì tab khuất một phần lúc dải chưa cuộn hết bị cắt sát nút (khe 0px) — lề âm áp cho cả trạng thái tràn đang cuộn giữa chừng — đổi khoảng cách ở dải cuộn phải kiểm cả đầu, giữa và cuối dải.
- 2026-12-25 [rust] [test] [sprint-22] postgres cancel: huỷ xong câu kế tiếp bị huỷ nhầm khi server nằm sau proxy cổng của container — proxy trả EOF cho FIN của client trước khi server đọc `CancelRequest` — không gửi FIN trên kết nối huỷ (như libpq), chờ server đóng có giới hạn thời gian.
- 2026-12-25 [frontend] [wails] [sprint-22] huỷ lời gọi Wails v3 reject promise ngay và bỏ response đến muộn (`callIPC` trả `null`) — muốn hiện kết quả server sau khi huỷ thì FE không được cancel lời gọi theo cách hiện tại.
- 2026-12-26 [rust] [sprint-22] mysql cancel: huỷ câu đọc trong transaction treo tới 30 s rồi hỏng kết nối, mất transaction mà câu vẫn báo thành công — lối huỷ chọn theo "huỷ an toàn" không tính câu đọc đang trong transaction — test huỷ phải có ca trong transaction và ca quá hạn chờ.
- 2026-12-26 [rust] [sprint-22] postgres cancel: huỷ câu đọc trong transaction chờ tới 30 s — plan và code chỉ xét câu ngoài transaction — mỗi đường huỷ kiểm cả trong và ngoài transaction.
- 2026-12-26 [rust] [sprint-22] mysql cancel: bỏ kết nối khi hết hạn huỷ thì tab kẹt, mọi Run sau báo kết nối đã đóng — chỉ nối lại khi đổi hồ sơ hoặc mở tab mới — driver nào tự đóng kết nối phải có đường nối lại và test câu kế tiếp.
- 2026-12-26 [frontend] [sprint-22] Fetch All: rời tab rồi lỗi về muộn vẫn hiện toast — `dbObjectSource` không xét tab còn chờ — mọi đường lỗi bất đồng bộ phải kiểm nơi nhận còn chờ trước khi báo.
- 2026-12-26 [rust] [test] [sprint-22] thêm biến thể/trường chỉ để test dùng nên phải `allow(dead_code)` — test đọc chi tiết nội bộ — assert qua hành vi công khai.

## Tóm tắt cũ

- 2026-12-26 [rust] [test] [sprint-22] mysql cancel: nhánh đánh dấu kết nối hỏng khi dòng vẫn đổ về sau hạn huỷ không có test riêng — test hạn chờ chỉ phủ ca server im — mỗi lối bỏ kết nối cần một case riêng
- 2026-12-26 [frontend] [test] [sprint-22] editor/CodeMirror: test gợi ý fail ngẫu nhiên khi chạy cả bộ — cây cú pháp mới phân tích một phần khi quá ngân sách 20 ms — chờ cây đầy đủ bằng `frontend/src/test/_helpers/parsedState.ts` trước khi assert
<!-- Khi file vượt 150 dòng: gộp các mục cũ nhất thành dòng ngắn ở đây (giữ ngày, sprint). -->

- (chưa có)
