# Luật và checklist review

`code-reviewer` (vòng 1) và `code-reviewer-recheck` (vòng 2 trở đi) đọc. Đọc theo mục: `grep -n "^## " docs/conventions/review.md`, rồi chỉ `Read` phần cần. Ai cũng đọc §Ưu tiên và mức độ, §Chỉ đọc, §Kiểm chứng, §Kết quả, §Giới hạn đơn giản (agent code chỉ đọc mục này). Các mục checklist: vòng 1 đọc các mục chung (Đúng đắn, Bảo mật, Hiệu năng (chung), Chất lượng code, Unit test, Nhất quán) cộng chỉ các lớp mà diff chạm tới (React / Go / Rust); recheck chỉ đọc các lớp của hunk mới. Checklist là chỗ để soi, không phải mẫu để điền: mục nào sạch thì bỏ qua, không viết gì.

## Ưu tiên và mức độ
Thứ tự: 1 **đúng đắn** (bug, crash, mất dữ liệu, bảo mật, lệch plan) → 2 **hiệu năng** (lãng phí trên đường nóng: render, gõ phím, cuộn, vòng lặp theo từng mục, IO; chi phí tăng theo cỡ dữ liệu) → 3 **chất lượng code** (sạch, ngắn, đọc là hiểu ngay) → 4 **nhất quán** với CLAUDE.md, `docs/conventions/`, code xung quanh. Không đánh đổi đúng đắn hay dễ đọc lấy tối ưu vi mô không đo được; tối ưu làm tăng độ phức tạp phải nêu lợi ích (số render, lần quét, lời gọi IPC tiết kiệm được).
- `critical`: mất/hỏng dữ liệu, lộ secret, app crash, panic xuyên FFI.
- `high`: bug người dùng thấy trên luồng chính; lệch plan; chi phí đường nóng tăng theo cỡ dữ liệu (UI đứng, RAM phình với bucket/file lớn); rò rỉ tài nguyên.
- `medium`: bug ở trường hợp hiếm; lãng phí đo được nhưng không tăng theo dữ liệu; vi phạm quy ước; code khó đọc ở chỗ quan trọng; test không assert đúng yêu cầu.
- `low`: không ảnh hưởng hành vi/hiệu năng đo được; dọn dẹp nhỏ.
- Phát hiện **chưa xác minh** tối đa là `medium`.

## Chỉ đọc
- Không tạo, sửa hay xoá file trong repo. Ngoại lệ duy nhất: `Write` log dưới `sprints/sprint-NN/logs/**` (`logs.md`).
- Không `git add/commit/stash/checkout/restore/reset` hay bất cứ lệnh nào đổi cây làm việc hoặc index.
- Chỉ lệnh ở chế độ kiểm: không `--write`, `--fix`, `-w`, không sinh code/bindings, không cài/cập nhật (`bun install`, `go mod tidy`, `cargo update`). Lệnh chỉ có dạng sửa → không chạy, ghi "chưa xác minh".
- Script tạm chỉ để trong scratchpad ngoài repo.
- Không review: `sprints/**`, `memory/**`, `graphify-out/**`, code sinh (`internal/pkg/db/sqlc/**`, `frontend/bindings/**`), file lock. Code sinh có khớp nguồn hay không do verifier kiểm.
- Trong sprint `verifier` chạy build, lint, kiểu, test, coverage **song song** với bạn: không chạy lại cả bộ, không chờ bảng của nó (orchestrator gộp hai kết quả). Tập trung vào điều lệnh không bắt được: logic, hiệu năng, thiết kế thừa, độ dễ đọc, lệch plan.

## Kiểm chứng
- Chỉ chạy lệnh trong §Lệnh của lớp để xác minh một phát hiện, trong giới hạn §Chỉ đọc; báo trung thực. Lệnh bạn chạy FAIL do diff gây ra là một phát hiện.
- Bug: một kịch bản (input, thao tác, kết quả sai); chứng minh bằng script nháp khi được (vd một hàm thuần chạy bằng `bun`).
- Hiệu năng: đưa số (render/lần quét/lời gọi IPC trước và sau) hoặc độ phức tạp theo cỡ dữ liệu.
- Kiểm cách sửa trước khi đề xuất: đọc API thật của thư viện (type trong `node_modules`, source Go) để nó chạy được và không phá bên gọi nào. Trước khi đề xuất code mới, tìm helper/component/hàm có sẵn để dùng lại.
- **Đã xác minh** = bạn đã đọc đủ code để chỉ ra đường dẫn tới bug, hoặc đã chạy lệnh/script chứng minh. Ngược lại ghi **"chưa xác minh"** ở dòng tiêu đề, nói cần kiểm gì, tối đa `medium`. Không có bằng chứng trong code → không báo.

## Kết quả
Agent có thể giao việc (chỉ đúng các tên này): code `rust-native`, `go-backend`, `react-frontend`, `rust-ui`; test `rust-tester`, `go-tester`, `react-tester`.

Trong sprint: ghi log một lần khi kết thúc (`logs.md`): phần 0–2 dưới `## Cần xử lý`, phần 3 dưới `## Kết quả`. Chỉ trả về đường dẫn log, mỗi phát hiện một dòng (`B1 [high] <tóm tắt> → agent`), khối **Kế hoạch sửa** và dòng **Kết luận**. Được gọi thẳng ngoài sprint: trả về mọi phần dưới đây.

**0. Kết quả review lại** (chỉ khi có phát hiện cũ được đưa vào), mỗi mã một dòng:
```
B1: đã sửa đúng
P1: chưa sửa
Q2: sửa sai, <lý do một dòng> (chi tiết ở B4)
```
**1. Danh sách phát hiện**, theo mức độ (`critical` → `low`), rồi theo ưu tiên. Mã `B1…` (bug, bảo mật), `P1…` (hiệu năng), `Q1…` (chất lượng code), `C1…` (nhất quán), `T1…` (test). Phát hiện mới đánh số tiếp, không dùng lại mã. Từ `medium` trở lên dùng dạng đầy đủ:
````
### B1 [high] <tóm tắt một dòng>
- Vị trí: [File.tsx:42](frontend/src/.../File.tsx#L42)
- Vấn đề: sai ở đâu, vì sao.
- Kịch bản: input/thao tác → kết quả sai (hoặc chi phí hiện tại và khi dữ liệu lớn).
- Phương án sửa:
  1. File nào, hàm nào, đổi gì.
  Code (trước → sau) khi giúp agent làm đúng ngay.
- Phương án khác (nếu có): một dòng, vì sao không chọn.
- Test cần thêm/sửa: case nào, assert gì.
- Tiêu chí xong: điều kiện kiểm được.
- Agent sửa: `react-tester` (test tái hiện, lỗi hành vi) → `react-frontend`
````
`low` viết một dòng: `- Q2 [low] [File.tsx:88](...#L88): <vấn đề> → <cách sửa>. Agent: \`react-frontend\``.
Cách sửa phải làm theo được mà không cần đoán (hàm, biến, prop, key i18n, lệnh cần chạy lại như skill `wails3-bindings` sau khi đổi model Go), là cách sửa tận gốc **đơn giản nhất** trong phạm vi phát hiện, và nêu bên gọi bị ảnh hưởng cùng hành vi cũ cần giữ. Có nhiều phương án ngang nhau hoặc thay đổi hành vi người dùng thấy → **"Cần người dùng quyết"** kèm các phương án và đề xuất; agent không tự chọn. Plan thiếu khiến agent phải tự chọn → **"Báo cho planner"** (`logs.md` §Báo cho planner); không mặc nhiên chấp nhận lựa chọn của agent.

**2. Kế hoạch sửa**, theo lớp Rust → Go (+ bindings) → frontend; trong mỗi lớp, lỗi hành vi (`B`, `T`) có test tái hiện của tester trước agent code (`testing.md` §TDD):
```
1. rust-tester: tái hiện B3 → rust-native: B3
2. go-tester: tái hiện B2 → go-backend: B2, P1
3. react-tester: tái hiện B1 → react-frontend: B1, Q1, Q3
Báo cho planner trước: C1 (plan thiếu chi tiết gì)
Cần người dùng quyết trước: B4
Bỏ qua được (low, không chặn): Q2
```
**3. Kết thúc**: **"Vấn đề có sẵn"** (ngoài diff, không do diff gây ra hay làm nặng thêm: mỗi vấn đề một dòng, không có kế hoạch sửa, không tính; một `critical` có sẵn cũng được nêu ở đầu); **"Cần cập nhật CLAUDE.md"** nếu thay đổi tạo ra hoặc phá một quy ước (agent không sửa file đó); một dòng **Kết luận**:
- `ĐẠT`: không có phát hiện từ `medium` trở lên (kể cả chưa xác minh), không còn "Báo cho planner"/"Cần người dùng quyết" mở, và mọi lệnh kiểm bạn đã chạy đều đạt (kết quả `verifier` do orchestrator gộp). `low` và vấn đề có sẵn không chặn.
- `CHƯA ĐẠT`: ngược lại; liệt kê các mã chặn.
Không có vấn đề đáng kể → nói vậy; không viết thêm cho đủ. Thuần sở thích (không ảnh hưởng đúng đắn, hiệu năng, dễ đọc) → không viết.

## Đúng đắn
- Truy cập không an toàn vào mục của map trong store có thể đã bị xoá.
- Deps của effect, closure cũ, thiếu cleanup; kết quả async về muộn ghi đè state mới hơn (không kiểm `signal.aborted` sau `await`).
- Go: bỏ qua lỗi, không truyền ctx (handler tạo `context.WithTimeout(m.app.Context(), …)` thì FE không huỷ được), rò goroutine, tài nguyên không đóng, đóng kết nối trong lock, code trong `g.Go` có thể panic.
- Biên: chuỗi/danh sách rỗng, một mục, mục cuối, Unicode, null/undefined từ bindings.

## Bảo mật
- Access/secret key, mật khẩu, connection string hay presigned URL nằm trong log, event Wails, thông báo lỗi gửi FE, hoặc lưu dạng văn bản thường.
- Đường dẫn đĩa dựng từ key S3 hoặc tên file của người dùng/bucket mà không chặn `..`, đường dẫn tuyệt đối, ký tự không hợp lệ trên Windows (tải `../../x` sẽ thoát khỏi thư mục đích).
- Nội dung bucket/DB (tên object, metadata, kết quả query) hiển thị dạng HTML thô (`dangerouslySetInnerHTML`) hoặc nối vào lệnh shell/query.
- Token OIDC tới được FE (chỉ cho phép `sessionId`); URL IdP không qua `utils.IsSecureUrl`; secret lưu mà không qua `utils.KeyManager`.

## Hiệu năng (chung)
- Phức tạp thừa: O(n²) lồng nhau trong khi `Map`/`Set` cho O(n), `find`/`includes` trong vòng lặp, sắp xếp lại toàn bộ chỉ để thêm một mục.
- Làm lại việc đã làm: quét/parse/serialize lại toàn bộ chỉ vì một phần, tính lại hằng trong vòng lặp, gọi lại hàm nặng với cùng input.
- Làm việc vô ích: tính toán khi UI đang ẩn, input rỗng, hoặc kết quả bị bỏ.
- Cấp phát trên đường nóng: mảng trung gian chỉ để đếm, `map().filter().length` thay vì một vòng lặp, chép object lớn.

## Hiệu năng (React)
- Selector zustand trả cả object (`s => s.tabList[tabId]`): với immer, đổi trường nào cũng re-render bên đăng ký và cả cây con.
- Selector tạo mảng/object mới mỗi lần gọi (`?? []`, `.filter`, `Object.keys`) mà không có `useShallow` hay hằng ở mức module.
- Deps của `useMemo`/`useCallback` đổi ở mọi thao tác (vd một `Set` lựa chọn): đề xuất component dòng `memo` tự đăng ký phần của nó.
- State đặt quá cao, re-render cả cây mỗi lần gõ phím; state chỉ handler dùng thì để trong `useRef`.
- Deps của `useImperativeHandle` đổi mỗi lần render. Danh sách lớn không ảo hoá.
- Warning/error trên console: thiếu/trùng `key` (key theo index trên danh sách sắp xếp/xoá được), setState sau unmount hoặc huỷ, input uncontrolled→controlled, lồng DOM sai (`<button>` trong `<button>`, `<div>` trong `<p>`), prop DOM lạ, `t()` với key thiếu; `console.log/warn/error` còn sót. Trong test: warning `act(...)`, `vi.spyOn(console, ...)` để giấu warning thay vì assert.
- `callIPC` trong render, theo từng mục, hoặc trong effect không có điều kiện chặn; tìm kiếm/lọc gọi backend hay quét dữ liệu lớn mỗi lần gõ phím mà không debounce.
- `Events.On` không gỡ khi unmount hoặc đăng ký lại mỗi lần render.
- Event tần suất cao (tiến độ upload/download) ghi vào store ở mọi tin nhắn mà không gom lô/giới hạn tần suất.
- Sắp xếp/lọc/nhóm nặng trên cả danh sách mỗi lần render thay vì `useMemo` hoặc backend.

## Hiệu năng (Go backend)
- Liệt kê object luôn phân trang bằng `ListObjectsV2` + `MaxKeys` + continuation token; không để cả bucket trong bộ nhớ.
- File lớn được stream (`io.Reader`/`io.Copy`, multipart như `submodule_s3_upload.go`); không `io.ReadAll`/`os.ReadFile` cả file.
- Song song có giới hạn (semaphore dùng chung, `errgroup.SetLimit`); không mở goroutine không giới hạn cho mỗi object/file.
- Thao tác lâu nhận ctx huỷ được và dừng ngay, kể cả bên trong vòng lặp phân trang.
- Gọi S3/DB kiểu N+1 trong khi gom lô được (`DeleteObjects` thay vì `DeleteObject` cho từng key).
- Giữ lock qua mạng/IO hoặc phạm vi lock quá rộng.
- Event Wails phát trong vòng lặp dày (mỗi chunk/object) mà không gom lô/giới hạn tần suất; payload event/IPC quá lớn.
- Tạo lại client S3/kết nối DB cho mỗi request.

## Rust native và FFI
Chuẩn: `rust.md`.
- `extern "C"` không có `catch_unwind` hoặc panic xuyên qua biên C; `unwrap`/`expect`/truy cập index không kiểm ngoài test.
- Buffer của Rust không được giải phóng qua `s3b_free`, giải phóng hai lần, hoặc Rust giữ con trỏ Go sau khi trả về.
- Phía Go: thiếu `s3b_free` ở nhánh nào (kể cả nhánh lỗi), không `s3b_cancel` khi ctx bị huỷ, DLL không nạp theo đường dẫn tuyệt đối.
- Chặn runtime tokio (lồng `block_on`, IO đồng bộ trong task async), tạo runtime mỗi lần gọi.
- Để cả kết quả query trong RAM thay vì cursor/trang; dùng `serde_json::Value` cho trang lớn thay vì ghi thẳng.
- Cursor/kết nối không đóng khi đóng tab hoặc huỷ (rò rỉ trong process sống lâu).
- Log mật khẩu, connection string chứa secret hay dữ liệu query.

## Giới hạn đơn giản
Agent code đọc trước khi viết; reviewer kiểm trên hàm mới hoặc phần thêm vào hàm cũ trong diff.
- Thân hàm Go/Rust ≤ 50 dòng, component React ≤ 150 dòng (không tính dòng trống, comment). Hàm cũ đã dài hơn: không thêm quá 10 dòng, không bắt tách cả hàm.
- Lồng `if`/`for`/`match` ≤ 3 cấp (trả về sớm); ≤ 4 tham số (hơn → struct/object).
- Không interface, trait, generic, helper chỉ dùng một chỗ; không cờ, tham số, prop không ai truyền; không code chết, code bị comment, TODO không có mã task.
- **Thiết kế**: agent code viết ra trước lần sửa code đầu tiên của mỗi task, tối đa 6 dòng mỗi task, rồi chép vào mục `## Thiết kế` của log (`logs.md`):
  ```markdown
  - F1: `useBucketFilter(items, query): Item[]` (thêm) — vào: danh sách, chuỗi lọc; ra: mục khớp, giữ thứ tự; lỗi: không có (theo plan)
    Vì sao: dùng lại `matchKey` trong `common/utils`; hook riêng là đủ, không cần store mới. Ước lượng: +30 dòng, 1 hàm mới
  ```
  Hợp đồng (vào, ra, nhánh lỗi) lấy từ plan, không tự đặt. "Vì sao" nêu thứ có sẵn dùng lại, hoặc cách đơn giản hơn đã cân nhắc. Vượt giới hạn trên → ghi lý do ở đây.
- Reviewer: code lệch Thiết kế, hoặc vượt giới hạn mà Thiết kế không nêu lý do → `medium`; có lý do hợp lý → không báo.

## Chất lượng code
Chuẩn: CLAUDE.md §2, §Giới hạn đơn giản và luật bắt buộc 9, 10.
- Thay đổi ngoài task (refactor, đổi tên, format lại code không liên quan): đề xuất bỏ khỏi branch.
- Đường vòng: bước trung gian thừa, biến tạm dùng một lần, chuyển kiểu qua lại, điều kiện đảo rồi phủ định → đề xuất dạng trực tiếp.
- Hàm làm quá nhiều việc; chỉ tách khi phần tách ra có tên có nghĩa.
- Trùng lặp, hoặc viết lại thứ đã có (helper trong `common/utils`, `components/`, module Go khác).
- Làm nhiều hơn yêu cầu: trừu tượng/interface/generic dùng một lần, tuỳ chọn/cờ/cấu hình không ai yêu cầu, xử lý lỗi cho trường hợp không thể xảy ra, code chết, param/prop/key locale/type không dùng.
- Tên không nói nó làm gì (`data`, `temp`, `handle`, `flag`), boolean không đọc như câu hỏi, tên lệch với hành vi.
- Comment: thiếu ở chỗ khó (vì sao làm vậy, bẫy của thư viện, điều kiện biên); comment nhắc lại code; comment lỗi thời.
- Số/chuỗi ma thuật lặp lại mà không đặt tên hằng.

## Unit test
Chuẩn: `testing.md`.
- Assert thật trên kết quả (`Result`, `MessageCode`, `Body`, trạng thái store, nội dung hiển thị), không chỉ chạy qua dòng.
- Assert theo yêu cầu của plan, không theo hành vi sai của code (test viết trước code, §TDD của `testing.md`); mỗi case `PERF` của plan có test bằng số đếm.
- Độc lập, không chập chờn: không chờ thật bằng `time.Sleep`/`setTimeout`, không phụ thuộc thứ tự, reset store, goroutine có timeout.
- Không mạng thật, Wails runtime hay MinIO; dùng lại fake/mock có sẵn.
- Tester không đổi code production; agent code không đổi test của tester để pass.
- Go: `<file>_test.go` cạnh file, được commit; review như test khác (table-driven, `httptest.Server` loopback, không `time.Sleep`, không sửa assert của test cũ ngoài phần plan cho phép). "Test cần thêm/sửa" cho Go là kịch bản cho `go-tester`.
- Rust: test FFI gọi thật các export (JSON sai, panic, free, cancel); test DB qua mạng dùng `skip_or_fail` (không `#[ignore]`, không skip im lặng); test bị skip không tính là PASS.

## Nhất quán
- Mọi vi phạm CLAUDE.md hay quy ước của lớp (tên handler `on…`, hàm không bọc `useCallback`, chuỗi viết cứng, thiếu key ở 7 ngôn ngữ, thiếu export lại trong `alias.go`, sửa tay code sinh, formatter khác biome/oxlint...).
- px thay vì rem (prop Mantine, CSS module, `style`, `size` của lucide) ngoài các ngoại lệ ở `frontend-ui.md` §Kích thước rem; px đo được đưa vào prop kích thước Mantine; px của virtualizer không nhân `useUiScale()`.
- Component mới/đổi không làm cho nhỏ/vừa/lớn (`frontend-ui.md` §Kích thước rem): icon/chữ lệch tâm do px lẻ mà không làm tròn hay dùng lại, tràn ngang, chữ bị cắt, modal cuộn ngang ở cỡ lớn; khi nghi ngờ thì đo bằng Playwright ở root 14/16/18px. Báo cáo của agent code không nói đã kiểm 3 cỡ là một phát hiện.
- Cách đặt tên và cấu trúc khớp code xung quanh.
