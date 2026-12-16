# Testing

> Tách từ `CLAUDE.md`. `CLAUDE.md` (luật chung, mục 1–4) vẫn áp dụng; file này chỉ nạp khi agent cần lớp này.

## Chung

- Ngưỡng (frontend): mỗi file production đã đổi trong sprint (hoặc trong phạm vi viết bù) đạt **C1 ≥ 95%**. Áp dụng cho cả file, kể cả code cũ trong file đó.
- Loại trừ: `frontend/src/test/**`, code sinh tự động (`frontend/bindings/**`), `frontend/src/main.tsx`, file locale, file chỉ khai báo type/hằng (`*.d.ts`).
- Test FE do `react-tester` viết, test Go do `go-tester` viết; tester chỉ sửa file test, agent code không sửa test của tester để cho qua. Nhánh không test được phải ghi rõ lý do.
- Unit test không gọi mạng hay Wails runtime thật (Go được dùng `httptest.Server` trên loopback để giả S3).

## Chạy lệnh và đọc output

**Kiểm tra toàn bộ dùng `s3b-check verify`** (ở gốc repo, exe `tools/s3b-check/target/release/s3b-check.exe`; chưa có thì `cargo build --release --manifest-path tools/s3b-check/Cargo.toml`). Một lệnh chạy song song build, lint, format, type-check, test, coverage và các kiểm tĩnh (i18n 7 ngôn ngữ, message code, `alias.go`, `catch_unwind`/`unwrap`, `*_test.go`, console), ghi log đầy đủ ra thư mục tạm và chỉ in bảng kết quả kèm dòng lỗi. Không chạy lại từng lệnh bằng tay khi tool đã chạy; mục FAIL thì mở đúng log tool chỉ ra.

| Ai | Lệnh |
| --- | --- |
| `rust-native`, `rust-tester` | `verify --only rust` (thêm `--require-db` khi Docker test-env đang chạy) |
| `go-backend` | `verify --only go --skip-tests` |
| `react-frontend` | `verify --only fe --skip-tests` (sau `biome check --write` các file đã sửa) |
| `react-tester` | `verify --only fe --include <file phạm vi>` (lần chạy toàn bộ để bắt hồi quy) |
| `verifier` | `verify --include <file> [--require-db]` (mọi lớp có file đổi) |
| `code-reviewer` | `review-pack` (diff, file mới, symbol bị đổi và nơi gọi, in bảng offset/limit để `Read` từng mục) |

`--only rust,go,fe` chọn lớp (mặc định: lớp có file đổi); `--skip-tests` bỏ `cargo test` và `vitest`. Exit 0 đạt, 1 có FAIL, 2 lỗi dùng tool.

Lệnh tay chỉ dùng khi **lặp hẹp** (một file test, một package, một test Rust) hoặc tool không có mục cần kiểm, theo quy tắc dưới:

- **Không để output đầy đủ vào context**: ghi ra file tạm ngoài repo, rồi chỉ đọc tổng kết và dòng lỗi.

  ```bash
  OUT="${TMPDIR:-/tmp}/s3b-<agent>-<lệnh>.txt"
  <lệnh> > "$OUT" 2>&1; echo "exit=$?"
  tail -n 40 "$OUT"                              # tổng kết, bảng coverage
  grep -nE '<mẫu lỗi>' "$OUT" | head -n 60       # dòng lỗi/cảnh báo
  ```

  Cần chi tiết một lỗi thì `sed -n '<a>,<b>p' "$OUT"` quanh dòng grep đã chỉ, không `cat` cả file. Không ghi output vào `sprints/` (thư mục này được commit). Log và báo cáo chỉ chép dòng lỗi cần thiết, không chép nguyên output.
- Mẫu grep:
  - vitest: `FAIL|×|Error|ERROR|Warning:|act\(|stderr \||console\.(error|warn)|Test Files|Tests `
  - cargo test (chạy thêm `-q`): `test result|FAILED|panicked|^error`
  - go test: không dùng `-v` (trừ khi cần xem một test cụ thể), `tail -n 40` là đủ; thêm grep `FAIL|panic` khi exit khác 0.
  - lint, type-check, build (`tsc`, `oxlint`, `biome`, `clippy`, `golangci-lint`, `go vet`): exit 0 thì chỉ cần `tail -n 5`; lỗi thì `head -n 60` và dòng tổng.
- **Chạy hẹp khi lặp, chạy toàn bộ một lần**: trong vòng viết–sửa test chỉ chạy test của phạm vi đang làm (vitest: truyền đường dẫn file test; cargo: `--test <tên>` hoặc filter tên test; Go: đúng package). Lần chạy **toàn bộ** để bắt hồi quy chỉ chạy một lần khi test của phạm vi đã đạt; chạy lại chỉ khi sau đó có sửa code hoặc test.
- **Đọc hẹp**: đọc nguyên file nằm trong phạm vi coverage (FE); Go/Rust chỉ đọc hàm đã đổi (`git diff -U30`, rồi `Read` đúng đoạn). Code được gọi tới thì grep chữ ký/export hoặc `Read` đúng đoạn; helper test thì liệt kê thư mục và grep export; test sẵn có chỉ đọc file test của file đã đổi và của nơi gọi cần kiểm hồi quy.

## Test case và evidence (QA)

- `qa-tester` **chỉ chạy khi người dùng gọi rõ ràng** (viết test case, hoặc chạy test case và chụp evidence); orchestrator và agent khác không tự gọi. Test case ở mức người dùng thấy, không thay unit test của các tester khác.
- Test case ở `sprints/sprint-NN/testcases.md`, ID `TC-<mã yêu cầu>-<NN>`, mỗi case có cách chạy `auto-ui` (Playwright Test trên app server mode, dùng fixture của `frontend/e2e`), `auto-cli` (trích kết quả test/lệnh) hoặc `manual` (kèm lý do).
- Evidence ở `sprints/sprint-NN/evidence/<branch-slug>/`: ảnh `<TC-ID>-NN.png`, log `<TC-ID>.console.log`, spec `evidence.spec.mts` chạy lại được (trong `frontend/`: `E2E_DIR=../sprints/sprint-NN/evidence/<branch-slug> node_modules/.bin/playwright test`). File nộp là Excel `sprints/sprint-NN/evidence/sprint-NN_evidence.xlsx`, sinh bằng `bun run --cwd docs evidence ../sprints/sprint-NN` (script `docs/scripts/evidence-xlsx.mjs`, thư viện `exceljs`) từ `testcases.md` và ảnh; không sửa Excel bằng tay. Kết quả chỉ `PASS`, `FAIL`, `BLOCKED`, `MANUAL`; chưa chạy thì không ghi PASS.
- Ảnh và log không được lộ secret, access key, token hay endpoint thật (che ô secret trước khi chụp).
- `testcases.md` và `evidence/` chỉ commit ở `SP-NN/sprint_docs`, như các file docs khác của sprint.

## Verify Playwright (mỗi branch, bắt buộc)

- **Mọi branch** của sprint có kịch bản verify chạy trên app thật ở server mode, kể cả branch ít chạm UI (khi đó viết case hồi quy luồng chính qua UI đi qua lớp đã đổi). Mỗi branch có **ít nhất 1 case `auto-ui`**.
- `planner` liệt kê case ở mục "Verify Playwright" của `plan/<slug>.md` (B2). `e2e-writer` viết kịch bản từ bảng đó vào `sprints/sprint-NN/verify/<slug>/`, ngay trước bước verify của B4: selector lấy từ UI đã code xong, kết quả mong đợi lấy từ plan (không chép hành vi của code):
  - `scenario.md`: case ID `VF-<MÃ BRANCH>-NN` (mã viết tắt của slug, ví dụ `mysql_mssql_connect` → `VF-MMC-01`). Mỗi case ghi: yêu cầu/task, điều kiện trước (service Docker nào), các bước, kết quả mong đợi đo được, cách chạy `auto-ui` | `manual` (kèm lý do, chỉ cho phần không làm được ở server mode như hộp thoại native, DPI WebView2). Cuối file có mục "Cách chạy" với đúng từng lệnh, và bảng kết quả (ID, Kết quả, Bằng chứng, Ghi chú) để verifier điền sau mỗi lần chạy, kèm ngày chạy và đường dẫn log; verifier chỉ đổi ba cột đó.
  - `verify.spec.mts`: Playwright Test chạy được. Mỗi `test()` đặt tên bắt đầu bằng case ID. Chỉ import runtime qua `../../../../frontend/e2e/fixtures` (thư mục `sprints/` không có `node_modules`; `import type` từ `@playwright/test` thì được). Selector theo role, text qua `t()` với key i18n trong hợp đồng của plan, không dựa vào class CSS. Ảnh bước chính chụp bằng `annotatedShot(page, path, notes)` (`frontend/e2e/annotate.ts`, re-export qua `fixtures`): mỗi note là viền đỏ quanh `target` (Locator) cùng mũi tên và chữ tiếng Việt đánh số bước (ví dụ `1. Chọn ngôn ngữ, rồi nhấp "Apply"`). Lưu vào `verify/<slug>/out/<case-ID>-NN.png` (ảnh `out/*.png` được commit cùng kịch bản làm bằng chứng; phần còn lại của `out/` như report, trace, `results.json` nằm trong `.gitignore`). Không dùng `page.screenshot` trơn cho ảnh bước. **Một case được chụp nhiều ảnh**: một ảnh không chứa hết chỗ cần chụp (danh sách, Tree, bảng dài trong khung cuộn) thì tách thành nhiều ảnh `-01`, `-02`...; trước mỗi ảnh cuộn tới phần tử cần ghi chú (`scrollIntoViewIfNeeded()`) và kiểm `await expect(target).toBeInViewport({ ratio: 1 })`, vì `toBeVisible()` vẫn đạt khi phần tử bị khung cuộn che. Mỗi ảnh chỉ ghi chú phần tử thấy được trong ảnh đó, số bước đánh tiếp qua các ảnh; `scenario.md` liệt kê đủ tên ảnh. Ảnh chụp ở viewport **1920x1080** (`use.viewport` trong `frontend/playwright.config.ts`); spec không tự đổi viewport, trừ case cố ý kiểm khung hẹp (`page.setViewportSize`) thì đặt lại `{ width: 1920, height: 1080 }` ngay sau ảnh khung hẹp. Verifier thấy ảnh bước khác 1920x1080 ngoài case khung hẹp thì ghi "agent nên sửa: e2e-writer". Dùng `test.describe.configure({ mode: 'serial' })` khi các case dùng chung trạng thái.
  - DB thật lấy từ `test-env` (profile compose `db`, cổng, user và mật khẩu test trong `test-env/db/db.env`, seed demo). Spec đọc biến môi trường, mặc định lấy giá trị test của repo; không ghi endpoint hay secret thật. Service không kết nối được thì `test.skip(<lý do>)`.
- `verifier` chạy ở bước verify của B4, sau `s3b-check verify` (không có trong tool), **chỉ khi `s3b-check` và checklist không còn FAIL** (có FAIL thì ghi BỎ QUA, chạy ở lần verify sau khi đã sửa): bật Docker test-env nếu container cần còn tắt (`docker compose -f test-env/docker-compose.yml --profile <profile> up -d`, chờ healthy), rồi `bun run e2e:build` trong `frontend/`, rồi `E2E_DIR=../sprints/sprint-NN/verify/<slug> node_modules/.bin/playwright test`. Ghi ra file tạm ngoài repo và đọc theo mục "Chạy lệnh và đọc output". Chấm từng case: `ĐẠT`, `KHÔNG ĐẠT`, `BLOCKED` (môi trường, kèm lý do), `MANUAL`.
- Case `KHÔNG ĐẠT` là lỗi của branch như dòng FAIL của verifier. Code đúng hợp đồng mà spec sai (selector, bước, giá trị mong đợi) thì ghi "agent nên sửa: e2e-writer", agent này chỉ sửa đúng case đó. `BLOCKED` báo người dùng, không tính là đạt.
- `verify/` chỉ commit ở `SP-NN/sprint_docs`, như các file docs khác của sprint. `qa-tester` (test case, evidence Excel) vẫn chỉ chạy khi người dùng gọi và có thể dùng lại spec này.

## Test hồi quy

- Phạm vi: mọi function đã sửa (không chỉ function mới) **và** nơi gọi tới nó. Tìm nơi gọi bằng `graphify query`/grep: Go từ submodule lên module, handler; FE từ util/store/hook lên component dùng nó.
- Test hồi quy assert **hành vi cũ vẫn đúng** (input cũ cho output cũ, nhánh lỗi cũ vẫn trả message cũ) cùng hành vi mới theo plan.
- Test cũ đang có bị fail là lỗi hồi quy: báo về agent code để sửa code, **không** sửa assert của test cũ để cho qua. Chỉ sửa test cũ khi plan đã duyệt chủ ý đổi hành vi đó, và phải ghi rõ trong báo cáo.

## Backend (Go, test tạm)

- Test Go chỉ để kiểm hồi quy trong lúc làm, **không commit**. `go-tester` tạo file tên `<file>_regression_test.go` cạnh file cần test (cùng package để test được hàm unexported), chạy rồi **xoá hết file đã tạo trước khi trả kết quả**. Working tree khi tới `verifier`, `code-reviewer`, `git-flow` không được còn file `*_test.go`.
- Chỉ dùng thư viện chuẩn (`testing`, `net/http/httptest`), table-driven, không thêm dependency, không sửa `go.mod`/`go.sum`.
- Chạy ở gốc repo: `go test -count=1 -race -cover ./internal/<package>/...` (bỏ `-race` nếu máy không có cgo). Không đặt ngưỡng coverage cho Go; báo lại % coverage của package đã chạy.

## Frontend

- vitest + Testing Library (agent kiểm tra nếu thiếu có thể hỏi người dùng để cài đặt các lib cần thiết không được phép tự ý cài đặt lib). File `Xxx.test.tsx` / `xxx.test.ts` đặt trong `frontend/src/test/` theo đúng cây thư mục của `frontend/src` (ví dụ `src/pages/bucket/BucketPage.tsx` → `src/test/pages/bucket/BucketPage.test.tsx`), import code qua alias `@/...`. Helper dùng chung (`renderWithProviders`, mock binding) trong `frontend/src/test/_helpers/`. `@wailsio/runtime` đã được mock toàn cục trong `frontend/src/test/setup.ts`, test chỉ override khi cần.
- Import `describe/it/expect/vi` từ `'vitest'`. Mock `@wails/...`, `callIPC` và `@wailsio/runtime` bằng `vi.mock`. Truy vấn DOM theo role/label/text. Không snapshot thay cho assert, không timer thật.
- Đo coverage (chạy trong `frontend/`; Windows dùng `node_modules/.bin/vitest.exe`, không dùng `npx vitest`):
  `node_modules/.bin/vitest run --coverage.enabled --coverage.provider=v8 --coverage.reporter=text --coverage.include=<file> --coverage.thresholds.branches=95 --coverage.thresholds.lines=95 --coverage.thresholds.perFile`
- Ngưỡng FE: **Branches (C1) ≥ 95%** và **Lines ≥ 95%** cho từng file.
- Hồi quy FE: ngoài test của file đã đổi, luôn chạy **toàn bộ** `vitest run`; test của file khác bị fail sau thay đổi là lỗi hồi quy.
- **Console sạch khi chạy test**: output của `vitest run` không được có warning/error từ React hoặc thư viện (`Warning: ...`, `act(...)`, `console.error`, `console.warn`, `stderr |`). Test cố ý đi vào nhánh có ghi lỗi thì phải `vi.spyOn(console, 'error').mockImplementation(() => {})` và assert spy đã được gọi đúng, không để lọt ra output.
