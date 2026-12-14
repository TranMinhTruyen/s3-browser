# verifier — SP-21/mongo_shell_syntax — N8, N20 — vòng 1 — 2026-12-14
- Trạng thái: XONG (không còn lỗi)
- Phản hồi log: không có
## Cần xử lý
- Không có lỗi. Ghi chú nhẹ: ảnh `VF-MSS-02.png` chụp Tree bị cắt ở document 2 (vùng kết quả thấp, chữ chú thích đè nút Grid/Tree); spec vẫn assert đủ kiểu document 2 và pass. Không cần sửa.
## Kết quả
Phạm vi: branch đã commit nên `git diff HEAD` rỗng; dùng `git diff HEAD~1 HEAD` (origin/SP-21/release cũ nên diff đó lẫn branch khác). File ngoài sprint đổi: `rust/src/drivers/mongodb/{command,mod,shell}.rs`, `rust/tests/{mongo,mongo_shell}.rs`, `rust/tests/unit/drivers/mongodb/{command,shell}.rs`, `memory/MEMORY.md`. Truyền `--only rust --require-db`, `CARGO_BUILD_JOBS=2`.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | PASS | |
| File Rust đổi có test | PASS | (tool nhận 2 file do diff rỗng, kiểm lại bằng tay: shell.rs có `#[path]` test, command.rs có test) |
| cargo fmt | PASS | |
| cargo clippy | PASS | |
| cargo build (DLL) | PASS | |
| cargo test (S3B_REQUIRE_DB=1, mongo + mongo-rs healthy) | PASS | 238s, 0 FAIL |
| go vet / build / golangci-lint / sqlc / alias / bindings | BỎ QUA | không đổi Go |
| tsc / oxlint / biome / vitest / console / knip / coverage FE | BỎ QUA | không đổi FE; checklist: không có file FE cần coverage |
| i18n 7 ngôn ngữ | BỎ QUA | không đổi locale |
| Kịch bản RG của plan (RG-N8-01, RG-N8-02, RG-N20-01, RG-N20-02) | PASS | đủ 4 mã PASS trong log 004 (02 và 04 chạy Docker) |
| Checklist verifier: `Cargo.toml`/`Cargo.lock` không đổi | PASS | không có trong diff |
| Checklist: cargo test + Docker 0 skip | PASS | `--require-db` đặt `S3B_REQUIRE_DB=1`, log 004 ghi 0 skip DB |
| Test cũ "phải pass nguyên trạng" không đổi (actor, ejson, commit, schema, mongo_commit, mongo_schema, mongo_tls) | PASS | không nằm trong diff |
| Không đổi actor/ejson/commit/schema/protocol/Go/FE | PASS | |
| Tester chỉ sửa file test | PASS | `rust/tests/**` thôi |
| Verify Playwright (`verify/mongo_shell_syntax/`) | PASS | ĐẠT 4, KHÔNG ĐẠT 0, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | BỎ QUA | theo Q25, để trống bảng, kết quả chỉ ghi trong log |

DLL: `bun run e2e:build` thành công; `e2e/server.mjs` sao `rust/target/x86_64-pc-windows-msvc/release/s3b_db.dll` (mtime 2026-12-10 19:22, sau `shell.rs` 19:21, không file `.rs` nào mới hơn) vào thư mục chạy, nên app dùng DLL của branch này (không phải `build/bin/s3b_db.dll` cũ 12-10 10:25).

### Verify Playwright (4 passed, 13.6s, ảnh trong `verify/mongo_shell_syntax/out/`)
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MSS-01 | ĐẠT | insertMany nhiều dòng có chú thích: `3 row(s) affected`; find+sort+limit: 2 hàng c, b; getCollection.countDocuments: n=2; JSON find cũ: 2 hàng a, b. Ảnh `VF-MSS-01{,-find,-count,-json}.png` |
| VF-MSS-02 | ĐẠT | Tree: doc 1 `neg` Int32 (-7), `big` Int64, `dbl` Double; doc 2 neg Int32, big Double (mongosh). Ảnh `VF-MSS-02.png` (doc 2 bị cắt trong ảnh, spec assert pass) |
| VF-MSS-03 | ĐẠT | `{"ping": 1}` chạy (`1 row(s) returned`), rồi lỗi `unsupported method fooBar; supported: ... at line 3 column 10 (a command is a JSON document such as {"find": "users"} or a shell call such as db.users.find({}))`. Ảnh `VF-MSS-03.png` |
| VF-MSS-04 | ĐẠT | dọn hồ sơ, không lỗi |
<!-- end -->
