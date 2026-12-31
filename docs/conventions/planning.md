# Chuẩn plan (planner, Pha 2)

Mẫu: `sprints/_template/plan.md`, `sprints/_template/plan-branch.md`. Giữ đúng heading (tiếng Việt) của mẫu: agent đọc theo heading.

## Chuẩn task
Mọi task (`N1`, `B1`, `F1`, `U1`...) **phải** có **Mục tiêu**, **File**, **Bước thực hiện**, **Test**, **Tiêu chí xong**. Các dòng khác chỉ viết khi có nội dung; bỏ dòng chỉ để nói "không có", "không chạm đường nóng", "không phụ thuộc".
- **Mục tiêu**: một câu, phần nào của yêu cầu nào.
- **File**: đường dẫn đầy đủ kèm `(sửa)` hoặc `(tạo)`.
- **Bước thực hiện**: đánh số, mỗi bước **file → symbol → thay đổi chính xác**:
  - Hàm/method: chữ ký trước → sau; từng nhánh (thành công trả gì; mỗi loại lỗi → mã thông báo nào; ctx bị huỷ → `Result=false`, không báo; cảnh báo → `Warn` + `Result=true`).
  - Model/type/struct: từng trường, kiểu, json tag, giá trị mặc định; export lại trong `alias.go`.
  - Store: tên state, action, `SCOPE`, giá trị đầu, khi nào reset.
  - UI: vị trí so với component có sẵn (cha, anh em), wrapper dùng (`components/buttons/Button`, `ActionIcon` + `tooltip`, `TruncatedText`...), prop chính, trạng thái loading/disabled/rỗng/lỗi, handler `onXxx`, phím tắt, kích thước rem và cách giữ đúng ở cỡ nhỏ/vừa/lớn (`frontend-ui.md`).
  - i18n, mã thông báo, event: mã/key chính xác đã chốt ở bước 9.
  - Thứ tự bước khi có ý nghĩa (vd kiểm `signal.aborted` sau `await` trước khi `set`).
- **Test**: nguồn để tester viết test **trước** code (`testing.md` §TDD). Mỗi bước của "Bước thực hiện" (chỗ cần sửa) có ≥ 1 case: tester; bước số mấy; input/thao tác → kết quả mong đợi chính xác (giá trị trả, mã thông báo, trạng thái store, chữ/phần tử thấy được); mỗi nhánh lỗi một case. Bước không test được → "không test được: lý do".
- **Dùng lại**: symbol có sẵn kèm đường dẫn.
- **Hiệu năng**: bắt buộc khi task chạm đường nóng (danh sách/bảng, vòng lặp theo object/dòng, event tần suất cao, IO lớn): cỡ dữ liệu dự kiến, cách giữ chi phí (phân trang, streaming, `errgroup.SetLimit`, gom lô, virtualize, debounce, giới hạn tần suất event, tránh re-render) và **ngân sách đếm được**, thành case `PERF-<task>-NN` trong "Test" kèm tester (vd "10.000 object: ≤ 60 dòng DOM", "gõ 5 ký tự: 1 lời gọi `callIPC` sau debounce", "3 trang: đúng 3 lần `ListObjectsV2`"). Mục tiêu thời gian (`elapsedMs`) ghi ở "Checklist verifier".
- **Hành vi cũ phải giữ**: liệt kê, mỗi mục kèm `RG-...` kiểm nó.
- **Không được làm**: điều dễ tràn ra ngoài task.
- **Phụ thuộc**: task cùng branch phải xong trước.
- **Tiêu chí xong**: kiểm được dạng hành động → kết quả, nêu tên mà test dựa vào (export, action store, binding, role/nhãn hoặc key i18n), vì tester viết test **trước** code (`testing.md` §TDD).

Cấm trong task: "tuỳ agent", "nếu cần", "có thể", "hoặc ... hoặc ..." không có điều kiện chọn, "tương tự X" không nêu khác biệt, "v.v.", "...". Muốn viết những chữ đó nghĩa là còn quyết định chưa chốt: tự quyết nếu là quyết định kỹ thuật có căn cứ rõ, ngược lại quay về Pha 1.

Code mẫu chỉ cho chữ ký, kiểu, JSON, SQL và đoạn ngắn khi không cách nào khác diễn đạt rõ; không viết cả thân hàm.

## Chuẩn test hồi quy
Khi bước 4 (ảnh hưởng) có symbol cũ bị sửa:
1. **Bảng ảnh hưởng**: mỗi symbol bị sửa một dòng: `file:line`, loại thay đổi (chữ ký / hành vi / bên trong), rủi ro, mã `RG`; bên gọi và test có sẵn trỏ tới dòng trong `investigation.md`.
2. **Kịch bản** `RG-<task>-NN` (vd `RG-B1-01`), mỗi kịch bản có: tester (`rust-tester` | `go-tester` | `react-tester`); đối tượng (symbol được test và đường gọi, vd qua `module.ListObjects`, không chỉ submodule); chuẩn bị (fixture/mock chính xác: XML của `httptest.Server`, bảng SQLite tạm, `body` mock của `callIPC` hoặc `null`, trạng thái store); input/thao tác cũ; kết quả cũ mong đợi chính xác (`Result`, mã thông báo, `Body`, trạng thái store, chữ/phần tử hiển thị, JSON của Rust); các nhánh lỗi cũ phải giữ thông báo.
3. **Test cũ phải pass nguyên trạng**: file test có sẵn của bên gọi (FE `frontend/src/test/**`, Rust `rust/tests/**`, Go `internal/**/*_test.go`). Không ai sửa assert của chúng.
4. **Test cũ được phép sửa theo plan**: chỉ khi plan cố ý đổi hành vi: file test, case, hành vi cũ → mới, `Rx`/`Qx` cho phép. Test cũ khác mà fail là lỗi hồi quy của code.
5. Test Rust dùng DB qua mạng: DB nào cần Docker, chạy với `S3B_REQUIRE_DB=1`; thay đổi đường đọc dòng cần `elapsedMs` trước/sau theo `rust.md` §Driver.

## Checklist cho verifier và reviewer
- **Checklist verifier**: file production FE cần thêm vào `--include` (ngoài file đã đổi); package Go cần hồi quy; test Rust cần chạy (có Docker); bindings phải xuất hiện/đổi/biến mất; generator phải chạy (`sqlc`, bindings); phép đo hiệu năng. Không liệt kê điều `s3b-check` tự kiểm (xem `planner.md` §File plan).
- **Checklist review**: bất biến (vd "mọi `callIPC` mới kiểm `signal.aborted` trước `set`", "không đóng kết nối trong lock"); hành vi cũ cần đọc lại (kèm `RG`); điểm rủi ro (đường nóng, race, huỷ, secret); file/vùng **không được đổi** trong branch.

## Branch
Yêu cầu tính năng: mỗi yêu cầu một branch, theo thứ tự yêu cầu. Yêu cầu sửa bug: **gộp mọi bug của sprint vào một branch** `SP-NN/bug_fixes`, đứng trước các branch tính năng trong bảng Branch.
- Trong `bug_fixes`, mỗi bug vẫn có task riêng theo lớp (tiêu đề task ghi mã yêu cầu), mục "Test" (case đầu theo "Bước tái hiện"), `RG` và dòng riêng trong tóm tắt PR; hai bug sửa cùng hàm thì gộp thành một task, ghi cả hai mã. `plan/bug_fixes.md` vượt 25 KB → tách phần dư sang `bug_fixes_2`.
- Bug sửa cùng code với một yêu cầu tính năng, hoặc cần code của branch tính năng: gộp vào branch tính năng đó là câu hỏi của Pha 1 (như hai yêu cầu phụ thuộc nhau).
- Tên `SP-NN/<slug>`: `NN` hai chữ số; `<slug>` snake_case tiếng Anh `a-z0-9_`, ≤ 40 ký tự, không trùng trong sprint, không phải `release`, `sprint_docs`, `history`. Kiểm `git ls-remote --heads origin 'SP-NN/*'`.
- Mọi branch tách từ cùng một gốc cố định của `staging` (commit mà `SP-NN/release` tách ra) và không chờ PR trước, nên task của một branch **không được phụ thuộc** code của branch khác. Hai branch thêm vào cùng chỗ của một file chung (key i18n cuối file, bindings, router) dễ xung đột khi merge: ghi file đó vào phần rủi ro của `plan.md`. Yêu cầu phụ thuộc nhau, hoặc hai yêu cầu sửa cùng code: gộp branch là câu hỏi của Pha 1.

## Nhóm chạy
Trong "Thứ tự chạy" của `plan/<slug>.md`. Mặc định tuần tự; một nhóm song song chỉ khi **tất cả** đều đúng:
- Không chung file nào, kể cả file dùng chung: locale i18n, mã thông báo, `alias.go`, `go.mod`, `Cargo.toml`, `package.json`, lockfile, code sinh (`frontend/bindings/**`, `internal/pkg/db/sqlc/**`).
- Không task nào cần kết quả của task khác: B dùng "API cho Go" mới/đổi của N thì chờ N; F dùng bindings, model hay event mới/đổi thì chờ B và bước bindings. Hợp đồng đã chốt là chưa đủ khi task sau cần code thật để build hoặc test (không áp cho tester viết trước: test viết trước được phép chưa biên dịch).
- Task B sinh lại bindings hoặc sqlc không chung nhóm với task F.
- Mỗi task chạy cùng tester của lớp nó (tester viết trước chạy trước); hai task cùng lớp chỉ chung nhóm khi file test của chúng cũng không trùng.
Thêm lý do ngắn vì sao các task trong nhóm không đụng nhau. Chưa chắc → tuần tự.

## Bảng Verify Playwright
Bắt buộc cho mọi branch có task F: ≥ 1 case `auto-ui`, mỗi case một dòng (hành động chính → kết quả thấy trên UI), suy ra từ tiêu chí chấp nhận, không có selector hay code. Branch không có task F: bỏ bảng (luật ở `verify-e2e.md`). Case cần **bản desktop thật** (app khởi động và nạp DLL, vùng kéo và phóng to cửa sổ, luồng gọi Go qua IPC desktop) ghi chế độ `auto-desktop`; tối đa 3 case mỗi sprint vì mỗi lần build và mở app mất vài phút. Dialog native: `manual`.


## Kéo thả file
Branch có tiêu chí kéo file từ ngoài vào app (Wails `EnableFileDrop`, `data-file-drop-target`, sự kiện `WindowFilesDropped`):
- **Hợp đồng**: id phần tử đích; event Go gửi FE (tên, payload: đường dẫn tuyệt đối, id đích) nếu FE xử lý tiếp; hàm Go nhận danh sách đường dẫn.
- **Go**: callback `WindowFilesDropped` chỉ chuyển `DroppedFiles()` và `DropTargetDetails().ElementID` sang một hàm có test trong `<file>_test.go`, file thật trong `t.TempDir()`: file, thư mục, đường dẫn không tồn tại, tên Unicode/khoảng trắng, nhiều file, id đích lạ. Chính callback ghi "Không test được" kèm lý do.
- **FE (vitest)**: listener event (mock `@wailsio/runtime`) cập nhật store/UI; phần tử đích có `data-file-drop-target` và đúng id; handler kéo thả HTML trong app bỏ qua `dataTransfer.types` có `Files`.
- **Verify Playwright**: ≥ 1 case `auto-ui` "giả lập kéo thả" (`e2e-spec.md`) khi Go gửi đường dẫn sang FE qua event; Go xử lý luôn trong callback → case đó `manual`, test Go là bằng chứng.
- **Checklist verifier**: dòng "Kéo thả: <test Go>, <test vitest>, <mã VF> đều PASS".
- **Kéo thật của hệ điều hành**: case `auto-desktop` dùng `dropFiles` (`e2e-spec.md`), mong đợi giống case giả lập; máy khoá màn hình → `BLOCKED`, vào báo cáo B5.

## UI Rust (task U)
Branch có task `U` (`rust-ui`): `plan/<slug>.md` (plan đã tách: file task) có mục **"API component"**, mỗi component hay API của egui/GPUI Kit mà task dùng một dòng gọn: tên, phiên bản đã ghim, chữ ký hoặc builder/props cần dùng, ví dụ ≤ 6 dòng, link tài liệu. Chỉ ghi phần task dùng, không chép cả trang. Thư mục crate nằm ngoài `rust/` (ví dụ `tools/erd-gpui-trial/`), test ở `<crate>/tests/`.

## Plan lớn: tách theo task
`plan/<slug>.md` sắp vượt 25 KB (branch nhiều task, task U nhiều bước đo, sửa nhiều vòng) → tách, vẫn **một branch**:
- `plan/<slug>.md` (≤ 25 KB) giữ phần chung của branch: Thứ tự chạy, Hiện trạng và bảng tác động, Quyết định kỹ thuật, "Hợp đồng giữa các lớp" **chỉ phần ≥ 2 task dùng**, bảng **Task** (mã, tên, file task, tester, phụ thuộc), Test hồi quy, Checklist verifier, Verify Playwright, Checklist review, Tiêu chí xong của branch.
- Mỗi task một file `plan/<slug>/<mã>.md` (≤ 12 KB, mẫu `sprints/_template/plan-task.md`): hợp đồng riêng của task (chữ ký, dữ liệu), "API component" mà task dùng (task U), các dòng của §Chuẩn task, "Case mới" của task.
- Agent code và tester đọc file task của mình thay cho mục task trong `plan/<slug>.md`; trong `plan/<slug>.md` vẫn đọc đúng các mục prompt của họ nêu.
- **Sửa giữa sprint** (mọi plan, tách hay không): sửa tại chỗ, plan chỉ giữ bản đang áp dụng. Bước đã xong rút còn một dòng `XONG (log NN): <kết quả>`; bước, ngưỡng hay cách đo bị thay chỉ để lại một dòng ở `plan/history.md` (không chép nguyên văn). Branch đang làm có plan vượt trần: không viết lại cả plan (tốn hơn phần tiết kiệm); task nào planner sửa thì chuyển task đó sang file riêng, chỉ giữ bản đang áp dụng.

## Tài liệu người dùng (PDF)
Branch sửa `docs/user-guide/**` (branch tài liệu người dùng, vd `SP-NN/user_docs`) **luôn đứng cuối bảng Branch** và là ngoại lệ của §Branch: tách từ `origin/SP-NN/release` sau khi người dùng merge mọi PR tính năng, nên task của nó được dựa vào code của các branch trước (ảnh chụp, tên nút, luồng mới). Plan ghi rõ branch tính năng nào nó cần. PDF vẫn dựng bằng `docs/scripts/build-pdf.mjs` (không thay bằng cách khác). "Checklist verifier" có dòng "`python docs/scripts/check-pdf.py docs/user-guide` ĐẠT" (mở được, đủ heading, đúng hệ chữ của từng ngôn ngữ, đủ ảnh, các ngôn ngữ cùng số mục và ảnh). Case `manual` chỉ còn xem bằng mắt vài trang có ảnh và bảng (chữ vỡ thành ô vuông). Task ghi: script báo lỗi về font, ảnh hay mục lục → agent đọc `.claude/skills/pdf/SKILL.md` để tìm nguyên nhân trong PDF.

## Tự kiểm (trước khi trả kết quả)
- [ ] Không còn câu hỏi mở; mọi câu trả lời đã áp vào task của nó.
- [ ] Mọi task có đủ dòng bắt buộc, không có chữ bị cấm: chạy `grep -nE 'tuỳ agent|nếu cần|có thể|v\.v\.|tương tự|\.\.\.' plan/<slug>.md plan/<slug>/*.md`; mỗi dòng trúng đã sửa, hoặc là trích nguyên văn yêu cầu/code mẫu.
- [ ] Mọi bước của "Bước thực hiện" có case trong "Test" (hoặc lý do không test được); mọi "Tiêu chí xong" đủ tên để viết test trước code; mọi task chạm đường nóng có case `PERF`.
- [ ] Hợp đồng Rust ↔ Go ↔ FE, mã thông báo (chữ `en`), key i18n (chữ `en`), event đã chốt, và task của mọi lớp dùng đúng các tên đó. Go ↔ FE ghi đủ đường dẫn module binding TS, tên hàm và kiểu, vì tester viết trước của mọi lớp viết test trước khi có code.
- [ ] Mọi symbol bị sửa trong bảng ảnh hưởng và mọi file trong "File bị ảnh hưởng" của `investigation.md` có `RG` hoặc lý do.
- [ ] Mọi tiêu chí chấp nhận trong `requirement.md` ứng với ≥ 1 task và tiêu chí xong.
- [ ] Task UI nói rõ cách giữ đúng ở cả 3 cỡ UI.
- [ ] Mọi branch có task F có bảng **Verify Playwright** với ≥ 1 case `auto-ui` có kết quả mong đợi thấy được trên UI.
- [ ] Mọi `plan/<slug>.md` có **Thứ tự chạy**; mọi nhóm song song đạt **Nhóm chạy** kèm lý do.
- [ ] Mọi branch trong bảng Branch có `plan/<slug>.md` đầy đủ ngay trong lần này (không branch nào "lập sau"). Các branch độc lập; mỗi task nằm ở đúng một branch và trong `plan/<slug>.md` (hoặc `plan/<slug>/<mã>.md`) của branch đó; `plan.md` chỉ chứa phần dùng chung (không có task, RG, checklist hay hợp đồng chỉ một branch dùng).
- [ ] Mỗi `plan/<slug>.md` tự đủ: task trỏ tới "Hợp đồng giữa các lớp" của nó (hoặc `plan.md` §4 nếu dùng chung), không chép lại, không trỏ tới task của branch khác.
- [ ] Mọi thứ trong "Hiện trạng" lấy từ `investigation.md` (hoặc dòng đã đọc theo nó), hoặc được ghi "chưa xác minh".
- [ ] `wc -c` trong giới hạn (`plan.md` 12 KB, `plan/<slug>.md` 25 KB, file task 12 KB; vượt → §Plan lớn); không chép chữ từ investigation/quy ước/`plan.md`; không có dòng task chỉ nói "không có".
