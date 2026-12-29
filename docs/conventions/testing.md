# Test

Verify Playwright và evidence QA ở `verify-e2e.md`.

## Chung
- Coverage FE: **Branches (C1) ≥ 95% và Lines ≥ 95% trên dòng đã đổi** của mỗi file production bị đổi trong sprint. File mới và phạm vi backfill (`react-tester` gọi thẳng cho một thư mục/file): cả file. Code cũ không đụng tới trong file đã đổi thì không bắt buộc.
- Loại trừ: `frontend/src/test/**`, code sinh (`frontend/bindings/**`), `frontend/src/main.tsx`, file locale, file chỉ có type/hằng (`*.d.ts`).
- Test FE do `react-tester`, test Go do `go-tester`, test Rust do `rust-tester`, viết **trước** code (§TDD); tester chỉ sửa file test, agent code không sửa test để pass. Nhánh không test được thì liệt kê kèm lý do.
- Unit test không gọi mạng hay Wails runtime thật (Go có thể dùng `httptest.Server` trên loopback để giả S3).

## TDD (test trước)
Trong sprint (vòng red → green → refactor của TDD): tester chế độ **viết trước** của mọi lớp chạy song song ngay sau khi tạo branch (test đang fail = red) → agent code **làm test pass** từng lớp (Rust → Go → FE; = green) → tester **bổ sung** (chỉ khi cần). Bước viết trước chạy trước mọi code của branch, nên test của lớp sau dùng tên trong "Hợp đồng giữa các lớp" (hàm Rust, handler Go, module và hàm binding TS, model, event), không chờ log agent code lớp trước; binding chưa sinh thì test vẫn import đúng đường dẫn đã chốt và FAIL vì chưa có.
- **Vòng sửa**: lỗi hành vi (`B`, `T`, FAIL của verifier, case `KHÔNG ĐẠT`) → tester của lớp viết test tái hiện (phải FAIL) trước, rồi agent code sửa tới khi PASS. `P`/`Q`/`C` không đổi hành vi → agent code sửa thẳng, chạy lại test của lớp.
- **Hiệu năng**: case `PERF-<task>-NN` của plan test bằng **số đếm** (lần render, lời gọi `callIPC`/S3/DB, số dòng DOM với danh sách 10.000 mục, số trang đọc), không đo giờ thật trong unit test; đo thời gian (`elapsedMs`) thuộc "Checklist verifier".
Việc riêng của tester ở §TDD: tester, của agent code ở §TDD: agent code.

## TDD: tester
- **Viết trước** (tester, trước code): (1) test cho mọi `RG` giao cho mình, chạy hẹp: phải **PASS** trên code hiện tại; FAIL nghĩa là plan tả sai hành vi cũ → "Cần hỏi người dùng". (2) Sau đó test hành vi mới: nguồn là chỗ cần sửa mà planner đã chỉ ("Bước thực hiện": file → symbol → thay đổi) và case "Test" của từng bước, cộng "Tiêu chí xong" và case `PERF`; mỗi bước ≥ 1 test, mỗi nhánh lỗi một test; chạy hẹp: phải **FAIL** (assert sai, hoặc symbol chưa có nên không biên dịch). Lỗi biên dịch chỉ được là tên trong "Hợp đồng giữa các lớp" hay "Bước thực hiện" chưa có (Go `undefined: X`, Rust E0425/E0432/E0433/E0599, TS TS2305/TS2307/TS2339/TS2724); lỗi khác (cú pháp, kiểu, import sai, tên không có trong plan) → sửa test trước khi báo test đang fail. Hook `s3b-check syntax` báo lỗi cú pháp ngay sau mỗi Edit/Write của agent code và tester: sửa ngay ở lượt sau. Test mới PASS khi chưa có code là test sai → sửa test. Chỉ dùng tên, chữ ký, key, nhãn mà plan đã chốt; plan thiếu tên cần cho test → "Cần hỏi người dùng". Không chạy kiểm đầy đủ ở pha này. Bước thiếu case hoặc kết quả mong đợi mơ hồ → "Cần hỏi người dùng" (planner bổ sung), không tự đoán. Ghi bảng "Test viết trước" (file/tên test, mã task + bước/`RG`/`PERF`, PASS cũ / FAIL mới).
- **Bổ sung** (tester, sau bước làm test pass): chỉ khi agent code ghi "Dòng chưa có test", "Test cần tester xem" hoặc "Test cũ cần cập nhật theo plan"; xong chạy kiểm đầy đủ một lần (bảng dưới).

## TDD: agent code
- **Làm test pass** (agent code): code tối thiểu cho mọi test viết trước PASS; không sửa file test (`frontend/src/test/**`, `rust/tests/**`, `rust/crates/*/tests/**`, `<crate UI>/tests/**`, khối `#[cfg(test)]`, `*_test.go`, `testdata/`; hook `s3b-check guard` chặn Edit/Write, tester cũng chỉ sửa được test của lớp mình). Chạy hẹp test của tester và test liên quan: FE `node_modules/.bin/vitest.exe related --run <file đã đổi>`; Go `go test -count=1` các package có test của `go-tester` (§Go); Rust `verify --only rust`. Test mâu thuẫn plan → không sửa, ghi "Test cần tester xem" (test, plan nói gì). FE thêm coverage dòng đổi của file production đã đổi (§Frontend): dòng/nhánh đổi chưa có test mà plan không đòi → bỏ code đó; plan đòi → ghi "Dòng chưa có test".

## Chạy lệnh và đọc kết quả
**Kiểm đầy đủ = `s3b-check verify`** (gốc repo). Chạy build, lint, format, kiểm kiểu, test, coverage và kiểm tĩnh (i18n 7 ngôn ngữ, mã thông báo, `alias.go`, `catch_unwind`/`unwrap`, console) song song, ghi log vào thư mục tạm, chỉ in một bảng kèm dòng lỗi. Sau đó không chạy tay lại các lệnh; với một FAIL chỉ mở log mà nó chỉ tới. Prompt giao việc có `--base <ref>` (branch đã commit) → thêm cờ đó vào mọi lệnh `verify`, `review-pack`, `hash`, `snapshot`.

| Ai | Lệnh |
|---|---|
| `rust-native`, `rust-tester` (bổ sung) | `verify --only rust` (+ `--require-db` khi Docker test-env đang chạy) |
| `rust-ui`, `rust-tester` (bổ sung task U) | `verify --only ui` |
| `go-backend` | `verify --only go --skip-tests` + test hẹp §TDD: agent code |
| `react-frontend` | `verify --only fe --skip-tests` (sau `biome check --write` trên file đã đổi) + test hẹp §TDD: agent code |
| `react-tester` (bổ sung, viết bù) | `verify --only fe --include <scope files>` (một lần chạy đầy đủ cho hồi quy) |
| tester (viết trước) | chỉ lệnh hẹp, không kiểm đầy đủ |
| `verifier` | `verify --include <files> [--require-db]` (mọi lớp đã đổi) |
| `code-reviewer` | `review-pack` |

`--only rust,go,fe` chọn lớp (mặc định: các lớp đã đổi); `--skip-tests` bỏ `cargo test`, `go test` và `vitest`. Coverage FE tính trên dòng đã đổi (file mới và file chỉ có trong `--include`: cả file). Hai dòng CẢNH BÁO cần đối chiếu plan: "File Go đổi có test" (file Go production đổi không có `<file>_test.go` cạnh) và "Test cũ không bị sửa" (file test có sẵn bị xoá hoặc bị bớt dòng). Exit 0 đạt, 1 FAIL, 2 lỗi công cụ.

Chỉ chạy lệnh tay cho **vòng lặp hẹp** (một file test, một package, một test Rust) hoặc phần công cụ không kiểm:
- **Không đưa toàn bộ output vào context**: ghi ra file tạm ngoài repo, chỉ đọc phần tóm tắt và dòng lỗi:
  ```bash
  OUT="${TMPDIR:-/tmp}/s3b-<agent>-<cmd>.txt"
  <cmd> > "$OUT" 2>&1; echo "exit=$?"
  tail -n 40 "$OUT"                              # summary, coverage table
  grep -nE '<error pattern>' "$OUT" | head -n 60 # errors/warnings
  ```
  Cần thêm chi tiết: `sed -n '<a>,<b>p' "$OUT"` quanh dòng grep trúng, không `cat`. Không ghi output dưới `sprints/`. Log chỉ trích những dòng lỗi cần thiết.
- Mẫu grep: vitest `FAIL|×|Error|ERROR|Warning:|act\(|stderr \||console\.(error|warn)|Test Files|Tests `; cargo test (`-q`) `test result|FAILED|panicked|^error`; go test (không `-v`) `tail -n 40`, thêm `FAIL|panic` khi exit khác 0; lint/kiểm kiểu/build: exit 0 → `tail -n 5`, ngược lại `head -n 60` + dòng tổng.
- **Hẹp khi đang lặp, đầy đủ một lần**: trong vòng viết–sửa chỉ chạy test của phạm vi (đường dẫn file vitest, cargo `--test <name>`/bộ lọc, package Go). Chạy cả bộ một lần khi phạm vi đã đạt; chỉ chạy lại sau khi sửa thêm.
- **Đọc hẹp**: file trong phạm vi FE đọc cả file; Go/Rust chỉ đọc hàm đã đổi (`git diff -U30`, rồi `Read` đúng khoảng đó). Hàm được gọi: grep chữ ký/export hoặc đọc đúng khoảng. Test có sẵn: chỉ test của file đã đổi và của bên gọi trong phạm vi hồi quy.

## Test hồi quy
- Phạm vi: mọi hàm bị sửa (không chỉ hàm mới) **và** bên gọi nó. Tìm bên gọi bằng `graphify query`/grep: submodule Go → module → handler; util/store/hook FE → component.
- Assert **hành vi cũ vẫn giữ** (input cũ → output cũ, nhánh lỗi cũ → thông báo cũ) cộng hành vi mới theo plan.
- Test có sẵn fail là lỗi hồi quy: báo agent code, **không** đổi assert cũ. Chỉ đổi test cũ khi plan đã duyệt cố ý đổi hành vi đó, và nói rõ trong báo cáo.

## Go
- Test Go là test hồi quy **được commit**: `go-tester` tạo hoặc bổ sung `<file>_test.go` cạnh file (cùng package, để test được hàm không export); git-flow commit chúng cùng code. Test có sẵn là test cũ phải pass nguyên trạng (§Test hồi quy).
- Ghi danh sách file và tên test vào log ("Test Go"), cho `go-backend`. Vòng sau sửa file đó tại chỗ, không viết lại.
- `go-backend` (làm test pass): `go test -count=1` các package trong "Test Go"; không tạo hay sửa `*_test.go`. Kiểm đầy đủ (`verify --only go`, không `--skip-tests`) chạy `go test -count=1 ./...`. Hook `s3b-check guard` chặn; orchestrator kiểm thêm bằng hash test (`process.md` §Chạy lại theo lớp).
- Test phải chạy lặp lại được trên mọi máy: không mạng ngoài loopback, không `time.Sleep` để chờ, file tạm qua `t.TempDir()`, không phụ thuộc thứ tự test hay biến môi trường của máy.
- Chỉ dùng thư viện chuẩn (`testing`, `net/http/httptest`), dạng table-driven, không thêm phụ thuộc, không đụng `go.mod`/`go.sum`.
- Chạy ở gốc repo: `go test -count=1 -race -cover ./internal/<package>/...` (bỏ `-race` khi không có cgo). Không có ngưỡng coverage Go; báo % của package.

## Frontend (vitest)
- vitest + Testing Library. Không tự cài thư viện; thiếu → hỏi người dùng. File `Xxx.test.tsx`/`xxx.test.ts` dưới `frontend/src/test/` theo cây `frontend/src` (`src/pages/bucket/BucketPage.tsx` → `src/test/pages/bucket/BucketPage.test.tsx`), import code qua `@/...`. Helper dùng chung (`renderWithProviders`, mock bindings) trong `frontend/src/test/_helpers/`. `@wailsio/runtime` được mock toàn cục trong `frontend/src/test/setup.ts`; chỉ ghi đè khi cần.
- Import `describe/it/expect/vi` từ `'vitest'`. Mock `@wails/...`, `callIPC`, `@wailsio/runtime` bằng `vi.mock`. Truy vấn DOM theo role/label/text. Không dùng snapshot thay assert, không dùng timer thật.
- Coverage (trong `frontend/`; Windows `node_modules/.bin/vitest.exe`, không `npx vitest`):
  `node_modules/.bin/vitest run --coverage.enabled --coverage.provider=v8 --coverage.reporter=text --coverage.include=<file> --coverage.thresholds.branches=95 --coverage.thresholds.lines=95 --coverage.thresholds.perFile`
  (lệnh hẹp này tính cả file; kiểm đầy đủ `s3b-check verify` tính trên dòng đã đổi, §Chung).
- Hồi quy FE: ngoài test của file đã đổi, luôn chạy **toàn bộ** `vitest run`; test của file khác fail là lỗi hồi quy.
- **Console sạch**: output của `vitest run` không có warning hay error của React/thư viện (`Warning: ...`, `act(...)`, `console.error`, `console.warn`, `stderr |`). Test đi vào nhánh ghi log dùng `vi.spyOn(console, 'error').mockImplementation(() => {})` và assert spy đã được gọi.
