# Checklist review

> `CLAUDE.md` (luật chung, mục 1–4) vẫn áp dụng. Chỉ `code-reviewer` đọc, đúng mục của lớp mà diff chạm tới.

Checklist dưới đây là nơi cần nhìn, không phải danh sách phải điền đủ. Mục nào không có vấn đề thì bỏ qua, không ghi. Lấy mục lục bằng `grep -n "^## "` rồi `Read` đúng mục.

## Tính đúng đắn

- Truy cập không an toàn vào map trong store khi entry có thể đã bị xoá.
- Dependency của effect, stale closure, thiếu cleanup; kết quả async về muộn ghi đè state mới (thiếu kiểm `signal.aborted` sau `await`).
- Go: bỏ qua error, không truyền context (handler tự tạo `context.WithTimeout(m.app.Context(), …)` thì frontend không huỷ được), goroutine leak, tài nguyên không được đóng, đóng connection bên trong lock, code trong `g.Go` có thể panic.
- Biên: chuỗi rỗng, danh sách rỗng, một phần tử, phần tử cuối, Unicode, giá trị null/undefined từ binding.

## Bảo mật

- Access key, secret key, password, connection string hoặc presigned URL lọt vào log, event Wails, message lỗi trả về frontend, hoặc lưu ra đĩa dạng rõ.
- Đường dẫn ghi ra đĩa dựng từ key S3 hoặc tên file do người dùng/bucket cung cấp mà không chặn `..`, đường dẫn tuyệt đối, ký tự không hợp lệ trên Windows (tải object `../../x` ghi ra ngoài thư mục đích).
- Nội dung từ bucket/DB (tên object, metadata, kết quả query) render dưới dạng HTML thô (`dangerouslySetInnerHTML`) hoặc ghép vào lệnh shell/câu query.
- Token OIDC lọt ra frontend (frontend chỉ được giữ `sessionId`); URL lấy từ IdP không qua `utils.IsSecureUrl`; secret lưu mà không mã hoá qua `utils.KeyManager`.

## Hiệu năng (chung)

- Độ phức tạp thừa: vòng lặp lồng O(n²) khi dùng `Map`/`Set` được O(n), `find`/`includes` trong vòng lặp, sort lại cả danh sách khi chỉ thêm một phần tử.
- Làm cùng một việc nhiều lần: quét/parse/serialize lại cả dữ liệu khi chỉ cần một phần, tính lại giá trị không đổi trong vòng lặp, gọi lại hàm nặng với cùng input.
- Làm việc không ai dùng: tính kết quả khi UI đang ẩn, khi input rỗng, khi kết quả sẽ bị bỏ.
- Cấp phát thừa ở đường nóng: tạo mảng trung gian chỉ để đếm, `map().filter().length` thay cho một vòng lặp, copy cả object lớn.

## Hiệu năng (React)

- Selector zustand trả về cả object (`s => s.tabList[tabId]`): với immer, bất kỳ field nào thay đổi cũng re-render subscriber và toàn bộ cây con.
- Selector tạo array/object mới mỗi lần gọi (`?? []`, `.filter`, `Object.keys`) mà không có `useShallow` hoặc hằng số ở cấp module.
- `useMemo`/`useCallback` có deps thay đổi sau mỗi tương tác (ví dụ một `Set` selection), làm memo vô dụng; đề xuất tách row component dùng `memo` và tự subscribe vào slice của nó.
- State đặt quá cao làm cả cây re-render theo mỗi phím gõ; state chỉ dùng trong handler nên để trong `useRef`.
- Deps của `useImperativeHandle` thay đổi mỗi lần render.
- Danh sách lớn không virtualize.
- Code gây warning/error trong console của React: thiếu hoặc trùng `key` (dùng index làm key cho list có thể sắp xếp/xoá), setState sau unmount hoặc sau khi request bị huỷ, chuyển input từ uncontrolled sang controlled, DOM lồng sai (`<button>` trong `<button>`, `<div>` trong `<p>`), prop lạ truyền xuống DOM, `t()` với key không tồn tại. Còn sót `console.log/warn/error` trong code production. Trong test: cảnh báo `act(...)`, hoặc `vi.spyOn(console, ...)` dùng để che warning thay vì assert.
- Gọi `callIPC` trong render, trong vòng lặp từng item, hoặc trong effect thiếu điều kiện chặn gọi lặp; ô tìm kiếm/filter gọi backend hoặc quét dữ liệu lớn theo từng phím mà không debounce.
- Đăng ký `Events.On` mà không huỷ khi unmount, hoặc đăng ký lại mỗi lần render.
- Sự kiện tần suất cao (tiến độ upload/download) ghi thẳng vào store ở mỗi lần nhận mà không gộp/throttle, làm re-render cả danh sách.
- Tính toán nặng (sort/filter/group cả danh sách object) chạy lại mỗi render thay vì `useMemo` hoặc làm ở backend.

## Hiệu năng (Go backend)

- Liệt kê object: luôn phân trang bằng `ListObjectsV2` với `MaxKeys` và continuation token; không gom toàn bộ bucket vào bộ nhớ rồi mới trả về.
- File lớn: upload/download phải stream (`io.Reader`/`io.Copy`, multipart như `submodule_s3_upload.go`); không `io.ReadAll`/`os.ReadFile` cả file vào RAM.
- Goroutine song song phải có giới hạn (semaphore dùng chung, `errgroup.SetLimit`); không mở một goroutine cho mỗi object/file không giới hạn.
- Thao tác dài phải nhận context huỷ được và dừng ngay khi bị huỷ, kể cả trong vòng lặp phân trang.
- Gọi S3 hoặc truy vấn DB lặp theo từng item (N+1) khi có thể gộp (ví dụ `DeleteObjects` theo lô thay vì `DeleteObject` từng key).
- Giữ lock trong khi gọi mạng/IO, hoặc lock phạm vi quá rộng làm nghẽn các request khác.
- Emit event Wails trong vòng lặp chặt (mỗi chunk/mỗi object) thay vì gộp hoặc giới hạn tần suất; payload event/IPC quá lớn (trả cả danh sách khi chỉ cần một trang).
- Tạo lại S3 client/kết nối DB cho mỗi request thay vì dùng lại kết nối đã có.

## Rust native và ranh giới FFI

Chuẩn: `docs/conventions/rust.md`.

- Hàm `extern "C"` thiếu `catch_unwind`, hoặc panic có thể thoát qua ranh giới C; `unwrap`/`expect`/index không kiểm ngoài test.
- Buffer cấp ở Rust nhưng không giải phóng qua `s3b_free`, giải phóng hai lần, hoặc Rust giữ con trỏ do Go truyền vào sau khi hàm trả về.
- Phía Go: không gọi `s3b_free` trên mọi nhánh (kể cả lỗi), không gọi `s3b_cancel` khi ctx bị huỷ, load DLL không bằng đường dẫn tuyệt đối.
- Chặn tokio runtime (`block_on` lồng trong async, IO đồng bộ trong task async), tạo runtime mới mỗi lần gọi.
- Đọc cả kết quả query vào RAM thay vì cursor/trang; dựng `serde_json::Value` cho cả trang lớn khi có thể ghi thẳng.
- Cursor/connection không được đóng khi đóng tab hoặc khi request bị huỷ (leak trong process app, không có restart).
- Log password, connection string có secret hoặc dữ liệu truy vấn.

## Chất lượng code: sạch, dễ hiểu, không vòng vo, không thừa

Chuẩn: mục 2 và luật 9, 10 của `CLAUDE.md`.

- Thay đổi ngoài task: refactor, đổi tên, format lại code không liên quan tới plan (làm diff khó review và dễ sinh lỗi hồi quy). Đề xuất bỏ khỏi branch.
- Đường đi vòng: chuyển dữ liệu qua nhiều bước trung gian, biến tạm chỉ dùng một lần, chuyển kiểu qua lại, điều kiện viết ngược rồi phủ định lại. Đề xuất cách viết thẳng.
- Lồng sâu: `if` lồng quá 2–3 tầng hoặc `else` sau `return`; đề xuất early return.
- Hàm làm nhiều việc hoặc dài khó theo dõi; tách khi phần tách ra có tên rõ nghĩa, không tách chỉ để ngắn.
- Trùng lặp: logic chép ở nhiều nơi, hoặc viết lại thứ đã có sẵn (helper trong `common/utils`, component trong `components/`, hàm ở module Go khác).
- Thừa so với yêu cầu: abstraction/interface/generic cho code chỉ dùng một lần, option/flag/cấu hình không ai yêu cầu, xử lý lỗi cho tình huống không thể xảy ra, code chết, tham số/prop/key locale/type không dùng.
- Tên không nói đúng việc (`data`, `temp`, `handle`, `flag`), boolean không đọc được như câu hỏi, tên lệch nghĩa so với hành vi sau khi sửa.
- Comment: thiếu comment ở chỗ khó (vì sao chọn cách này, bẫy của thư viện, điều kiện biên); thừa comment chỉ kể lại code; comment lỗi thời so với code.
- Magic number/chuỗi lặp lại không có hằng có tên.

## Chất lượng unit test

Chuẩn: `docs/conventions/testing.md`.

- Test có assert thật về kết quả (`Result`, `MessageCode`, `Body`, state store, nội dung hiển thị), không chỉ gọi hàm cho chạy qua dòng.
- Assert theo yêu cầu trong `plan.md`, không chép lại hành vi sai của code (test xác nhận bug).
- Test độc lập, không flaky: không `time.Sleep`/`setTimeout` thật để chờ, không phụ thuộc thứ tự chạy, store được reset, goroutine có timeout.
- Không gọi mạng, Wails runtime hay MinIO thật; fake/mock dùng lại helper sẵn có thay vì tạo trùng.
- Tester không sửa code production; agent code không sửa test của tester để cho qua.
- Go: test là test tạm, working tree không được còn file `*_test.go`. Mục "Test cần thêm/sửa" cho Go là kịch bản để `go-tester` viết test tạm.
- Rust: test FFI thật sự gọi qua hàm export (JSON hỏng, panic, free, cancel), test cần DB mạng đi qua `skip_or_fail` (không `#[ignore]`, không tự bỏ qua im lặng), và số test bị skip không được tính là PASS.

## Tính nhất quán với `CLAUDE.md` và `docs/conventions/`

- Vi phạm bất kỳ quy ước nào trong `CLAUDE.md` hoặc file lớp ở `docs/conventions/` (đặt tên handler `on…`, hàm không bọc `useCallback`, chuỗi hard-code, thiếu key ở 7 ngôn ngữ, thiếu re-export `alias.go`, sửa tay code sinh tự động, dùng tool format khác biome/oxlint...).
- Kích thước viết bằng px thay vì rem (prop Mantine, CSS module, `style`, `size` icon lucide) ngoài các ngoại lệ ở mục "Kích thước viết bằng rem" của `docs/conventions/frontend.md`; px đo được truyền vào prop kích thước Mantine; hằng px của virtualizer không nhân `useUiScale()`.
- Component mới hoặc đã sửa không được code sẵn cho cả 3 cỡ small/medium/large theo mục "Kích thước viết bằng rem" của `docs/conventions/frontend.md`: icon/chữ trong khung cố định có thể lệch tâm vì px lẻ mà không làm tròn hay dùng lại cách đã có, phần tử có thể tràn ngang, cắt chữ, modal cuộn ngang ở large; khi nghi ngờ thì đo bằng Playwright ở root 14/16/18px. Báo cáo của agent code không ghi đã kiểm 3 cỡ cũng là một phát hiện.
- Cách đặt tên và cấu trúc khớp với code xung quanh.
- Thay đổi có tạo ra quy ước mới hoặc làm lệch quy ước trong `CLAUDE.md`/`docs/conventions/` không. Nếu có, ghi mục **"Cần cập nhật CLAUDE.md"** để người dùng tự sửa (agent không được sửa file này).
