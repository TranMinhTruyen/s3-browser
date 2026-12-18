# 009 verifier: cleanup_stable_tests (2026-12-17)

Kết luận: KHÔNG ĐẠT (VF-CST-01, VF-CST-02 fail; do spec verify, agent nên sửa: e2e-writer).

## s3b-check verify --require-db (422 s)
Lớp chạy rust, fe (Go không đổi, i18n không đổi file locale). Tất cả PASS: FFI, File Rust/FE đổi có test, console.*, tsc, oxlint, biome, knip, vitest (241 file, 5636 test), console sạch, cargo fmt, clippy, build, cargo test. Coverage BỎ QUA (không có file FE production đổi). Thêm: `cargo test --example db_bench` (S3B_REQUIRE_DB=1) 87 passed.

## Checklist
- bindings, sqlc, Cargo.lock: `git diff` trống; `Cargo.toml` chỉ `libsqlite3-sys "*"` -> `"0.40"`.
- Số `expect(` HEAD -> nay: WarningIcon 5/5, ConnectModal.auth 214/214, ExportProfileModal 56/58, sqlFormat 21/21.
- File xoá: `.hintrc`, `scripts/` (build-dev.ps1, winres), `frontend/src/App.css` không còn.

## Số liệu dưới tải (đối chiếu log 002, 003, 006, 007; không chạy lại)
- mysql cancel_while_peeking: 10/10 (003, 20 tiến trình tải), mssql abandoning_a_big_cursor: 10/10 (003), db_bench 87 test: 10/10 (003). Cả 3 chạy trước khi test mssql/mysql/db_bench đổi lần cuối? Không có bằng chứng đổi sau.
- postgres cả binary: 10/10 dưới tải (006, 20 tiến trình, 45-87 s, 63 passed, 1 ignored, 0 skip).
- FE F2: 002 chạy cả bộ 10 lần dưới tải (bốn nhóm 10/10; sqlFormat fail 1/10: 7380 ms). Sau đó 007 sửa `WarningIcon`, `ExportProfileModal`, `sqlFormat` (beforeAll) và chỉ chạy riêng 10 lần, KHÔNG nêu chạy dưới tải. THIẾU: WarningIcon, ExportProfileModal, sqlFormat chưa có 10 lần dưới tải ở trạng thái cuối. ConnectModal.auth không đổi sau 002 nên 10/10 của 002 còn giá trị. SettingModal* không sửa (không có số liệu mới).
- Plan N1 ghi 10 lần `cargo test --example db_bench` dưới tải: có (003).

## Playwright (build server ok: bun run e2e:build)
- Không tải: VF-CST-01 fail (240 s timeout), VF-CST-02 fail, VF-CST-03 pass.
- Dưới tải (N=20 tiến trình node, pid ghi vào scratchpad, `-g "VF-CST-0[23]" --repeat-each=10`, không retries): VF-CST-02 0 passed/10 failed/0 skipped; VF-CST-03 10 passed/0 failed/0 skipped. results-load.json.
- Tải: đã taskkill 20 pid theo từng pid, kiểm tasklist còn 0.

### Lỗi nguyên văn
- VF-CST-01: `Test timeout of 240000ms exceeded.` / `Error: page.evaluate: Target page, context or browser has been closed` (fixtures.ts:21, gọi từ finally spec:226). Trace: lặp en xong (3,3 s), lặp vi click option `Tiếng Việt` rồi `getByRole('dialog').getByRole('button', { name: 'Apply', exact: true })` chờ 237,2 s. Ảnh lỗi: hộp Cài đặt đã hiện nút `Áp dụng`. Nguyên nhân: spec dùng nhãn ngôn ngữ cũ (`current`) cho Apply. Agent nên sửa: e2e-writer.
- VF-CST-02: `expect(locator).toBeVisible() failed ... Locator: ...[data-database="postgres"]').locator('..').locator('xpath=following-sibling::div').filter({ hasText: /^public$/ })... Expected: visible Timeout: 10000ms Error: element(s) not found` tại verify.spec.mts:371 (expandTo, gọi từ :413). Snapshot: database `postgres` đã READY nhưng cây không bung. Lặp 10/10 cùng lỗi, cả không tải. Spec không bung database trước khi chờ `public` (spec erd_view có `waitFor(...).catch(() => db.dblclick())`). Agent nên sửa: e2e-writer. Chưa chạm được tới phần R5 (Commit), nên chưa có bằng chứng về độ ổn định của Commit.

## Ngoài ý muốn
- `git status --short` trước và sau giống hệt. Sinh ra: `sprints/sprint-22/verify/cleanup_stable_tests/out/**` (ảnh, report, results), `build/bin/S3Browser-server.exe` (build e2e, gitignore). Hồ sơ `VF CST PostgreSQL` có thể còn trong dữ liệu app e2e do các lần fail.
- `biome check` toàn FE: không chạy riêng; s3b-check biome PASS.
